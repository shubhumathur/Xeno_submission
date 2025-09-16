const express = require('express');
const { body, validationResult, query } = require('express-validator');
const { Op } = require('sequelize');
const { Campaign, Customer, CommunicationLog, CampaignTag, AuditLog } = require('../models');
const { auth } = require('../middleware/auth');
const kafkaService = require('../services/kafkaService');
const aiService = require('../services/aiService');
const logger = require('../utils/logger');

const router = express.Router();

class RuleEvaluator {
  static evaluateCustomer(customer, rules) {
    const { conditions, logic = 'AND' } = rules;
    
    if (!conditions || !Array.isArray(conditions)) {
      return false;
    }

    const results = conditions.map(condition => {
      const { field, operator, value, dataType } = condition;
      const customerValue = customer[field];

      switch (operator) {
        case 'equals':
          return customerValue == value;
        case 'not_equals':
          return customerValue != value;
        case 'greater_than':
          return parseFloat(customerValue) > parseFloat(value);
        case 'less_than':
          return parseFloat(customerValue) < parseFloat(value);
        case 'greater_than_or_equal':
          return parseFloat(customerValue) >= parseFloat(value);
        case 'less_than_or_equal':
          return parseFloat(customerValue) <= parseFloat(value);
        case 'contains':
          return customerValue && customerValue.toString().toLowerCase().includes(value.toLowerCase());
        case 'not_contains':
          return !customerValue || !customerValue.toString().toLowerCase().includes(value.toLowerCase());
        case 'is_empty':
          return !customerValue || customerValue === '';
        case 'is_not_empty':
          return customerValue && customerValue !== '';
        case 'in':
          return Array.isArray(value) && value.includes(customerValue);
        case 'not_in':
          return Array.isArray(value) && !value.includes(customerValue);
        default:
          return false;
      }
    });

    return logic === 'OR' ? results.some(r => r) : results.every(r => r);
  }

  static async getAudienceSize(rules) {
    const customers = await Customer.findAll();
    const matchingCustomers = customers.filter(customer => 
      this.evaluateCustomer(customer, rules)
    );
    return matchingCustomers.length;
  }

  static async getAudience(rules, limit = 1000, offset = 0) {
    const customers = await Customer.findAll({
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });
    
    const matchingCustomers = customers.filter(customer => 
      this.evaluateCustomer(customer, rules)
    );
    
    return matchingCustomers;
  }
}

const validateCampaign = [
  body('name').trim().isLength({ min: 3, max: 100 }).withMessage('Campaign name must be 3-100 characters'),
  body('description').optional().trim().isLength({ max: 500 }),
  body('rules').isObject().withMessage('Rules object is required'),
  body('rules.conditions').isArray({ min: 1 }).withMessage('At least one condition is required'),
  body('rules.logic').optional().isIn(['AND', 'OR']).withMessage('Logic must be AND or OR')
];

/**
 * @swagger
 * /api/campaigns:
 *   get:
 *     summary: Get campaigns with filtering
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, active, paused, completed]
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Campaigns retrieved successfully
 */
router.get('/', auth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      search,
      sortBy = 'created_at',
      sortOrder = 'DESC'
    } = req.query;

    const offset = (page - 1) * limit;
    const whereClause = {};

    if (status) {
      whereClause.status = status;
    }

    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { description: { [Op.like]: `%${search}%` } }
      ];
    }

    const { count, rows: campaigns } = await Campaign.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [[sortBy, sortOrder.toUpperCase()]],
      include: [
        {
          model: CampaignTag,
          as: 'tags',
          attributes: ['tag']
        },
        {
          model: CommunicationLog,
          as: 'communicationLogs',
          attributes: ['id', 'status'],
          required: false
        }
      ]
    });

    // Calculate campaign metrics
    const campaignsWithMetrics = campaigns.map(campaign => {
      const logs = campaign.communicationLogs || [];
      const totalSent = logs.length;
      const delivered = logs.filter(log => log.status === 'delivered').length;
      const failed = logs.filter(log => log.status === 'failed').length;
      const deliveryRate = totalSent > 0 ? (delivered / totalSent * 100).toFixed(2) : 0;

      return {
        ...campaign.toJSON(),
        metrics: {
          totalSent,
          delivered,
          failed,
          deliveryRate: `${deliveryRate}%`
        }
      };
    });

    res.json({
      success: true,
      data: {
        campaigns: campaignsWithMetrics,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          itemsPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get campaigns error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve campaigns'
    });
  }
});

