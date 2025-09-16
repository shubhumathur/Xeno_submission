const { Customer, Order, Campaign, CommunicationLog, AuditLog } = require('../models');
const kafkaService = require('./kafkaService');
const logger = require('../utils/logger');

class KafkaConsumerService {
  constructor() {
    this.isRunning = false;
  }

  async start() {
    try {
      await kafkaService.connect();
      
      // Subscribe to customer ingestion topic
      await kafkaService.subscribeToTopic('customer-ingestion', this.handleCustomerData.bind(this));
      
      // Subscribe to order ingestion topic
      await kafkaService.subscribeToTopic('order-ingestion', this.handleOrderData.bind(this));
      
      // Subscribe to campaign creation topic
      await kafkaService.subscribeToTopic('campaign-creation', this.handleCampaignData.bind(this));
      
      // Subscribe to message delivery topic
      await kafkaService.subscribeToTopic('message-delivery', this.handleMessageDelivery.bind(this));

      this.isRunning = true;
      logger.info('Kafka consumer service started successfully');
    } catch (error) {
      logger.error('Failed to start Kafka consumer service:', error);
      throw error;
    }
  }

  async stop() {
    try {
      await kafkaService.disconnect();
      this.isRunning = false;
      logger.info('Kafka consumer service stopped');
    } catch (error) {
      logger.error('Failed to stop Kafka consumer service:', error);
      throw error;
    }
  }

  async handleCustomerData(data, topic, partition) {
    try {
      logger.info(`Processing customer data from ${topic}:`, data);

      const { type, data: customerData, action, created_by } = data;

      if (type !== 'customer') {
        logger.warn(`Unexpected message type in customer topic: ${type}`);
        return;
      }

      // Update customer totals if this is a bulk operation
      if (action === 'bulk_created' || action === 'bulk_updated') {
        await this.updateCustomerTotals(customerData.id);
      }

      // Log audit trail for data ingestion
      if (created_by) {
        await AuditLog.create({
          user_id: created_by,
          action: `customer_${action}`,
          resource_type: 'customer',
          resource_id: customerData.id,
          new_values: customerData,
          ip_address: 'kafka_consumer'
        });
      }

      logger.info(`Customer data processed successfully: ${customerData.email}`);
    } catch (error) {
      logger.error('Error processing customer data:', error);
    }
  }

  async handleOrderData(data, topic, partition) {
    try {
      logger.info(`Processing order data from ${topic}:`, data);

      const { type, data: orderData, action, created_by, customer_email } = data;

      if (type !== 'order') {
        logger.warn(`Unexpected message type in order topic: ${type}`);
        return;
      }

      // Update customer totals based on order status
      if (orderData.status === 'completed') {
        await this.updateCustomerTotals(orderData.customer_id);
      }

      // Log audit trail for data ingestion
      if (created_by) {
        await AuditLog.create({
          user_id: created_by,
          action: `order_${action}`,
          resource_type: 'order',
          resource_id: orderData.id,
          new_values: orderData,
          ip_address: 'kafka_consumer'
        });
      }

      logger.info(`Order data processed successfully: ${orderData.order_number}`);
    } catch (error) {
      logger.error('Error processing order data:', error);
    }
  }

  async handleCampaignData(data, topic, partition) {
    try {
      logger.info(`Processing campaign data from ${topic}:`, data);

      const { type, data: campaignData, action, created_by } = data;

      if (type !== 'campaign') {
        logger.warn(`Unexpected message type in campaign topic: ${type}`);
        return;
      }

      // Log audit trail for campaign creation
      if (created_by) {
        await AuditLog.create({
          user_id: created_by,
          action: `campaign_${action}`,
          resource_type: 'campaign',
          resource_id: campaignData.id,
          new_values: campaignData,
          ip_address: 'kafka_consumer'
        });
      }

      logger.info(`Campaign data processed successfully: ${campaignData.name}`);
    } catch (error) {
      logger.error('Error processing campaign data:', error);
    }
  }

