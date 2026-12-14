import { apiClient } from './client.js';

export const executionApi = {
  list: (params) => apiClient.get('/executions', { params }).then((r) => r.data.data),
  get: (id) => apiClient.get(`/executions/${id}`).then((r) => r.data.data.execution),
};
