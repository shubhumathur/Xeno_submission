const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RateLimit = sequelize.define('RateLimit', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  identifier: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  endpoint: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  request_count: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
    validate: {
      min: 0
    }
  },
  window_start: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'rate_limits',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    {
      unique: true,
      fields: ['identifier', 'endpoint']
    },
    {
      fields: ['window_start']
    }
  ]
});

module.exports = RateLimit;

