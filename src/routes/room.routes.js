import { Router } from 'express';
import { z } from 'zod';
import roomController from '../controllers/room.controller.js';
import validate from '../middleware/validate.js';
import authMiddleware from '../middleware/auth.js';

const router = Router();

const createSchema = z.object({
  quizId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid quiz ID format'),
  mode: z.enum(['single', 'multi']).optional().default('multi')
});

const joinSchema = z.object({
  code: z.string().length(6, 'Room code must be exactly 6 characters').toUpperCase()
});

router.use(authMiddleware);

router.post('/create', validate(createSchema), roomController.create);
router.post('/join', validate(joinSchema), roomController.join);
router.get('/:roomId', roomController.getRoom);
router.get('/:roomId/leaderboard', roomController.getLeaderboard);
router.delete('/:roomId', roomController.remove);

export default router;
