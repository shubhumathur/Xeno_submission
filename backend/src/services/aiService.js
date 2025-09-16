const OpenAI = require('openai');
const logger = require('../utils/logger');

class AIService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  async convertNaturalLanguageToRules(naturalLanguageQuery) {
    try {
      const prompt = `
        Convert the following natural language query into structured segment rules for a CRM system.
        
        Query: "${naturalLanguageQuery}"
        
        Return a JSON object with the following structure:
        {
          "conditions": [
            {
              "field": "field_name",
              "operator": "operator",
              "value": "value",
              "dataType": "string|number|date|boolean"
            }
          ],
          "logic": "AND|OR",
          "description": "Human readable description of the segment"
        }
        
        Available fields: email, name, total_spent, total_orders, last_order_date, city, state, country
        Available operators: equals, not_equals, greater_than, less_than, greater_than_or_equal, less_than_or_equal, contains, not_contains, is_empty, is_not_empty, in, not_in
        For dates, use ISO format or relative terms like "3 months ago", "last 30 days"
        
        Examples:
        - "Customers who spent more than 5000" -> {"conditions": [{"field": "total_spent", "operator": "greater_than", "value": 5000, "dataType": "number"}], "logic": "AND", "description": "Customers who spent more than ₹5,000"}
        - "High value customers from Mumbai" -> {"conditions": [{"field": "total_spent", "operator": "greater_than", "value": 20000, "dataType": "number"}, {"field": "city", "operator": "equals", "value": "Mumbai", "dataType": "string"}], "logic": "AND", "description": "High value customers from Mumbai"}
        - "Inactive customers who haven't ordered in 3 months" -> {"conditions": [{"field": "last_order_date", "operator": "less_than", "value": "3 months ago", "dataType": "date"}], "logic": "AND", "description": "Inactive customers who haven't ordered in 3 months"}
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: "You are an expert at converting natural language queries into structured database rules for CRM segmentation. Always return valid JSON."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.1,
        max_tokens: 1000
      });

      const result = JSON.parse(response.choices[0].message.content);
      logger.info('AI converted natural language to rules:', result);
      return result;
    } catch (error) {
      logger.error('Error converting natural language to rules:', error);
      throw new Error('Failed to convert natural language to rules');
    }
  }

  async generateMessageSuggestions(campaignObjective, segmentRules, customerContext = {}) {
    try {
      const prompt = `
        Generate 3 personalized message templates for a CRM campaign based on the following information:
        
        Campaign Objective: "${campaignObjective}"
        Segment Rules: ${JSON.stringify(segmentRules)}
        Customer Context: ${JSON.stringify(customerContext)}
        
        Return a JSON array with 3 message objects:
        [
          {
            "subject": "Email subject line",
            "content": "Message content with personalization placeholders like {{name}}, {{total_spent}}, etc.",
            "tone": "friendly|professional|urgent|casual",
            "callToAction": "Suggested call to action",
            "personalization": ["name", "total_spent", "last_order_date"]
          }
        ]
        
        Make the messages engaging, personalized, and aligned with the campaign objective.
        Use Indian context and currency (₹) where appropriate.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: "You are an expert marketing copywriter specializing in CRM campaigns. Generate engaging, personalized message templates."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 1500
      });

      const result = JSON.parse(response.choices[0].message.content);
      logger.info('AI generated message suggestions:', result);
      return result;
    } catch (error) {
      logger.error('Error generating message suggestions:', error);
      throw new Error('Failed to generate message suggestions');
    }
  }

  async generateCampaignInsight(campaignStats) {
    try {
      const prompt = `
        Generate a human-readable insight summary for a CRM campaign based on these statistics:
        
        ${JSON.stringify(campaignStats)}
        
        Provide a concise, insightful summary that highlights:
        - Key performance metrics
        - Notable patterns or trends
        - Recommendations for improvement
        - Audience engagement insights
        
        Keep it under 200 words and make it actionable for marketing managers.
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: "You are a marketing analytics expert. Generate insightful, actionable campaign summaries."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 500
      });

      const result = response.choices[0].message.content;
      logger.info('AI generated campaign insight:', result);
      return result;
    } catch (error) {
      logger.error('Error generating campaign insight:', error);
      throw new Error('Failed to generate campaign insight');
    }
  }

  async suggestCampaignTags(campaignData) {
    try {
      const prompt = `
        Suggest relevant tags for a CRM campaign based on the following data:
        
        Campaign Name: ${campaignData.name}
        Description: ${campaignData.description || 'N/A'}
        Rules: ${JSON.stringify(campaignData.rules)}
        Content: ${campaignData.content || 'N/A'}
        
        Return a JSON array of suggested tags (3-5 tags):
        ["tag1", "tag2", "tag3"]
        
        Common tag categories:
        - Customer lifecycle: "New Customer", "Retention", "Reactivation", "Win-back"
        - Value segments: "High Value", "Mid Value", "Low Value"
        - Behavior: "Frequent Buyer", "Inactive", "Churned", "Loyal"
        - Campaign type: "Promotional", "Educational", "Transactional", "Seasonal"
        - Demographics: "Urban", "Rural", "Metro", "Tier-2"
      `;

      const response = await this.openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content: "You are an expert at categorizing and tagging marketing campaigns. Suggest relevant, concise tags."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.2,
        max_tokens: 200
      });

      const result = JSON.parse(response.choices[0].message.content);
      logger.info('AI suggested campaign tags:', result);
      return result;
    } catch (error) {
      logger.error('Error suggesting campaign tags:', error);
      throw new Error('Failed to suggest campaign tags');
    }
  }
}

module.exports = new AIService();
