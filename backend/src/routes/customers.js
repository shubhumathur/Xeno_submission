const express = require('express');
const { body, validationResult, query } = require('express-validator');
const { Customer, Order, AuditLog } = require('../models');
const { auth, authorize } = require('../middleware/auth');
const kafkaService = require('../services/kafkaService');
const logger = require('../utils/logger');

const router = express.Router();

const validateCustomer = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('phone').optional().isMobilePhone('en-IN').withMessage('Valid Indian phone number required'),
  body('city').optional().trim().isLength({ max: 50 }),
  body('state').optional().trim().isLength({ max: 50 }),
  body('country').optional().trim().isLength({ max: 50 })
];

const validateBulkImport = [
  body('customers').isArray({ min: 1, max: 1000 }).withMessage('1-1000 customers allowed per batch'),
  body('customers.*.email').isEmail().withMessage('Each customer must have valid email'),
  body('customers.*.name').trim().isLength({ min: 2 }).withMessage('Each customer must have valid name')
];

/**
 * @swagger
 * /api/customers:
 *   get:
 *     summary: Get customers with filtering and pagination
 *     tags: [Customers]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Items per page
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name or email
 *       - in: query
 *         name: minSpent
 *         schema:
 *           type: number
 *         description: Minimum total spent
 *       - in: query
 *         name: city
 *         schema:
 *           type: string
 *         description: Filter by city
 *     responses:
 *       200:
 *         description: Customers retrieved successfully
 */
router.get('/', auth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      minSpent,
      city,
      sortBy = 'created_at',
      sortOrder = 'DESC'
    } = req.query;

    const offset = (page - 1) * limit;
    const whereClause = {};

    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } }
      ];
    }

    if (minSpent) {
      whereClause.total_spent = { [Op.gte]: parseFloat(minSpent) };
    }

    if (city) {
      whereClause.city = { [Op.like]: `%${city}%` };
    }

    const { count, rows: customers } = await Customer.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [[sortBy, sortOrder.toUpperCase()]],
      include: [{
        model: Order,
        as: 'orders',
        attributes: ['id', 'order_number', 'amount', 'status', 'order_date'],
        limit: 5,
        order: [['order_date', 'DESC']]
      }]
    });

    const totalSpent = customers.reduce((sum, customer) => sum + parseFloat(customer.total_spent || 0), 0);
    const avgOrderValue = customers.length > 0 ? totalSpent / customers.length : 0;

    res.json({
      success: true,
      data: {
        customers,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          itemsPerPage: parseInt(limit)
        },
        metrics: {
          totalSpent: totalSpent.toFixed(2),
          averageOrderValue: avgOrderValue.toFixed(2),
          totalCustomers: count
        }
      }
    });
  } catch (error) {
    logger.error('Get customers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve customers'
    });
  }
});

/**
 * @swagger
 * /api/customers/{id}:
 *   get:
 *     summary: Get customer by ID
 *     tags: [Customers]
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
 *         description: Customer retrieved successfully
 *       404:
 *         description: Customer not found
 */
router.get('/:id', auth, async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id, {
      include: [{
        model: Order,
        as: 'orders',
        order: [['order_date', 'DESC']]
      }]
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    // Calculate customer lifetime value and other metrics
    const orders = customer.orders || [];
    const totalOrders = orders.length;
    const completedOrders = orders.filter(order => order.status === 'completed');
    const avgOrderValue = completedOrders.length > 0 
      ? completedOrders.reduce((sum, order) => sum + parseFloat(order.amount), 0) / completedOrders.length 
      : 0;

    const customerData = {
      ...customer.toJSON(),
      metrics: {
        totalOrders,
        completedOrders: completedOrders.length,
        averageOrderValue: avgOrderValue.toFixed(2),
        lastOrderDays: customer.last_order_date 
          ? Math.floor((new Date() - new Date(customer.last_order_date)) / (1000 * 60 * 60 * 24))
          : null
      }
    };

    res.json({
      success: true,
      data: customerData
    });
  } catch (error) {
    logger.error('Get customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve customer'
    });
  }
});