/**
 * @swagger
 * /api/campaigns/{id}:
 *   get:
 *     summary: Get campaign by ID
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Campaign retrieved successfully
 *       404:
 *         description: Campaign not found
 */
router.get('/:id', auth, async (req, res) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id, {
      include: [
        {
          model: CampaignTag,
          as: 'tags',
          attributes: ['id', 'tag']
        },
        {
          model: CommunicationLog,
          as: 'communicationLogs',
          include: [{
            model: Customer,
            as: 'customer',
            attributes: ['id', 'name', 'email']
          }]
        }
      ]
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found'
      });
    }

    // Calculate detailed metrics
    const logs = campaign.communicationLogs || [];
    const totalSent = logs.length;
    const delivered = logs.filter(log => log.status === 'delivered').length;
    const failed = logs.filter(log => log.status === 'failed').length;
    const pending = logs.filter(log => log.status === 'pending').length;
    const bounced = logs.filter(log => log.status === 'bounced').length;

    const campaignData = {
      ...campaign.toJSON(),
      metrics: {
        totalSent,
        delivered,
        failed,
        pending,
        bounced,
        deliveryRate: totalSent > 0 ? (delivered / totalSent * 100).toFixed(2) : 0,
        failureRate: totalSent > 0 ? (failed / totalSent * 100).toFixed(2) : 0
      }
    };

    res.json({
      success: true,
      data: campaignData
    });
  } catch (error) {
    logger.error('Get campaign error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve campaign'
    });
  }
});

/**
 * @swagger
 * /api/campaigns:
 *   post:
 *     summary: Create new campaign
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - rules
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               rules:
 *                 type: object
 *               scheduled_at:
 *                 type: string
 *                 format: date-time
 *     responses:
 *       201:
 *         description: Campaign created successfully
 *       400:
 *         description: Validation error
 */
router.post('/', auth, validateCampaign, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const campaignData = {
      ...req.body,
      created_by: req.user.id
    };

    const audienceSize = await RuleEvaluator.getAudienceSize(campaignData.rules);
    campaignData.audience_size = audienceSize;

    const campaign = await Campaign.create(campaignData);

    try {
      const suggestedTags = await aiService.suggestCampaignTags({
        name: campaign.name,
        description: campaign.description,
        rules: campaign.rules
      });

      if (suggestedTags && suggestedTags.length > 0) {
        const tagPromises = suggestedTags.map(tag => 
          CampaignTag.create({
            campaign_id: campaign.id,
            tag: tag
          })
        );
        await Promise.all(tagPromises);
      }
    } catch (aiError) {
      logger.warn('AI tag suggestion failed:', aiError.message);
    }

    await kafkaService.publishCampaignData({
      ...campaign.toJSON(),
      action: 'created',
      created_by: req.user.id
    });

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'campaign_created',
      resource_type: 'campaign',
      resource_id: campaign.id,
      new_values: campaignData,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Campaign created: ${campaign.name} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Campaign created successfully',
      data: campaign
    });
  } catch (error) {
    logger.error('Create campaign error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create campaign'
    });
  }
});

/**
 * @swagger
 * /api/campaigns/{id}/audience:
 *   get:
 *     summary: Get campaign audience
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 100
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           default: 0
 *     responses:
 *       200:
 *         description: Audience retrieved successfully
 */
router.get('/:id/audience', auth, async (req, res) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found'
      });
    }

    const { limit = 100, offset = 0 } = req.query;
    const audience = await RuleEvaluator.getAudience(
      campaign.rules,
      parseInt(limit),
      parseInt(offset)
    );

    res.json({
      success: true,
      data: {
        audience,
        totalSize: campaign.audience_size,
        returned: audience.length
      }
    });
  } catch (error) {
    logger.error('Get campaign audience error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve audience'
    });
  }
});

/**
 * @swagger
 * /api/campaigns/{id}/launch:
 *   post:
 *     summary: Launch campaign
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - subject
 *               - content
 *               - message_type
 *             properties:
 *               subject:
 *                 type: string
 *               content:
 *                 type: string
 *               message_type:
 *                 type: string
 *                 enum: [email, sms, push]
 *     responses:
 *       200:
 *         description: Campaign launched successfully
 *       404:
 *         description: Campaign not found
 */
