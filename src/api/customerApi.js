/**
 * Customer & Notification API Services
 */

import apiClient from './client';

export const customerApi = {
  // Profile
  getProfile: () => apiClient.get('/customer/profile'),
  updateProfile: (data) => apiClient.put('/customer/profile', data),

  // Discover Providers
  getProviders: (params) => apiClient.get('/customer/providers', { params }),
  getProviderDetails: (id) => apiClient.get(`/customer/providers/${id}`),

  // Orders
  createOrder: (data, config) => apiClient.post('/customer/orders', data, config),
  payOrders: (data, config) => apiClient.post('/customer/orders/pay', data, config),
  getOrders: (params) => apiClient.get('/customer/orders', { params }),
  getOrderById: (id) => apiClient.get(`/customer/orders/${id}`),
  cancelOrder: (id) => apiClient.patch(`/customer/orders/${id}/cancel`),

  // Subscriptions
  createSubscription: (data, config) => apiClient.post('/customer/subscriptions', data, config),
  paySubscriptions: (data, config) => apiClient.post('/customer/subscriptions/pay', data, config),
  getSubscriptions: (params) => apiClient.get('/customer/subscriptions', { params }),
  requestCancelSubscription: (id, data) => apiClient.post(`/customer/subscriptions/${id}/cancel-request`, data),

  // Skip Tiffin
  requestSkipTiffin: (data, config) => apiClient.post('/customer/skips', data, config),
  getSkips: () => apiClient.get('/customer/skips'),

  // Payments
  getPayments: () => apiClient.get('/customer/payments'),
};

export const notificationApi = {
  getNotifications: (params) => apiClient.get('/notifications', { params }),
  markAsRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  markAllAsRead: () => apiClient.patch('/notifications/read-all'),
};

