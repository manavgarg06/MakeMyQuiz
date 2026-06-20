import Room from '../models/Room.js';
import Quiz from '../models/Quiz.js';
import scoringService from '../services/scoring.service.js';
import { logger } from '../utils/logger.js';

// Map to track active intervals and timeouts per room: roomId -> { timer, interval, currentQuestionId }
const activeLoops = new Map();

export async function startGameLoop(io, room) {
  const roomId = room._id.toString();
  logger.info(`[Game Loop] Starting game loop for room: ${room.code}`);

  // Set status in DB
  room.status = 'in_progress';
  room.currentQuestionIndex = -1;
  room.startedAt = new Date();
  await room.save();

  // Step 1: Broadcast warning countdown
  io.to(roomId).emit('quiz:starting', { startsIn: 3 });

  // Start question 0 after 3s
  const timer = setTimeout(() => {
    broadcastQuestion(io, roomId, 0);
  }, 3000);

  activeLoops.set(roomId, { timer, interval: null, currentQuestionId: null });
}

async function broadcastQuestion(io, roomId, index) {
  try {
    const room = await Room.findById(roomId).populate('quizId');
    if (!room || room.status !== 'in_progress') return;

    const quiz = room.quizId;
    const question = quiz.questions.find(q => q.order === index);
    if (!question) {
      return completeQuiz(io, room);
    }

    room.currentQuestionIndex = index;
    await room.save();

    // Strip answer from question payload
    const questionPayload = {
      questionId: question.questionId,
      order: question.order,
      text: question.text,
      options: question.options.map(opt => ({
        optionId: opt.optionId,
        text: opt.text
      }))
    };

    logger.info(`[Game Loop] Room ${room.code} - Broadcasting Question ${index + 1}/${quiz.questionCount}`);
    
    // Emit quiz:question
    io.to(roomId).emit('quiz:question', {
      questionIndex: index,
      total: quiz.questionCount,
      question: questionPayload,
      timerSeconds: quiz.timerPerQuestion
    });

    // Start tick interval
    let secondsLeft = quiz.timerPerQuestion;
    const interval = setInterval(() => {
      secondsLeft--;
      io.to(roomId).emit('quiz:timer_tick', {
        questionId: question.questionId,
        secondsLeft
      });

      if (secondsLeft <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    // Set timeout for question end
    const timer = setTimeout(() => {
      endQuestion(io, roomId, index);
    }, quiz.timerPerQuestion * 1000);

    // Save timer pointers
    activeLoops.set(roomId, {
      timer,
      interval,
      currentQuestionId: question.questionId
    });

  } catch (err) {
    logger.error(`[Game Loop] Error broadcasting question in room ${roomId}: ${err.message}`);
  }
}

async function endQuestion(io, roomId, index) {
  try {
    // Clear loops
    const active = activeLoops.get(roomId);
    if (active) {
      clearTimeout(active.timer);
      clearInterval(active.interval);
    }

    const room = await Room.findById(roomId).populate('quizId');
    if (!room || room.status !== 'in_progress') return;

    const quiz = room.quizId;
    const question = quiz.questions.find(q => q.order === index);
    if (!question) return;

    logger.info(`[Game Loop] Room ${room.code} - Ending Question ${index + 1}`);

    // Evaluate scores for this question
    const leaderboard = scoringService.evaluateAnswers(
      room,
      question.questionId,
      question.correctOptionId,
      quiz.timerPerQuestion
    );

    // Save updated scores & participant answers to DB
    await room.save();

    // Broadcast answer reveal + updated leaderboard
    io.to(roomId).emit('quiz:question_end', {
      questionId: question.questionId,
      correctOptionId: question.correctOptionId,
      explanation: question.explanation,
      leaderboard
    });

    // Wait 3 seconds review pause, then proceed
    const timer = setTimeout(() => {
      if (index + 1 < quiz.questionCount) {
        broadcastQuestion(io, roomId, index + 1);
      } else {
        completeQuiz(io, room);
      }
    }, 3000);

    activeLoops.set(roomId, { timer, interval: null, currentQuestionId: null });

  } catch (err) {
    logger.error(`[Game Loop] Error ending question in room ${roomId}: ${err.message}`);
  }
}

async function completeQuiz(io, room) {
  const roomId = room._id.toString();
  logger.info(`[Game Loop] Room ${room.code} - Completing quiz.`);

  room.status = 'completed';
  room.completedAt = new Date();
  await room.save();

  // Compute final leaderboard
  const finalLeaderboard = scoringService.computeLeaderboard(room.participants, room.hostId);

  // Broadcast completion event
  io.to(roomId).emit('quiz:completed', {
    finalLeaderboard,
    stats: {
      totalParticipants: room.participants.length,
      averageScore: room.participants.length > 0 
        ? Math.round(room.participants.reduce((sum, p) => sum + p.score, 0) / room.participants.length)
        : 0
    }
  });

  // Cleanup map
  activeLoops.delete(roomId);
}

// Early submission check & fast forward if all players answered
export async function handleAnswerSubmission(io, roomId, userId, { questionId, optionId, timeTaken }) {
  try {
    const room = await Room.findById(roomId).populate('quizId');
    if (!room || room.status !== 'in_progress') return;

    // Check if user is in participants
    const participant = room.participants.find(p => p.userId.toString() === userId.toString());
    if (!participant) return;

    // Check if already answered
    let answer = participant.answers.find(a => a.questionId === questionId);
    if (answer) return; // ignore duplicate

    // Add answer record
    answer = {
      questionId,
      selectedOptionId: optionId,
      timeTaken,
      answeredAt: new Date()
    };
    participant.answers.push(answer);
    await room.save();

    // Check if everyone has answered the current question
    const active = activeLoops.get(roomId);
    if (active && active.currentQuestionId === questionId) {
      // Find count of players who answered this question
      const answeredCount = room.participants.filter(p => 
        p.answers.some(a => a.questionId === questionId)
      ).length;

      // Check against total players (excluding host if host is not part of lobby players, 
      // but in our DB all active players are in the participants list, so if they joined they are in here)
      const totalPlayers = room.participants.length;

      if (answeredCount >= totalPlayers) {
        logger.info(`[Game Loop] Room ${room.code} - All players answered early! Fast-forwarding.`);
        // Fast-forward: call endQuestion immediately
        endQuestion(io, roomId, room.currentQuestionIndex);
      }
    }

  } catch (err) {
    logger.error(`[Game Loop] Error handling answer early trigger: ${err.message}`);
  }
}

export default {
  startGameLoop,
  handleAnswerSubmission
};
