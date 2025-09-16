const express = require('express');
const { body, validationResult, query } = require('express-validator');
const { Op } = require('sequelize');
const { Order, Customer, AuditLog } = require('../models');
const { auth } = require('../middleware/auth');
const kafkaService = require('../services/kafkaService');
const logger = require('../utils/logger');

const router = express.Router();

// Custom validation for order amount
const validateOrderAmount = (value) => {
  const amount = parseFloat(value);
  if (isNaN(amount) || amount <= 0) {
    throw new Error('Order amount must be a positive number');
  }
  if (amount > 1000000) {
    throw new Error('Order amount cannot exceed ₹10,00,000');
  }
  return true;
};

const validateOrder = [
  body('customer_id').isInt({ min: 1 }).withMessage('Valid customer ID required'),
  body('order_number').trim().isLength({ min: 3, max: 50 }).withMessage('Order number must be 3-50 characters'),
  body('amount').custom(validateOrderAmount),
  body('currency').optional().isIn(['INR', 'USD', 'EUR']).withMessage('Invalid currency'),
  body('status').optional().isIn(['pending', 'completed', 'cancelled', 'refunded']).withMessage('Invalid status')
];

/**
 * @swagger
 * /api/orders:
 *   get:
 *     summary: Get orders with filtering and analytics
 *     tags: [Orders]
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
 *         name: customer_id
 *         schema:
 *           type: integer
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, completed, cancelled, refunded]
 *       - in: query
 *         name: dateFrom
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: dateTo
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: minAmount
 *         schema:
 *           type: number
 *       - in: query
 *         name: maxAmount
 *         schema:
 *           type: number
 *     responses:
 *       200:
 *         description: Orders retrieved successfully
 */
router.get('/', auth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      customer_id,
      status,
      dateFrom,
      dateTo,
      minAmount,
      maxAmount,
      sortBy = 'order_date',
      sortOrder = 'DESC'
    } = req.query;

    const offset = (page - 1) * limit;
    const whereClause = {};

    // Build filter conditions
    if (customer_id) {
      whereClause.customer_id = customer_id;
    }

    if (status) {
      whereClause.status = status;
    }

    if (dateFrom || dateTo) {
      whereClause.order_date = {};
      if (dateFrom) {
        whereClause.order_date[Op.gte] = new Date(dateFrom);
      }
      if (dateTo) {
        whereClause.order_date[Op.lte] = new Date(dateTo);
      }
    }

    if (minAmount || maxAmount) {
      whereClause.amount = {};
      if (minAmount) {
        whereClause.amount[Op.gte] = parseFloat(minAmount);
      }
      if (maxAmount) {
        whereClause.amount[Op.lte] = parseFloat(maxAmount);
      }
    }

    const { count, rows: orders } = await Order.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [[sortBy, sortOrder.toUpperCase()]],
      include: [{
        model: Customer,
        as: 'customer',
        attributes: ['id', 'name', 'email', 'phone']
      }]
    });

    // Calculate analytics
    const totalRevenue = orders.reduce((sum, order) => {
      return order.status === 'completed' ? sum + parseFloat(order.amount) : sum;
    }, 0);

    const avgOrderValue = orders.length > 0 ? totalRevenue / orders.length : 0;
    
    const statusBreakdown = orders.reduce((acc, order) => {
      acc[order.status] = (acc[order.status] || 0) + 1;
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        orders,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          itemsPerPage: parseInt(limit)
        },
        analytics: {
          totalRevenue: totalRevenue.toFixed(2),
          averageOrderValue: avgOrderValue.toFixed(2),
          totalOrders: count,
          statusBreakdown
        }
      }
    });
  } catch (error) {
    logger.error('Get orders error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve orders'
    });
  }
});

/**
 * @swagger
 * /api/orders/{id}:
 *   get:
 *     summary: Get order by ID
 *     tags: [Orders]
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
 *         description: Order retrieved successfully
 *       404:
 *         description: Order not found
 */