  async handleMessageDelivery(data, topic, partition) {
    try {
      logger.info(`Processing message delivery from ${topic}:`, data);

      const { type, data: messageData, action, created_by } = data;

      if (type !== 'message') {
        logger.warn(`Unexpected message type in message delivery topic: ${type}`);
        return;
      }

      if (action === 'send') {
        // This is handled by the webhook service
        logger.info(`Message delivery request received: ${messageData.id}`);
      }

      logger.info(`Message delivery data processed successfully: ${messageData.id}`);
    } catch (error) {
      logger.error('Error processing message delivery data:', error);
    }
  }

  async updateCustomerTotals(customerId) {
    try {
      const customer = await Customer.findByPk(customerId);
      if (!customer) {
        logger.warn(`Customer not found for ID: ${customerId}`);
        return;
      }

      // Calculate totals from orders
      const orders = await Order.findAll({
        where: { 
          customer_id: customerId,
          status: 'completed'
        },
        attributes: ['amount']
      });

      const totalSpent = orders.reduce((sum, order) => sum + parseFloat(order.amount), 0);
      const totalOrders = orders.length;

      // Get last order date
      const lastOrder = await Order.findOne({
        where: { 
          customer_id: customerId,
          status: 'completed'
        },
        order: [['order_date', 'DESC']],
        attributes: ['order_date']
      });

      const lastOrderDate = lastOrder ? lastOrder.order_date : null;

      // Update customer
      await customer.update({
        total_spent: totalSpent,
        total_orders: totalOrders,
        last_order_date: lastOrderDate
      });

      logger.info(`Customer totals updated: ${customer.email} - ₹${totalSpent}, ${totalOrders} orders`);
    } catch (error) {
      logger.error(`Error updating customer totals for ID ${customerId}:`, error);
    }
  }

  // Batch processing for better performance
  async processBatch(messages) {
    try {
      const customerUpdates = [];
      const orderUpdates = [];
      const campaignUpdates = [];
      const messageUpdates = [];

      for (const message of messages) {
        const { topic, data } = message;
        
        switch (topic) {
          case 'customer-ingestion':
            customerUpdates.push(data);
            break;
          case 'order-ingestion':
            orderUpdates.push(data);
            break;
          case 'campaign-creation':
            campaignUpdates.push(data);
            break;
          case 'message-delivery':
            messageUpdates.push(data);
            break;
        }
      }

      // Process batches
      if (customerUpdates.length > 0) {
        await this.processCustomerBatch(customerUpdates);
      }
      if (orderUpdates.length > 0) {
        await this.processOrderBatch(orderUpdates);
      }
      if (campaignUpdates.length > 0) {
        await this.processCampaignBatch(campaignUpdates);
      }
      if (messageUpdates.length > 0) {
        await this.processMessageBatch(messageUpdates);
      }

      logger.info(`Batch processed: ${messages.length} messages`);
    } catch (error) {
      logger.error('Error processing batch:', error);
    }
  }

  async processCustomerBatch(customerUpdates) {
    // Batch process customer updates
    for (const data of customerUpdates) {
      await this.handleCustomerData(data, 'customer-ingestion', 0);
    }
  }

  async processOrderBatch(orderUpdates) {
    // Batch process order updates
    for (const data of orderUpdates) {
      await this.handleOrderData(data, 'order-ingestion', 0);
    }
  }

  async processCampaignBatch(campaignUpdates) {
    // Batch process campaign updates
    for (const data of campaignUpdates) {
      await this.handleCampaignData(data, 'campaign-creation', 0);
    }
  }

  async processMessageBatch(messageUpdates) {
    // Batch process message updates
    for (const data of messageUpdates) {
      await this.handleMessageDelivery(data, 'message-delivery', 0);
    }
  }
}

module.exports = new KafkaConsumerService();

