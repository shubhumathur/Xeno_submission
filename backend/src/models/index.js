const { sequelize } = require('../config/database');
const User = require('./User');
const Customer = require('./Customer');
const Order = require('./Order');
const Campaign = require('./Campaign');
const CommunicationLog = require('./CommunicationLog');
const CampaignTag = require('./CampaignTag');
const AuditLog = require('./AuditLog');
const RateLimit = require('./RateLimit');

User.hasMany(Campaign, { foreignKey: 'created_by', as: 'campaigns' });
Campaign.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

Customer.hasMany(Order, { foreignKey: 'customer_id', as: 'orders' });
Order.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });

Campaign.hasMany(CommunicationLog, { foreignKey: 'campaign_id', as: 'communicationLogs' });
CommunicationLog.belongsTo(Campaign, { foreignKey: 'campaign_id', as: 'campaign' });

Customer.hasMany(CommunicationLog, { foreignKey: 'customer_id', as: 'communicationLogs' });
CommunicationLog.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });

Campaign.hasMany(CampaignTag, { foreignKey: 'campaign_id', as: 'tags' });
CampaignTag.belongsTo(Campaign, { foreignKey: 'campaign_id', as: 'campaign' });

User.hasMany(AuditLog, { foreignKey: 'user_id', as: 'auditLogs' });
AuditLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

const syncDatabase = async () => {
  try {
    await sequelize.sync({ alter: true });
    console.log('Database synchronized successfully');
  } catch (error) {
    console.error('Error synchronizing database:', error);
    throw error;
  }
};

module.exports = {
  sequelize,
  User,
  Customer,
  Order,
  Campaign,
  CommunicationLog,
  CampaignTag,
  AuditLog,
  RateLimit,
  syncDatabase
};
