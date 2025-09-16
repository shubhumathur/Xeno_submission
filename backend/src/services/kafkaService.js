const { Kafka } = require('kafkajs');
const logger = require('../utils/logger');

class KafkaService {
  constructor() {
    this.kafka = new Kafka({
      clientId: process.env.KAFKA_CLIENT_ID || 'crm-backend',
      brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
      retry: {
        initialRetryTime: 100,
        retries: 8
      }
    });
    
    this.producer = this.kafka.producer();
    this.consumer = this.kafka.consumer({ groupId: 'crm-consumer-group' });
    this.isConnected = false;
  }

  async connect() {
    try {
      await this.producer.connect();
      await this.consumer.connect();
      this.isConnected = true;
      logger.info('Kafka connected successfully');
    } catch (error) {
      logger.error('Failed to connect to Kafka:', error);
      throw error;
    }
  }

  async disconnect() {
    try {
      await this.producer.disconnect();
      await this.consumer.disconnect();
      this.isConnected = false;
      logger.info('Kafka disconnected successfully');
    } catch (error) {
      logger.error('Failed to disconnect from Kafka:', error);
      throw error;
    }
  }

  async publishMessage(topic, message, key = null) {
    try {
      if (!this.isConnected) {
        await this.connect();
      }

      const result = await this.producer.send({
        topic,
        messages: [{
          key: key || Date.now().toString(),
          value: JSON.stringify(message),
          timestamp: Date.now().toString()
        }]
      });

      logger.info(`Message published to topic ${topic}:`, result[0]);
      return result;
    } catch (error) {
      logger.error(`Failed to publish message to topic ${topic}:`, error);
      throw error;
    }
  }

  async subscribeToTopic(topic, callback) {
    try {
      if (!this.isConnected) {
        await this.connect();
      }

      await this.consumer.subscribe({ topic, fromBeginning: false });
      
      await this.consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
          try {
            const messageValue = JSON.parse(message.value.toString());
            logger.info(`Received message from topic ${topic}:`, messageValue);
            await callback(messageValue, topic, partition);
          } catch (error) {
            logger.error(`Error processing message from topic ${topic}:`, error);
          }
        }
      });

      logger.info(`Subscribed to topic: ${topic}`);
    } catch (error) {
      logger.error(`Failed to subscribe to topic ${topic}:`, error);
      throw error;
    }
  }

  async publishCustomerData(customerData) {
    return this.publishMessage('customer-ingestion', {
      type: 'customer',
      data: customerData,
      timestamp: new Date().toISOString()
    }, customerData.email);
  }

  async publishOrderData(orderData) {
    return this.publishMessage('order-ingestion', {
      type: 'order',
      data: orderData,
      timestamp: new Date().toISOString()
    }, orderData.order_number);
  }

  async publishCampaignData(campaignData) {
    return this.publishMessage('campaign-creation', {
      type: 'campaign',
      data: campaignData,
      timestamp: new Date().toISOString()
    }, campaignData.id.toString());
  }

  async publishMessageDelivery(messageData) {
    return this.publishMessage('message-delivery', {
      type: 'message',
      data: messageData,
      timestamp: new Date().toISOString()
    }, messageData.id.toString());
  }
}

module.exports = new KafkaService();
