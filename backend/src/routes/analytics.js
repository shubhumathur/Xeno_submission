const express = require('express');
const { Op } = require('sequelize');
const { Customer, Order, Campaign, CommunicationLog } = require('../models');
const { auth } = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * @swagger
 * /api/analytics/dashboard:
 *   get:
 *     summary: Get dashboard analytics
 *     tags: [Analytics]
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
 *         description: Dashboard analytics retrieved successfully
 */
router.get('/dashboard', auth, async (req, res) => {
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

    // Get basic counts
    const [
      totalCustomers,
      totalOrders,
      totalCampaigns,
      recentCustomers,
      recentOrders,
      recentCampaigns
    ] = await Promise.all([
      Customer.count(),
      Order.count(),
      Campaign.count(),
      Customer.count({
        where: { created_at: { [Op.gte]: dateFrom } }
      }),
      Order.count({
        where: { created_at: { [Op.gte]: dateFrom } }
      }),
      Campaign.count({
        where: { created_at: { [Op.gte]: dateFrom } }
      })
    ]);

    // Revenue analytics
    const completedOrders = await Order.findAll({
      where: {
        status: 'completed',
        created_at: { [Op.gte]: dateFrom }
      },
      attributes: ['amount', 'created_at']
    });

    const totalRevenue = completedOrders.reduce((sum, order) => sum + parseFloat(order.amount), 0);
    const avgOrderValue = completedOrders.length > 0 ? totalRevenue / completedOrders.length : 0;

    // Daily revenue trend
    const dailyRevenue = {};
    completedOrders.forEach(order => {
      const date = order.created_at.toISOString().split('T')[0];
      dailyRevenue[date] = (dailyRevenue[date] || 0) + parseFloat(order.amount);
    });

    // Campaign performance
    const campaignStats = await Campaign.findAll({
      include: [{
        model: CommunicationLog,
        as: 'communicationLogs',
        attributes: ['status'],
        required: false
      }],
      where: { created_at: { [Op.gte]: dateFrom } }
    });

    const campaignMetrics = campaignStats.map(campaign => {
      const logs = campaign.communicationLogs || [];
      const totalSent = logs.length;
      const delivered = logs.filter(log => log.status === 'delivered').length;
      const failed = logs.filter(log => log.status === 'failed').length;
      const deliveryRate = totalSent > 0 ? (delivered / totalSent * 100) : 0;

      return {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        audience_size: campaign.audience_size,
        total_sent: totalSent,
        delivered,
        failed,
        delivery_rate: deliveryRate
      };
    });

    // Top customers by revenue
    const customerRevenue = await Order.findAll({
      where: {
        status: 'completed',
        created_at: { [Op.gte]: dateFrom }
      },
      attributes: [
        'customer_id',
        [Order.sequelize.fn('SUM', Order.sequelize.col('amount')), 'total_revenue']
      ],
      group: ['customer_id'],
      order: [[Order.sequelize.fn('SUM', Order.sequelize.col('amount')), 'DESC']],
      limit: 10,
      include: [{
        model: Customer,
        as: 'customer',
        attributes: ['id', 'name', 'email']
      }]
    });

    // Geographic distribution
    const geoDistribution = await Customer.findAll({
      attributes: [
        'city',
        'state',
        [Customer.sequelize.fn('COUNT', Customer.sequelize.col('id')), 'count']
      ],
      group: ['city', 'state'],
      order: [[Customer.sequelize.fn('COUNT', Customer.sequelize.col('id')), 'DESC']],
      limit: 10
    });

    res.json({
      success: true,
      data: {
        period,
        overview: {
          totalCustomers,
          totalOrders,
          totalCampaigns,
          recentCustomers,
          recentOrders,
          recentCampaigns
        },
        revenue: {
          total: totalRevenue.toFixed(2),
          averageOrderValue: avgOrderValue.toFixed(2),
          dailyTrend: dailyRevenue
        },
        campaigns: campaignMetrics,
        topCustomers: customerRevenue,
        geoDistribution
      }
    });
  } catch (error) {
    logger.error('Dashboard analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve dashboard analytics'
    });
  }
});

