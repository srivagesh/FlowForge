import { apiClient } from './client.js';

export const workflowApi = {
  list: (params) => apiClient.get('/workflows', { params }).then((r) => r.data.data),
  get: (id) => apiClient.get(`/workflows/${id}`).then((r) => r.data.data.workflow),
  create: (payload) => apiClient.post('/workflows', payload).then((r) => r.data.data.workflow),
  update: (id, payload) => apiClient.put(`/workflows/${id}`, payload).then((r) => r.data.data.workflow),
  toggle: (id) => apiClient.patch(`/workflows/${id}/toggle`).then((r) => r.data.data.workflow),
  duplicate: (id) => apiClient.post(`/workflows/${id}/duplicate`).then((r) => r.data.data.workflow),
  remove: (id) => apiClient.delete(`/workflows/${id}`).then((r) => r.data),
  execute: (id, payload = {}) =>
    apiClient.post(`/workflows/${id}/execute`, payload).then((r) => r.data.data.execution),
  seedSamples: () => apiClient.post('/workflows/seed-samples').then((r) => r.data.data),
};
