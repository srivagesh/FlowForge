import { isPostgresMode } from '../config/env.js';
import { mongoStore } from './mongoStore.js';
import { postgresStore } from './postgresStore.js';

export function getStore() {
  return isPostgresMode() ? postgresStore : mongoStore;
}
