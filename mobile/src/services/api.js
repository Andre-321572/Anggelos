import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Adresse de l'API. Les builds EAS la reçoivent par eas.json (env.EXPO_PUBLIC_API_URL),
// mais `eas update` ne lit pas ces variables : hors développement, on retombe donc
// sur le serveur de production, jamais sur l'adresse locale.
const PRODUCTION_API_URL = 'https://livreurs.digitalforges.org/api/v1';
// Serveur Laravel local vu depuis l'émulateur Android (expo start).
const LOCAL_API_URL = 'http://10.0.2.2:8000/api/v1';

export const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? LOCAL_API_URL : PRODUCTION_API_URL);

const TOKEN_KEY = 'anggelos_auth_token';

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Messages d'erreur réseau compréhensibles pour l'utilisateur
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error.response?.data;
    if (error.response?.status === 429) {
      error.response.data = {
        ...(data && typeof data === 'object' ? data : {}),
        message: 'Trop de tentatives. Patientez quelques minutes puis réessayez.',
      };
    } else if (error.response && !(data && typeof data === 'object' && data.message)) {
      // Réponse sans message (page d'erreur de l'hébergeur, panne du serveur) : message en français
      const status = error.response.status;
      const message =
        status >= 500
          ? `Le serveur ne répond pas correctement (erreur ${status}). Réessayez dans un instant.`
          : `La demande a été refusée par le serveur (erreur ${status}). Réessayez ou contactez Anggelos.`;
      error.response.data = { ...(data && typeof data === 'object' ? data : {}), message };
      error.message = message;
    } else if (!error.response) {
      error.message = 'Connexion impossible. Vérifiez votre connexion Internet.';
    }
    return Promise.reject(error);
  }
);

let authToken = null;

// Le jeton est mémorisé sur le téléphone : l'utilisateur reste connecté entre deux ouvertures
export const setAuthToken = (token) => {
  authToken = token;
  if (token) {
    apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    AsyncStorage.setItem(TOKEN_KEY, token).catch(() => {});
  } else {
    delete apiClient.defaults.headers.common['Authorization'];
    AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
  }
};

/**
 * Restaure la session enregistrée au démarrage. Renvoie l'utilisateur, ou null.
 * Hors connexion, le jeton est conservé pour réessayer au prochain lancement.
 */
export const restoreSession = async () => {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return null;

  authToken = token;
  apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;

  try {
    const res = await apiClient.get('/me');
    return res.data.user;
  } catch (err) {
    if (err.response?.status === 401) {
      setAuthToken(null);
    }
    return null;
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

  registerCourier: async (data) => {
    // Dossier en JSON avec les photos en base64 : le pare-feu de l'hébergeur refuse
    // les envois de fichiers (erreur 406). Délai plus long : quatre photos à envoyer.
    const res = await apiClient.post('/register/courier', data, { timeout: 120000 });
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

  // { name, phone } ou { avatar: photo en base64 } (jamais d'envoi de fichier : bloqué par l'hébergeur)
  updateProfile: async (data) => {
    const res = await apiClient.post('/user/profile', data, { timeout: 60000 });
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

  // Encaissement des frais à l'arrivée
  getPaymentStatus: async (id) => {
    const res = await apiClient.get(`/courier/deliveries/${id}/payment`);
    return res.data;
  },

  confirmCashPayment: async (id) => {
    const res = await apiClient.post(`/courier/deliveries/${id}/payment/cash`);
    return res.data;
  },

  requestMobileMoneyPayment: async (id, method, phone_number) => {
    const res = await apiClient.post(`/courier/deliveries/${id}/payment/mobile-money`, { method, phone_number });
    return res.data;
  },
};

// Discussion livreur ↔ client qui a commandé : messages, notes vocales, appels dans l'application
export const chatService = {
  getMessages: async (deliveryId, after = 0) => {
    const res = await apiClient.get(`/deliveries/${deliveryId}/messages`, { params: after ? { after } : {} });
    return res.data;
  },

  sendText: async (deliveryId, body) => {
    const res = await apiClient.post(`/deliveries/${deliveryId}/messages`, { body });
    return res.data;
  },

  // audio : data URL base64 enregistrée dans l'application ; duration en secondes
  sendVoice: async (deliveryId, audio, duration) => {
    const res = await apiClient.post(`/deliveries/${deliveryId}/messages/voice`, { audio, duration }, { timeout: 60000 });
    return res.data;
  },

  inbox: async () => {
    const res = await apiClient.get('/chat/inbox', { timeout: 15000 });
    return res.data;
  },

  callConfig: async () => {
    const res = await apiClient.get('/chat/call-config', { timeout: 15000 });
    return res.data;
  },

  startCall: async (deliveryId, offer) => {
    const res = await apiClient.post(`/deliveries/${deliveryId}/calls`, { offer });
    return res.data;
  },

  getCall: async (callId) => {
    const res = await apiClient.get(`/calls/${callId}`, { timeout: 10000 });
    return res.data;
  },

  answerCall: async (callId, answer) => {
    const res = await apiClient.post(`/calls/${callId}/answer`, { answer });
    return res.data;
  },

  declineCall: async (callId) => {
    const res = await apiClient.post(`/calls/${callId}/decline`);
    return res.data;
  },

  endCall: async (callId) => {
    const res = await apiClient.post(`/calls/${callId}/end`);
    return res.data;
  },
};

// Moyens de paiement (Espèces, Mixx by Yas, Moov Money)
export const paymentService = {
  getMethods: async () => {
    const res = await apiClient.get('/payment-methods');
    return res.data;
  },
};

export default apiClient;
