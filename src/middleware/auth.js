import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: { code: 'AUTH_REQUIRED', message: 'No authorization token was provided.' }
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Quick validation that user exists in DB
    const user = await User.findById(decoded._id);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: { code: 'AUTH_INVALID', message: 'User does not exist.' }
      });
    }

    req.user = decoded; // { _id, name, isGuest }
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: { code: 'AUTH_INVALID', message: 'Token is invalid or expired.' }
    });
  }
}

export default authMiddleware;
