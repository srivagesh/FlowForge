import { getStore } from '../repositories/index.js';
import { ApiError } from '../utils/ApiError.js';
import { signToken } from '../middleware/auth.js';

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const store = getStore();

    const existingUser = await store.users.findByEmail(email);
    if (existingUser) {
      return next(new ApiError(409, 'An account with this email already exists'));
    }

    const user = await store.users.create({ name, email, password });
    const token = signToken(user._id);

    return res.status(201).json({
      success: true,
      data: { token, user },
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const store = getStore();

    const user = await store.users.findByEmail(email, { includePassword: true });
    if (!user) {
      return next(new ApiError(401, 'Invalid email or password'));
    }

    const isMatch = await store.users.comparePassword(user, password);
    if (!isMatch) {
      return next(new ApiError(401, 'Invalid email or password'));
    }

    const sanitized = await store.users.findById(user._id);
    const token = signToken(user._id);

    return res.status(200).json({
      success: true,
      data: { token, user: sanitized },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    data: { user: req.user },
  });
}
