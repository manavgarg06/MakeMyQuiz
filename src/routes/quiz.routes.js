import { Router } from 'express';
import { z } from 'zod';
import quizController from '../controllers/quiz.controller.js';
import validate from '../middleware/validate.js';
import authMiddleware from '../middleware/auth.js';

const router = Router();

const generateSchema = z.object({
  topic: z.string().min(1, 'Topic is required'),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  questionCount: z.number().refine(val => [5, 10, 15].includes(val), 'Invalid question count'),
  timerPerQuestion: z.number().refine(val => [10, 20, 30, 45, 60].includes(val), 'Invalid timer setting')
});

router.use(authMiddleware);

router.post('/generate', validate(generateSchema), quizController.generate);
router.get('/:quizId', quizController.getQuiz);
router.get('/:quizId/full', quizController.getQuizFull);

export default router;
