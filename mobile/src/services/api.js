import axios from 'axios';

// Configure base URL (default local Laravel API)
const BASE_URL = 'http://localhost:8000/api/v1';

const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

let authToken = null;

export const setAuthToken = (token) => {
  authToken = token;
  if (token) {
    apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete apiClient.defaults.headers.common['Authorization'];
  }
};

// Services Authentication
export const authService = {
  login: async (email, password) => {
    const res = await apiClient.post('/login', { email, password });
    if (res.data.token) {
      setAuthToken(res.data.token);
    }
    return res.data;
  },

  registerClient: async (data) => {
    const res = await apiClient.post('/register/client', data);
    if (res.data.token) {
      setAuthToken(res.data.token);
    }
    return res.data;
  },

  registerCourier: async (formData) => {
    // Multipart form data for file uploads (CNI + Vehicle photo)
    const res = await apiClient.post('/register/courier', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    if (res.data.token) {
      setAuthToken(res.data.token);
    }
    return res.data;
  },

  savePushToken: async (pushToken) => {
    const res = await apiClient.post('/user/push-token', { push_token: pushToken });
    return res.data;
  },

  getMe: async () => {
    const res = await apiClient.get('/me');
    return res.data;
  },

  updateProfile: async (formData) => {
    const isMultipart = formData instanceof FormData;
    const res = await apiClient.post('/user/profile', formData, {
      headers: isMultipart ? { 'Content-Type': 'multipart/form-data' } : {},
    });
    return res.data;
  },

  changePassword: async (data) => {
    const res = await apiClient.post('/user/change-password', data);
    return res.data;
  },

  logout: async () => {
    const res = await apiClient.post('/logout');
    setAuthToken(null);
    return res.data;
  },
};

// Services Client
export const clientService = {
  estimatePrice: async (params) => {
    const res = await apiClient.post('/client/deliveries/estimate-price', params);
    return res.data;
  },

  createDelivery: async (deliveryData) => {
    const res = await apiClient.post('/client/deliveries', deliveryData);
    return res.data;
  },

  getMyDeliveries: async () => {
    const res = await apiClient.get('/client/deliveries');
    return res.data;
  },

  getDeliveryDetail: async (id) => {
    const res = await apiClient.get(`/client/deliveries/${id}`);
    return res.data;
  },

  cancelDelivery: async (id) => {
    const res = await apiClient.post(`/client/deliveries/${id}/cancel`);
    return res.data;
  },

  rateDelivery: async (id, rating, review_comment = '') => {
    const res = await apiClient.post(`/client/deliveries/${id}/rate`, { rating, review_comment });
    return res.data;
  },
};

// Services Livreur
export const courierService = {
  toggleOnline: async () => {
    const res = await apiClient.post('/courier/toggle-online');
    return res.data;
  },

  updateLocation: async (latitude, longitude) => {
    const res = await apiClient.post('/courier/update-location', { latitude, longitude });
    return res.data;
  },

  getAvailableOrders: async () => {
    const res = await apiClient.get('/courier/available-orders');
    return res.data;
  },

  acceptDelivery: async (id) => {
    const res = await apiClient.post(`/courier/deliveries/${id}/accept`);
    return res.data;
  },

  updateDeliveryStatus: async (id, status, note = '') => {
    const res = await apiClient.post(`/courier/deliveries/${id}/update-status`, { status, note });
    return res.data;
  },

  completeDeliveryWithOtp: async (id, formData) => {
    const isMultipart = formData instanceof FormData;
    const res = await apiClient.post(`/courier/deliveries/${id}/complete-otp`, formData, {
      headers: isMultipart ? { 'Content-Type': 'multipart/form-data' } : {},
    });
    return res.data;
  },

  getWallet: async () => {
    const res = await apiClient.get('/courier/wallet');
    return res.data;
  },

  updateWalletSettings: async (mobile_money_provider, mobile_money_number) => {
    const res = await apiClient.post('/courier/wallet/settings', {
      mobile_money_provider,
      mobile_money_number,
    });
    return res.data;
  },

  requestPayout: async (amount) => {
    const res = await apiClient.post('/courier/wallet/payout', { amount });
    return res.data;
  },

  getMyDeliveries: async () => {
    const res = await apiClient.get('/courier/my-deliveries');
    return res.data;
  },
};

export default apiClient;
