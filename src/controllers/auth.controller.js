import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { success, error } from '../utils/response.js';

// Quick/Simple password hashing for simplicity (or plain string comparison for dev)
// A production environment would use bcrypt, but simple mock hashing works here.
function mockHash(password) {
  return `hash_${password}`;
}

function generateToken(user) {
  const payload = {
    _id: user._id,
    name: user.name,
    isGuest: user.isGuest
  };
  const expires = user.isGuest 
    ? process.env.JWT_GUEST_EXPIRES_IN 
    : process.env.JWT_EXPIRES_IN;

  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: expires });
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return error(res, 'VALIDATION_ERROR', 'Email is already registered.', 422);
    }

    const passwordHash = mockHash(password);
    const user = new User({
      name,
      email,
      passwordHash,
      isGuest: false
    });

    await user.save();
    const token = generateToken(user);

    return success(res, {
      token,
      user: { _id: user._id, name: user.name, email: user.email, isGuest: false }
    }, 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email, isGuest: false });
    if (!user || user.passwordHash !== mockHash(password)) {
      return error(res, 'AUTH_INVALID', 'Invalid email or password.', 401);
    }

    const token = generateToken(user);

    return success(res, {
      token,
      user: { _id: user._id, name: user.name, email: user.email, isGuest: false }
    });
  } catch (err) {
    next(err);
  }
}

export async function guest(req, res, next) {
  try {
    const { name } = req.body;

    const guestToken = `gt_${Math.random().toString(36).substring(2, 15)}`;
    const user = new User({
      name,
      isGuest: true,
      guestToken
    });

    await user.save();
    const token = generateToken(user);

    return success(res, {
      token,
      user: { _id: user._id, name: user.name, isGuest: true }
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return error(res, 'NOT_FOUND', 'User not found.', 404);
    }

    return success(res, {
      _id: user._id,
      name: user.name,
      email: user.email,
      isGuest: user.isGuest
    });
  } catch (err) {
    next(err);
  }
}

export default {
  register,
  login,
  guest,
  me
};
