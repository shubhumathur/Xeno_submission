import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001';

// Create axios instance
const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      window.location.href = '/auth/signin';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

// Customer API
export const customerAPI = {
  getAll: (params?: any) => api.get('/customers', { params }),
  getById: (id: number) => api.get(`/customers/${id}`),
  create: (data: any) => api.post('/customers', data),
  update: (id: number, data: any) => api.put(`/customers/${id}`, data),
  delete: (id: number) => api.delete(`/customers/${id}`),
  bulkImport: (data: any) => api.post('/customers/bulk', data),
};

// Order API
export const orderAPI = {
  getAll: (params?: any) => api.get('/orders', { params }),
  getById: (id: number) => api.get(`/orders/${id}`),
  create: (data: any) => api.post('/orders', data),
  update: (id: number, data: any) => api.put(`/orders/${id}`, data),
  getAnalytics: (params?: any) => api.get('/orders/analytics/overview', { params }),
  bulkImport: (data: any) => api.post('/orders/bulk', data),
};

// Campaign API
export const campaignAPI = {
  getAll: (params?: any) => api.get('/campaigns', { params }),
  getById: (id: number) => api.get(`/campaigns/${id}`),
  create: (data: any) => api.post('/campaigns', data),
  update: (id: number, data: any) => api.put(`/campaigns/${id}`, data),
  delete: (id: number) => api.delete(`/campaigns/${id}`),
  getAudience: (id: number, params?: any) => api.get(`/campaigns/${id}/audience`, { params }),
  launch: (id: number, data: any) => api.post(`/campaigns/${id}/launch`, data),
  getInsights: (id: number) => api.get(`/campaigns/${id}/insights`),
  // AI endpoints
  convertNaturalLanguage: (data: any) => api.post('/campaigns/ai/natural-language', data),
  getMessageSuggestions: (data: any) => api.post('/campaigns/ai/message-suggestions', data),
};

// Analytics API
export const analyticsAPI = {
  getDashboard: (params?: any) => api.get('/analytics/dashboard', { params }),
  getCustomers: (params?: any) => api.get('/analytics/customers', { params }),
  getCampaigns: (params?: any) => api.get('/analytics/campaigns', { params }),
  export: (type: string, format: string = 'csv') => 
    api.get(`/analytics/export/${type}`, { 
      params: { format },
      responseType: 'blob'
    }),
};

// Webhook API
export const webhookAPI = {
  testDelivery: (data: any) => api.post('/webhooks/test-delivery', data),
  retryFailed: (data: any) => api.post('/webhooks/retry-failed', data),
  health: () => api.get('/webhooks/health'),
};

export default api;

