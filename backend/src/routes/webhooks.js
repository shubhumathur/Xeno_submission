const express = require('express');
const { CommunicationLog, Customer, Campaign } = require('../models');
const logger = require('../utils/logger');

const router = express.Router();

// Vendor API simulation for message delivery
class VendorAPIService {
  static async sendMessage(messageData) {
    // Simulate 90% success, 10% failure
    const success = Math.random() > 0.1;
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, Math.random() * 2000 + 500));
    
    if (success) {
      return {
        success: true,
        messageId: `vendor_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        status: 'sent'
      };
    } else {
      return {
        success: false,
        error: 'Delivery failed - recipient unavailable',
        status: 'failed'
      };
    }
  }

  static async getDeliveryStatus(messageId) {
    // Simulate delivery status check
    const delivered = Math.random() > 0.05; // 95% delivery rate
    
    return {
      messageId,
      status: delivered ? 'delivered' : 'bounced',
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * @swagger
 * /api/webhooks/delivery-receipt:
 *   post:
 *     summary: Handle delivery receipts from vendor API
 *     tags: [Webhooks]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - messageId
 *               - status
 *             properties:
 *               messageId:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [delivered, failed, bounced]
 *               timestamp:
 *                 type: string
 *                 format: date-time
 *               error:
 *                 type: string
 *     responses:
 *       200:
 *         description: Delivery receipt processed successfully
 *       400:
 *         description: Invalid request
 */
router.post('/delivery-receipt', async (req, res) => {
  try {
    const { messageId, status, timestamp, error } = req.body;

    if (!messageId || !status) {
      return res.status(400).json({
        success: false,
        message: 'messageId and status are required'
      });
    }

    // Find the communication log by vendor message ID
    const communicationLog = await CommunicationLog.findOne({
      where: { vendor_message_id: messageId },
      include: [{
        model: Campaign,
        as: 'campaign',
        attributes: ['id', 'name']
      }]
    });

    if (!communicationLog) {
      logger.warn(`Delivery receipt received for unknown message: ${messageId}`);
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Update delivery status
    const updateData = {
      status: status,
      delivered_at: status === 'delivered' ? new Date() : null,
      error_message: error || null
    };

    await communicationLog.update(updateData);

    // Log the delivery receipt
    logger.info(`Delivery receipt processed: ${messageId} -> ${status} for campaign ${communicationLog.campaign?.name}`);

    // Emit real-time update via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.to(`campaign_${communicationLog.campaign_id}`).emit('delivery_update', {
        messageId,
        status,
        campaignId: communicationLog.campaign_id,
        timestamp: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      message: 'Delivery receipt processed successfully'
    });
  } catch (error) {
    logger.error('Delivery receipt processing error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process delivery receipt'
    });
  }
});

/**
 * @swagger
 * /api/webhooks/test-delivery:
 *   post:
 *     summary: Test message delivery (for development)
 *     tags: [Webhooks]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - communication_log_id
 *             properties:
 *               communication_log_id:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Test delivery initiated
 */
router.post('/test-delivery', async (req, res) => {
  try {
    const { communication_log_id } = req.body;

    if (!communication_log_id) {
      return res.status(400).json({
        success: false,
        message: 'communication_log_id is required'
      });
    }

    const communicationLog = await CommunicationLog.findByPk(communication_log_id, {
      include: [{
        model: Customer,
        as: 'customer',
        attributes: ['name', 'email']
      }]
    });

    if (!communicationLog) {
      return res.status(404).json({
        success: false,
        message: 'Communication log not found'
      });
    }

    if (communicationLog.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Message is not in pending status'
      });
    }

    // Prepare message data for vendor API
    const messageData = {
      to: communicationLog.customer.email,
      subject: communicationLog.subject,
      content: communicationLog.content,
      messageType: communicationLog.message_type
    };

    // Send to vendor API
    const result = await VendorAPIService.sendMessage(messageData);

    if (result.success) {
      // Update communication log with vendor message ID
      await communicationLog.update({
        vendor_message_id: result.messageId,
        status: 'sent',
        sent_at: new Date()
      });

      // Schedule delivery status check (simulate async delivery)
      setTimeout(async () => {
        try {
          const deliveryStatus = await VendorAPIService.getDeliveryStatus(result.messageId);
          
          // Update final status
          await communicationLog.update({
            status: deliveryStatus.status,
            delivered_at: deliveryStatus.status === 'delivered' ? new Date() : null
          });

          // Emit real-time update
          const io = req.app.get('io');
          if (io) {
            io.to(`campaign_${communicationLog.campaign_id}`).emit('delivery_update', {
              messageId: result.messageId,
              status: deliveryStatus.status,
              campaignId: communicationLog.campaign_id,
              timestamp: new Date().toISOString()
            });
          }

          logger.info(`Message delivery completed: ${result.messageId} -> ${deliveryStatus.status}`);
        } catch (error) {
          logger.error('Delivery status check error:', error);
        }
      }, 5000); // Check after 5 seconds

      res.json({
        success: true,
        message: 'Test delivery initiated',
        data: {
          messageId: result.messageId,
          status: 'sent'
        }
      });
    } else {
      // Update with failure status
      await communicationLog.update({
        status: 'failed',
        error_message: result.error,
        delivery_attempts: communicationLog.delivery_attempts + 1
      });

      res.json({
        success: false,
        message: 'Test delivery failed',
        error: result.error
      });
    }
  } catch (error) {
    logger.error('Test delivery error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to initiate test delivery'
    });
  }
});

/**
 * @swagger
 * /api/webhooks/retry-failed:
 *   post:
 *     summary: Retry failed message deliveries
 *     tags: [Webhooks]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               campaign_id:
 *                 type: integer
 *               max_attempts:
 *                 type: integer
 *                 default: 2
 *     responses:
 *       200:
 *         description: Retry process initiated
 */
router.post('/retry-failed', async (req, res) => {
  try {
    const { campaign_id, max_attempts = 2 } = req.body;

    const whereClause = {
      status: 'failed',
      delivery_attempts: { [Op.lt]: max_attempts }
    };

    if (campaign_id) {
      whereClause.campaign_id = campaign_id;
    }

    const failedMessages = await CommunicationLog.findAll({
      where: whereClause,
      include: [{
        model: Customer,
        as: 'customer',
        attributes: ['name', 'email']
      }]
    });

    if (failedMessages.length === 0) {
      return res.json({
        success: true,
        message: 'No failed messages to retry',
        retried: 0
      });
    }

    let retried = 0;
    const retryPromises = failedMessages.map(async (message) => {
      try {
        const messageData = {
          to: message.customer.email,
          subject: message.subject,
          content: message.content,
          messageType: message.message_type
        };

        const result = await VendorAPIService.sendMessage(messageData);

        if (result.success) {
          await message.update({
            vendor_message_id: result.messageId,
            status: 'sent',
            sent_at: new Date(),
            delivery_attempts: message.delivery_attempts + 1
          });
          retried++;
        } else {
          await message.update({
            delivery_attempts: message.delivery_attempts + 1,
            error_message: result.error
          });
        }
      } catch (error) {
        logger.error(`Retry failed for message ${message.id}:`, error);
        await message.update({
          delivery_attempts: message.delivery_attempts + 1,
          error_message: error.message
        });
      }
    });

    await Promise.all(retryPromises);

    logger.info(`Retry process completed: ${retried} messages retried out of ${failedMessages.length}`);

    res.json({
      success: true,
      message: 'Retry process completed',
      data: {
        total: failedMessages.length,
        retried,
        failed: failedMessages.length - retried
      }
    });
  } catch (error) {
    logger.error('Retry failed messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retry failed messages'
    });
  }
});

/**
 * @swagger
 * /api/webhooks/health:
 *   get:
 *     summary: Webhook health check
 *     tags: [Webhooks]
 *     responses:
 *       200:
 *         description: Webhook service is healthy
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Webhook service is healthy',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;

