// User types
export interface User {
  id: number;
  email: string;
  name: string;
  picture?: string;
  role: 'super_admin' | 'marketing_manager';
  created_at: string;
  updated_at: string;
}

// Customer types
export interface Customer {
  id: number;
  email: string;
  phone?: string;
  name: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  total_spent: number;
  total_orders: number;
  last_order_date?: string;
  created_at: string;
  updated_at: string;
  orders?: Order[];
  metrics?: {
    totalOrders: number;
    completedOrders: number;
    averageOrderValue: string;
    lastOrderDays: number | null;
  };
}

// Order types
export interface Order {
  id: number;
  customer_id: number;
  order_number: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'cancelled' | 'refunded';
  order_date: string;
  created_at: string;
  updated_at: string;
  customer?: Customer;
}

// Campaign types
export interface CampaignRule {
  conditions: CampaignCondition[];
  logic: 'AND' | 'OR';
  description?: string;
}

export interface CampaignCondition {
  field: string;
  operator: string;
  value: any;
  dataType: 'string' | 'number' | 'date' | 'boolean';
}

export interface Campaign {
  id: number;
  name: string;
  description?: string;
  rules: CampaignRule;
  audience_size: number;
  status: 'draft' | 'active' | 'paused' | 'completed';
  created_by: number;
  scheduled_at?: string;
  created_at: string;
  updated_at: string;
  tags?: CampaignTag[];
  communicationLogs?: CommunicationLog[];
  metrics?: {
    totalSent: number;
    delivered: number;
    failed: number;
    pending: number;
    bounced: number;
    deliveryRate: string;
    failureRate: string;
  };
}

export interface CampaignTag {
  id: number;
  campaign_id: number;
  tag: string;
  created_at: string;
}

// Communication types
export interface CommunicationLog {
  id: number;
  campaign_id: number;
  customer_id: number;
  message_type: 'email' | 'sms' | 'push';
  subject?: string;
  content: string;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'bounced';
  delivery_attempts: number;
  max_attempts: number;
  vendor_message_id?: string;
  error_message?: string;
  sent_at?: string;
  delivered_at?: string;
  created_at: string;
  updated_at: string;
  campaign?: Campaign;
  customer?: Customer;
}

// Analytics types
export interface DashboardAnalytics {
  period: string;
  overview: {
    totalCustomers: number;
    totalOrders: number;
    totalCampaigns: number;
    recentCustomers: number;
    recentOrders: number;
    recentCampaigns: number;
  };
  revenue: {
    total: string;
    averageOrderValue: string;
    dailyTrend: Record<string, number>;
  };
  campaigns: CampaignMetrics[];
  topCustomers: CustomerRevenue[];
  geoDistribution: GeoDistribution[];
}

export interface CampaignMetrics {
  id: number;
  name: string;
  status: string;
  audience_size: number;
  total_sent: number;
  delivered: number;
  failed: number;
  delivery_rate: number;
}

export interface CustomerRevenue {
  customer_id: number;
  total_revenue: number;
  customer: {
    id: number;
    name: string;
    email: string;
  };
}

export interface GeoDistribution {
  city: string;
  state: string;
  count: number;
}

// AI types
export interface AISegmentRules {
  rules: CampaignRule;
  audienceSize: number;
  preview: string;
}

export interface AIMessageSuggestion {
  subject: string;
  content: string;
  tone: 'friendly' | 'professional' | 'urgent' | 'casual';
  callToAction: string;
  personalization: string[];
}

export interface AICampaignInsight {
  insight: string;
  stats: {
    campaign_name: string;
    total_sent: number;
    delivered: number;
    failed: number;
    delivery_rate: number;
    audience_size: number;
    created_at: string;
  };
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: any[];
}

export interface PaginatedResponse<T = any> {
  success: boolean;
  data: {
    [key: string]: T[];
    pagination: {
      currentPage: number;
      totalPages: number;
      totalItems: number;
      itemsPerPage: number;
    };
  };
}

// Form types
export interface CustomerFormData {
  email: string;
  name: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
}

export interface OrderFormData {
  customer_id: number;
  order_number: string;
  amount: number;
  currency?: string;
  status?: string;
}

export interface CampaignFormData {
  name: string;
  description?: string;
  rules: CampaignRule;
  scheduled_at?: string;
}

export interface MessageFormData {
  subject: string;
  content: string;
  message_type: 'email' | 'sms' | 'push';
}

// Filter types
export interface CustomerFilters {
  page?: number;
  limit?: number;
  search?: string;
  minSpent?: number;
  city?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface OrderFilters {
  page?: number;
  limit?: number;
  customer_id?: number;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  minAmount?: number;
  maxAmount?: number;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

export interface CampaignFilters {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
}

// Socket types
export interface SocketDeliveryUpdate {
  messageId: string;
  status: string;
  campaignId: number;
  timestamp: string;
}

// Chart data types
export interface ChartDataPoint {
  name: string;
  value: number;
  [key: string]: any;
}

export interface TimeSeriesDataPoint {
  date: string;
  value: number;
  [key: string]: any;
}