router.get('/:id', auth, async (req, res) => {
  try {
    const order = await Order.findByPk(req.params.id, {
      include: [{
        model: Customer,
        as: 'customer',
        attributes: ['id', 'name', 'email', 'phone', 'address', 'city', 'state']
      }]
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    res.json({
      success: true,
      data: order
    });
  } catch (error) {
    logger.error('Get order error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve order'
    });
  }
});

/**
 * @swagger
 * /api/orders:
 *   post:
 *     summary: Create new order
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customer_id
 *               - order_number
 *               - amount
 *             properties:
 *               customer_id:
 *                 type: integer
 *               order_number:
 *                 type: string
 *               amount:
 *                 type: number
 *               currency:
 *                 type: string
 *                 enum: [INR, USD, EUR]
 *               status:
 *                 type: string
 *                 enum: [pending, completed, cancelled, refunded]
 *     responses:
 *       201:
 *         description: Order created successfully
 *       400:
 *         description: Validation error
 */
router.post('/', auth, validateOrder, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const orderData = req.body;

    // Check if customer exists
    const customer = await Customer.findByPk(orderData.customer_id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    // Check if order number already exists
    const existingOrder = await Order.findOne({ 
      where: { order_number: orderData.order_number } 
    });
    
    if (existingOrder) {
      return res.status(409).json({
        success: false,
        message: 'Order with this number already exists'
      });
    }

    const order = await Order.create(orderData);

    // Update customer totals if order is completed
    if (order.status === 'completed') {
      await customer.increment('total_spent', { by: parseFloat(order.amount) });
      await customer.increment('total_orders', { by: 1 });
      await customer.update({ last_order_date: new Date() });
    }

    // Publish to Kafka for async processing
    await kafkaService.publishOrderData({
      ...order.toJSON(),
      action: 'created',
      created_by: req.user.id,
      customer_email: customer.email
    });

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'order_created',
      resource_type: 'order',
      resource_id: order.id,
      new_values: orderData,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Order created: ${order.order_number} for customer ${customer.email}`);

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: order
    });
  } catch (error) {
    logger.error('Create order error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create order'
    });
  }
});

/**
 * @swagger
 * /api/orders/bulk:
 *   post:
 *     summary: Bulk import orders
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               orders:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - customer_id
 *                     - order_number
 *                     - amount
 *     responses:
 *       200:
 *         description: Bulk import completed
 */
router.post('/bulk', auth, async (req, res) => {
  try {
    const { orders } = req.body;
    
    if (!Array.isArray(orders) || orders.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Orders array is required and cannot be empty'
      });
    }

    if (orders.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Maximum 1000 orders allowed per batch'
      });
    }

    const results = {
      total: orders.length,
      created: 0,
      skipped: 0,
      errors: []
    };

    for (const orderData of orders) {
      try {
        // Validate required fields
        if (!orderData.customer_id || !orderData.order_number || !orderData.amount) {
          results.errors.push({
            order_number: orderData.order_number || 'unknown',
            error: 'Missing required fields: customer_id, order_number, amount'
          });
          continue;
        }

        // Check if customer exists
        const customer = await Customer.findByPk(orderData.customer_id);
        if (!customer) {
          results.errors.push({
            order_number: orderData.order_number,
            error: 'Customer not found'
          });
          continue;
        }

        // Check if order already exists
        const existingOrder = await Order.findOne({ 
          where: { order_number: orderData.order_number } 
        });
        
        if (existingOrder) {
          results.skipped++;
          continue;
        }

        const order = await Order.create(orderData);
        results.created++;

        // Update customer totals if order is completed
        if (order.status === 'completed') {
          await customer.increment('total_spent', { by: parseFloat(order.amount) });
          await customer.increment('total_orders', { by: 1 });
          await customer.update({ last_order_date: new Date() });
        }

        // Publish to Kafka
        await kafkaService.publishOrderData({
          ...order.toJSON(),
          action: 'bulk_created',
          created_by: req.user.id,
          customer_email: customer.email
        });
      } catch (error) {
        results.errors.push({
          order_number: orderData.order_number || 'unknown',
          error: error.message
        });
      }
    }

    // Log bulk operation
    await AuditLog.create({
      user_id: req.user.id,
      action: 'orders_bulk_import',
      resource_type: 'order',
      new_values: { count: results.created },
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    logger.info(`Bulk order import completed: ${results.created} created, ${results.skipped} skipped`);

    res.json({
      success: true,
      message: 'Bulk import completed',
      data: results
    });
  } catch (error) {
    logger.error('Bulk order import error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process bulk import'
    });
  }
});

/**
 * @swagger
 * /api/orders/{id}:
 *   put:
 *     summary: Update order
 *     tags: [Orders]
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
 *         description: Order updated successfully
 *       404:
 *         description: Order not found
 */
router.put('/:id', auth, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: Customer, as: 'customer' }]
    });
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    const oldValues = order.toJSON();
    const oldStatus = order.status;
    const oldAmount = parseFloat(order.amount);

    await order.update(req.body);

    // Update customer totals if status changed to/from completed
    const customer = order.customer;
    if (oldStatus !== 'completed' && order.status === 'completed') {
      await customer.increment('total_spent', { by: parseFloat(order.amount) });
      await customer.increment('total_orders', { by: 1 });
      await customer.update({ last_order_date: new Date() });
    } else if (oldStatus === 'completed' && order.status !== 'completed') {
      await customer.decrement('total_spent', { by: oldAmount });
      await customer.decrement('total_orders', { by: 1 });
    } else if (oldStatus === 'completed' && order.status === 'completed' && oldAmount !== parseFloat(order.amount)) {
      const difference = parseFloat(order.amount) - oldAmount;
      await customer.increment('total_spent', { by: difference });
    }

    // Publish to Kafka
    await kafkaService.publishOrderData({
      ...order.toJSON(),
      action: 'updated',
      updated_by: req.user.id,
      customer_email: customer.email
    });

    // Log audit trail
    await AuditLog.create({
      user_id: req.user.id,
      action: 'order_updated',
      resource_type: 'order',
      resource_id: order.id,
      old_values: oldValues,
      new_values: req.body,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    });

    res.json({
      success: true,
      message: 'Order updated successfully',
      data: order
    });
  } catch (error) {
    logger.error('Update order error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update order'
    });
  }
});

/**
 * @swagger
 * /api/orders/analytics:
 *   get:
 *     summary: Get order analytics
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum: [7d, 30d, 90d, 1y]
 *           default: 30d
 *     responses:
 *       200:
 *         description: Analytics retrieved successfully
 */
router.get('/analytics/overview', auth, async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    
    let dateFrom;
    const now = new Date();
    
    switch (period) {
      case '7d':
        dateFrom = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        dateFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        dateFrom = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        dateFrom = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        dateFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get completed orders in the period
    const completedOrders = await Order.findAll({
      where: {
        status: 'completed',
        order_date: {
          [Op.gte]: dateFrom
        }
      },
      include: [{ model: Customer, as: 'customer', attributes: ['city', 'state'] }]
    });

    // Calculate metrics
    const totalRevenue = completedOrders.reduce((sum, order) => sum + parseFloat(order.amount), 0);
    const totalOrders = completedOrders.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    // Revenue by city
    const revenueByCity = completedOrders.reduce((acc, order) => {
      const city = order.customer.city || 'Unknown';
      acc[city] = (acc[city] || 0) + parseFloat(order.amount);
      return acc;
    }, {});

    // Daily revenue trend
    const dailyRevenue = {};
    completedOrders.forEach(order => {
      const date = order.order_date.toISOString().split('T')[0];
      dailyRevenue[date] = (dailyRevenue[date] || 0) + parseFloat(order.amount);
    });

    // Top customers by revenue
    const customerRevenue = {};
    completedOrders.forEach(order => {
      const customerId = order.customer_id;
      customerRevenue[customerId] = (customerRevenue[customerId] || 0) + parseFloat(order.amount);
    });

    const topCustomers = Object.entries(customerRevenue)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([customerId, revenue]) => ({ customerId: parseInt(customerId), revenue }));

    res.json({
      success: true,
      data: {
        period,
        totalRevenue: totalRevenue.toFixed(2),
        totalOrders,
        averageOrderValue: avgOrderValue.toFixed(2),
        revenueByCity,
        dailyRevenue,
        topCustomers
      }
    });
  } catch (error) {
    logger.error('Get order analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve analytics'
    });
  }
});

module.exports = router;

