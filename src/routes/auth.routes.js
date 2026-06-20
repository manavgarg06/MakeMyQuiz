import { Router } from 'express';
import { z } from 'zod';
import authController from '../controllers/auth.controller.js';
import validate from '../middleware/validate.js';
import authMiddleware from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long')
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required')
});

const guestSchema = z.object({
  name: z.string().min(1, 'Display name is required')
});

router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.post('/guest', validate(guestSchema), authController.guest);
router.get('/me', authMiddleware, authController.me);

export default router;
