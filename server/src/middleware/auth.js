import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getStore } from '../repositories/index.js';
import { ApiError } from '../utils/ApiError.js';

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

export async function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new ApiError(401, 'Authentication token required'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new ApiError(401, 'Authentication token required'));
    }

    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await getStore().users.findById(payload.sub);
    if (!user) {
      return next(new ApiError(401, 'User account no longer exists'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}