/**
 * @swagger
 * /api/analytics/customers:
 *   get:
 *     summary: Get customer analytics
 *     tags: [Analytics]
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
 *         description: Customer analytics retrieved successfully
 */
router.get('/customers', auth, async (req, res) => {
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

    // Customer acquisition trend
    const acquisitionTrend = await Customer.findAll({
      attributes: [
        [Customer.sequelize.fn('DATE', Customer.sequelize.col('created_at')), 'date'],
        [Customer.sequelize.fn('COUNT', Customer.sequelize.col('id')), 'count']
      ],
      where: { created_at: { [Op.gte]: dateFrom } },
      group: [Customer.sequelize.fn('DATE', Customer.sequelize.col('created_at'))],
      order: [[Customer.sequelize.fn('DATE', Customer.sequelize.col('created_at')), 'ASC']]
    });

    // Customer value segments
    const valueSegments = await Customer.findAll({
      attributes: [
        [Customer.sequelize.literal(`
          CASE 
            WHEN total_spent >= 50000 THEN 'High Value'
            WHEN total_spent >= 20000 THEN 'Medium Value'
            WHEN total_spent >= 5000 THEN 'Low Value'
            ELSE 'New'
          END
        `), 'segment'],
        [Customer.sequelize.fn('COUNT', Customer.sequelize.col('id')), 'count']
      ],
      group: [Customer.sequelize.literal(`
        CASE 
          WHEN total_spent >= 50000 THEN 'High Value'
          WHEN total_spent >= 20000 THEN 'Medium Value'
          WHEN total_spent >= 5000 THEN 'Low Value'
          ELSE 'New'
        END
      `)]
    });

    // Customer activity analysis
    const nowDate = new Date();
    const thirtyDaysAgo = new Date(nowDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(nowDate.getTime() - 90 * 24 * 60 * 60 * 1000);

    const [activeCustomers, inactiveCustomers, churnedCustomers] = await Promise.all([
      Customer.count({
        where: { last_order_date: { [Op.gte]: thirtyDaysAgo } }
      }),
      Customer.count({
        where: {
          last_order_date: {
            [Op.between]: [ninetyDaysAgo, thirtyDaysAgo]
          }
        }
      }),
      Customer.count({
        where: {
          last_order_date: { [Op.lt]: ninetyDaysAgo }
        }
      })
    ]);

    // Top performing cities
    const topCities = await Customer.findAll({
      attributes: [
        'city',
        [Customer.sequelize.fn('COUNT', Customer.sequelize.col('id')), 'customer_count'],
        [Customer.sequelize.fn('SUM', Customer.sequelize.col('total_spent')), 'total_revenue']
      ],
      where: { city: { [Op.ne]: null } },
      group: ['city'],
      order: [[Customer.sequelize.fn('COUNT', Customer.sequelize.col('id')), 'DESC']],
      limit: 10
    });

    res.json({
      success: true,
      data: {
        period,
        acquisitionTrend,
        valueSegments,
        activity: {
          active: activeCustomers,
          inactive: inactiveCustomers,
          churned: churnedCustomers
        },
        topCities
      }
    });
  } catch (error) {
    logger.error('Customer analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve customer analytics'
    });
  }
});

/**
 * @swagger
 * /api/analytics/campaigns:
 *   get:
 *     summary: Get campaign analytics
 *     tags: [Analytics]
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
 *         description: Campaign analytics retrieved successfully
 */