/**
 * @swagger
 * /api/customers:
 *   post:
 *     summary: Create new customer
 *     tags: [Customers]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - name
 *             properties:
 *               email:
 *                 type: string
 *               name:
 *                 type: string
 *               phone:
 *                 type: string
 *               address:
 *                 type: string
 *               city:
 *                 type: string
 *               state:
 *                 type: string
 *               country:
 *                 type: string
 *     responses:
 *       201:
 *         description: Customer created successfully
 *       400:
 *         description: Validation error
 */
router.post('/', auth, validateCustomer, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const customerData = req.body;
    
    // Check if customer already exists
    const existingCustomer = await Customer.findOne({ 
      where: { email: customerData.email } 
    });
    
    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message: 'Customer with this email already exists'
      });
    }

    const customer = await Customer.create(customerData);

    // Publish to Kafka for async processing
    await kafkaService.publishCustomerData({
      ...customer.toJSON(),
      action: 'created',
      created_by: req.user.id
    });

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'customer_created',
      resource_type: 'customer',
      resource_id: customer.id,
      new_values: customerData,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Customer created: ${customer.email} by user ${req.user.id}`);

    res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: customer
    });
  } catch (error) {
    logger.error('Create customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create customer'
    });
  }
});

/**
 * @swagger
 * /api/customers/bulk:
 *   post:
 *     summary: Bulk import customers
 *     tags: [Customers]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               customers:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - email
 *                     - name
 *     responses:
 *       200:
 *         description: Bulk import completed
 */
router.post('/bulk', auth, validateBulkImport, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { customers } = req.body;
    const results = {
      total: customers.length,
      created: 0,
      skipped: 0,
      errors: []
    };

    for (const customerData of customers) {
      try {
        const existingCustomer = await Customer.findOne({ 
          where: { email: customerData.email } 
        });
        
        if (existingCustomer) {
          results.skipped++;
          continue;
        }

        const customer = await Customer.create(customerData);
        results.created++;

        // Publish to Kafka
        await kafkaService.publishCustomerData({
          ...customer.toJSON(),
          action: 'bulk_created',
          created_by: req.user.id
        });
      } catch (error) {
        results.errors.push({
          email: customerData.email,
          error: error.message
        });
      }
    }

    // Log bulk operation
    await AuditLog.create({
      user_id: req.user.id,
      action: 'customers_bulk_import',
      resource_type: 'customer',
      new_values: { count: results.created },
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Bulk import completed: ${results.created} created, ${results.skipped} skipped`);

    res.json({
      success: true,
      message: 'Bulk import completed',
      data: results
    });
  } catch (error) {
    logger.error('Bulk import error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process bulk import'
    });
  }
});

/**
 * @swagger
 * /api/customers/{id}:
 *   put:
 *     summary: Update customer
 *     tags: [Customers]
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
 *         description: Customer updated successfully
 *       404:
 *         description: Customer not found
 */
router.put('/:id', auth, validateCustomer, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const customer = await Customer.findByPk(req.params.id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    const oldValues = customer.toJSON();
    await customer.update(req.body);

    // Publish to Kafka
    await kafkaService.publishCustomerData({
      ...customer.toJSON(),
      action: 'updated',
      updated_by: req.user.id
    });

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'customer_updated',
      resource_type: 'customer',
      resource_id: customer.id,
      old_values: oldValues,
      new_values: req.body,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    res.json({
      success: true,
      message: 'Customer updated successfully',
      data: customer
    });
  } catch (error) {
    logger.error('Update customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update customer'
    });
  }
});

/**
 * @swagger
 * /api/customers/{id}:
 *   delete:
 *     summary: Delete customer
 *     tags: [Customers]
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
 *         description: Customer deleted successfully
 *       404:
 *         description: Customer not found
 */
router.delete('/:id', auth, authorize('super_admin'), async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    const oldValues = customer.toJSON();
    await customer.destroy();

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'customer_deleted',
      resource_type: 'customer',
      resource_id: parseInt(req.params.id),
      old_values: oldValues,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Customer deleted: ${customer.email} by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Customer deleted successfully'
    });
  } catch (error) {
    logger.error('Delete customer error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete customer'
    });
  }
});

module.exports = router;