router.post('/:id/launch', auth, async (req, res) => {
  try {
    const { subject, content, message_type = 'email' } = req.body;

    if (!subject || !content) {
      return res.status(400).json({
        success: false,
        message: 'Subject and content are required'
      });
    }

    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found'
      });
    }

    if (campaign.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Only draft campaigns can be launched'
      });
    }

    // Get audience
    const audience = await RuleEvaluator.getAudience(campaign.rules, 10000);
    
    if (audience.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No customers match the campaign criteria'
      });
    }

    // Create communication logs
    const communicationLogs = audience.map(customer => ({
      campaign_id: campaign.id,
      customer_id: customer.id,
      message_type,
      subject,
      content: content.replace(/\{\{name\}\}/g, customer.name)
        .replace(/\{\{email\}\}/g, customer.email)
        .replace(/\{\{total_spent\}\}/g, customer.total_spent || 0),
      status: 'pending'
    }));

    await CommunicationLog.bulkCreate(communicationLogs);

    // Update campaign status
    await campaign.update({ status: 'active' });

    // Publish to Kafka for message delivery
    for (const log of communicationLogs) {
      await kafkaService.publishMessageDelivery({
        ...log,
        action: 'send',
        created_by: req.user.id
      });
    }

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'campaign_launched',
      resource_type: 'campaign',
      resource_id: campaign.id,
      new_values: {
        status: 'active',
        message_count: communicationLogs.length
      },
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Campaign launched: ${campaign.name} with ${communicationLogs.length} messages`);

    res.json({
      success: true,
      message: 'Campaign launched successfully',
      data: {
        campaign_id: campaign.id,
        messages_sent: communicationLogs.length,
        audience_size: audience.length
      }
    });
  } catch (error) {
    logger.error('Launch campaign error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to launch campaign'
    });
  }
});

/**
 * @swagger
 * /api/campaigns/ai/natural-language:
 *   post:
 *     summary: Convert natural language to segment rules
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - query
 *             properties:
 *               query:
 *                 type: string
 *                 example: "Customers who spent more than 5000 but haven't ordered in 3 months"
 *     responses:
 *       200:
 *         description: Rules generated successfully
 *       400:
 *         description: Invalid request
 */
router.post('/ai/natural-language', auth, async (req, res) => {
  try {
    const { query } = req.body;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Query is required and must be a string'
      });
    }

    const rules = await aiService.convertNaturalLanguageToRules(query);
    
    // Calculate audience size for preview
    const audienceSize = await RuleEvaluator.getAudienceSize(rules);

    res.json({
      success: true,
      data: {
        rules,
        audienceSize,
        preview: `This segment will target approximately ${audienceSize} customers`
      }
    });
  } catch (error) {
    logger.error('Natural language processing error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process natural language query'
    });
  }
});

/**
 * @swagger
 * /api/campaigns/ai/message-suggestions:
 *   post:
 *     summary: Generate AI message suggestions
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - objective
 *               - rules
 *             properties:
 *               objective:
 *                 type: string
 *               rules:
 *                 type: object
 *               customerContext:
 *                 type: object
 *     responses:
 *       200:
 *         description: Message suggestions generated successfully
 */
router.post('/ai/message-suggestions', auth, async (req, res) => {
  try {
    const { objective, rules, customerContext = {} } = req.body;

    if (!objective || !rules) {
      return res.status(400).json({
        success: false,
        message: 'Objective and rules are required'
      });
    }

    const suggestions = await aiService.generateMessageSuggestions(
      objective,
      rules,
      customerContext
    );

    res.json({
      success: true,
      data: {
        suggestions,
        count: suggestions.length
      }
    });
  } catch (error) {
    logger.error('Message suggestions error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate message suggestions'
    });
  }
});

/**
 * @swagger
 * /api/campaigns/{id}/insights:
 *   get:
 *     summary: Get AI-generated campaign insights
 *     tags: [Campaigns]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Insights generated successfully
 */
router.get('/:id/insights', auth, async (req, res) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id, {
      include: [{
        model: CommunicationLog,
        as: 'communicationLogs',
        attributes: ['status', 'sent_at', 'delivered_at']
      }]
    });

    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found'
      });
    }

    const logs = campaign.communicationLogs || [];
    const totalSent = logs.length;
    const delivered = logs.filter(log => log.status === 'delivered').length;
    const failed = logs.filter(log => log.status === 'failed').length;
    const deliveryRate = totalSent > 0 ? (delivered / totalSent * 100) : 0;

    const stats = {
      campaign_name: campaign.name,
      total_sent: totalSent,
      delivered,
      failed,
      delivery_rate: deliveryRate,
      audience_size: campaign.audience_size,
      created_at: campaign.created_at
    };

    const insight = await aiService.generateCampaignInsight(stats);

    res.json({
      success: true,
      data: {
        insight,
        stats
      }
    });
  } catch (error) {
    logger.error('Generate insights error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate insights'
    });
  }
});

module.exports = router;
