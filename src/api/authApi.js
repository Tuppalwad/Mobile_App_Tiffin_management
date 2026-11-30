/**
 * Auth API Service
 */

import apiClient from './client';

export const authApi = {
  // Mobile + Password Auth
  loginWithPassword: (phone, password, fcm_token) =>
    apiClient.post('/auth/login', { phone, password, fcm_token }),
  registerWithPassword: (phone, password, name, fcm_token) =>
    apiClient.post('/auth/register', { phone, password, name, fcm_token }),

  // OTP Auth (commented out for future use)
  // sendOtp: (phone) => apiClient.post('/auth/send-otp', { phone }),
  // verifyOtp: (phone, otp, fcm_token) => apiClient.post('/auth/verify-otp', { phone, otp, fcm_token }),

  // Update FCM device push token
  updateFcmToken: (fcm_token) => apiClient.post('/auth/fcm-token', { fcm_token }),

  // Select User Role ('owner' | 'customer')
  selectRole: (role) => apiClient.post('/auth/select-role', { role }),

  // Get current user profile
  getProfile: () => apiClient.get('/auth/profile'),

  // Update profile
  updateProfile: (data) => apiClient.put('/auth/profile', data),

  // Logout
  logout: () => apiClient.post('/auth/logout'),
};

