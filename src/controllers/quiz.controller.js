import Quiz from '../models/Quiz.js';
import { generateQuiz } from '../services/ai.service.js';
import { success, error } from '../utils/response.js';

function stripAnswers(quiz) {
  const quizObj = quiz.toObject ? quiz.toObject() : quiz;
  if (quizObj.questions) {
    quizObj.questions = quizObj.questions.map(q => {
      const { correctOptionId, explanation, ...rest } = q;
      return rest;
    });
  }
  return quizObj;
}

export async function generate(req, res, next) {
  try {
    const { topic, difficulty, questionCount, timerPerQuestion } = req.body;

    // Generate questions via AI service
    const generated = await generateQuiz({ topic, difficulty, questionCount });

    // Save to Database
    const quiz = new Quiz({
      topic,
      difficulty,
      questionCount,
      timerPerQuestion,
      questions: generated.questions,
      createdBy: req.user._id
    });

    await quiz.save();

    // Strip answers before sending back to client
    const strippedQuiz = stripAnswers(quiz);
    strippedQuiz.quizId = quiz._id;
    delete strippedQuiz._id; // Format matches Section 6.2 spec

    return success(res, strippedQuiz);
  } catch (err) {
    if (err.code === 'GENERATION_FAILED') {
      return error(res, 'GENERATION_FAILED', err.message, 500);
    } else if (err.code === 'API_ERROR') {
      return error(res, 'API_ERROR', err.message, 502);
    }
    next(err);
  }
}

export async function getQuiz(req, res, next) {
  try {
    const { quizId } = req.params;
    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return error(res, 'QUIZ_NOT_FOUND', 'Quiz not found.', 404);
    }

    return success(res, stripAnswers(quiz));
  } catch (err) {
    next(err);
  }
}

export async function getQuizFull(req, res, next) {
  try {
    const { quizId } = req.params;
    const quiz = await Quiz.findById(quizId);
    if (!quiz) {
      return error(res, 'QUIZ_NOT_FOUND', 'Quiz not found.', 404);
    }

    // Verify requesting user is the creator
    if (quiz.createdBy.toString() !== req.user._id.toString()) {
      return error(res, 'NOT_HOST', 'Only the host creator can view the full quiz details.', 403);
    }

    return success(res, quiz);
  } catch (err) {
    next(err);
  }
}

export default {
  generate,
  getQuiz,
  getQuizFull
};
