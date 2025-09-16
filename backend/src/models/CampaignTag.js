const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CampaignTag = sequelize.define('CampaignTag', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  campaign_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'campaigns',
      key: 'id'
    }
  },
  tag: {
    type: DataTypes.STRING(100),
    allowNull: false
  }
}, {
  tableName: 'campaign_tags',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    {
      fields: ['campaign_id']
    },
    {
      fields: ['tag']
    },
    {
      unique: true,
      fields: ['campaign_id', 'tag']
    }
  ]
});

module.exports = CampaignTag;