router.get('/campaigns', auth, async (req, res) => {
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

    // Campaign performance metrics
    const campaigns = await Campaign.findAll({
      where: { created_at: { [Op.gte]: dateFrom } },
      include: [{
        model: CommunicationLog,
        as: 'communicationLogs',
        attributes: ['status', 'sent_at'],
        required: false
      }]
    });

    const campaignMetrics = campaigns.map(campaign => {
      const logs = campaign.communicationLogs || [];
      const totalSent = logs.length;
      const delivered = logs.filter(log => log.status === 'delivered').length;
      const failed = logs.filter(log => log.status === 'failed').length;
      const pending = logs.filter(log => log.status === 'pending').length;
      const deliveryRate = totalSent > 0 ? (delivered / totalSent * 100) : 0;

      return {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        audience_size: campaign.audience_size,
        total_sent: totalSent,
        delivered,
        failed,
        pending,
        delivery_rate: deliveryRate,
        created_at: campaign.created_at
      };
    });

    // Overall campaign statistics
    const totalCampaigns = campaigns.length;
    const activeCampaigns = campaigns.filter(c => c.status === 'active').length;
    const completedCampaigns = campaigns.filter(c => c.status === 'completed').length;
    const totalMessagesSent = campaignMetrics.reduce((sum, c) => sum + c.total_sent, 0);
    const totalDelivered = campaignMetrics.reduce((sum, c) => sum + c.delivered, 0);
    const overallDeliveryRate = totalMessagesSent > 0 ? (totalDelivered / totalMessagesSent * 100) : 0;

    // Campaign performance by status
    const performanceByStatus = campaigns.reduce((acc, campaign) => {
      const status = campaign.status;
      if (!acc[status]) {
        acc[status] = { count: 0, totalSent: 0, delivered: 0 };
      }
      acc[status].count++;
      acc[status].totalSent += campaign.communicationLogs?.length || 0;
      acc[status].delivered += campaign.communicationLogs?.filter(log => log.status === 'delivered').length || 0;
      return acc;
    }, {});

    // Daily campaign activity
    const dailyActivity = campaigns.reduce((acc, campaign) => {
      const date = campaign.created_at.toISOString().split('T')[0];
      if (!acc[date]) {
        acc[date] = { campaigns: 0, messages: 0 };
      }
      acc[date].campaigns++;
      acc[date].messages += campaign.communicationLogs?.length || 0;
      return acc;
    }, {});

    res.json({
      success: true,
      data: {
        period,
        overview: {
          totalCampaigns,
          activeCampaigns,
          completedCampaigns,
          totalMessagesSent,
          totalDelivered,
          overallDeliveryRate: overallDeliveryRate.toFixed(2)
        },
        campaigns: campaignMetrics,
        performanceByStatus,
        dailyActivity
      }
    });
  } catch (error) {
    logger.error('Campaign analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve campaign analytics'
    });
  }
});

/**
 * @swagger
 * /api/analytics/export/{type}:
 *   get:
 *     summary: Export analytics data
 *     tags: [Analytics]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema:
 *           type: string
 *           enum: [customers, orders, campaigns]
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [csv, json]
 *           default: csv
 *     responses:
 *       200:
 *         description: Data exported successfully
 */
router.get('/export/:type', auth, async (req, res) => {
  try {
    const { type } = req.params;
    const { format = 'csv' } = req.query;

    let data;
    let filename;

    switch (type) {
      case 'customers':
        data = await Customer.findAll({
          attributes: ['id', 'name', 'email', 'phone', 'city', 'state', 'total_spent', 'total_orders', 'last_order_date', 'created_at']
        });
        filename = 'customers';
        break;
      case 'orders':
        data = await Order.findAll({
          include: [{
            model: Customer,
            as: 'customer',
            attributes: ['name', 'email']
          }],
          attributes: ['id', 'order_number', 'amount', 'status', 'order_date', 'created_at']
        });
        filename = 'orders';
        break;
      case 'campaigns':
        data = await Campaign.findAll({
          include: [{
            model: CommunicationLog,
            as: 'communicationLogs',
            attributes: ['status'],
            required: false
          }],
          attributes: ['id', 'name', 'description', 'status', 'audience_size', 'created_at']
        });
        filename = 'campaigns';
        break;
      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid export type'
        });
    }

    if (format === 'csv') {
      // Convert to CSV
      const csvHeader = Object.keys(data[0]?.toJSON() || {}).join(',');
      const csvRows = data.map(item => {
        const json = item.toJSON();
        return Object.values(json).map(value => 
          typeof value === 'string' && value.includes(',') ? `"${value}"` : value
        ).join(',');
      });
      const csvContent = [csvHeader, ...csvRows].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } else {
      res.json({
        success: true,
        data: data.map(item => item.toJSON())
      });
    }
  } catch (error) {
    logger.error('Export analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export data'
    });
  }
});

module.exports = router;

