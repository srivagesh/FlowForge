import { create } from 'zustand';
import { authApi } from '../api/authApi.js';
import { getApiErrorMessage } from '../api/client.js';

export const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem('flowforge_token') || null,
  isBootstrapping: Boolean(localStorage.getItem('flowforge_token')),
  error: null,

  bootstrap: async () => {
    const token = localStorage.getItem('flowforge_token');
    if (!token) {
      set({ user: null, token: null, isBootstrapping: false });
      return;
    }
    try {
      const { user } = await authApi.me();
      set({ user, token, isBootstrapping: false, error: null });
    } catch {
      localStorage.removeItem('flowforge_token');
      set({ user: null, token: null, isBootstrapping: false });
    }
  },

  login: async (credentials) => {
    set({ error: null });
    try {
      const { token, user } = await authApi.login(credentials);
      localStorage.setItem('flowforge_token', token);
      set({ token, user, error: null });
      return user;
    } catch (err) {
      const message = getApiErrorMessage(err, 'Login failed');
      set({ error: message });
      throw new Error(message);
    }
  },

  register: async (payload) => {
    set({ error: null });
    try {
      const { token, user } = await authApi.register(payload);
      localStorage.setItem('flowforge_token', token);
      set({ token, user, error: null });
      return user;
    } catch (err) {
      const message = getApiErrorMessage(err, 'Registration failed');
      set({ error: message });
      throw new Error(message);
    }
  },

  logout: () => {
    localStorage.removeItem('flowforge_token');
    set({ user: null, token: null, error: null });
  },
}));
