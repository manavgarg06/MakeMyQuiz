import Room from '../models/Room.js';
import roomService from '../services/room.service.js';
import scoringService from '../services/scoring.service.js';
import { success, error } from '../utils/response.js';

export async function create(req, res, next) {
  try {
    const { quizId, mode } = req.body;
    const room = await roomService.createRoom({
      quizId,
      hostId: req.user._id,
      mode
    });

    const populated = await Room.findById(room._id).populate('quizId');

    return success(res, {
      roomId: populated._id,
      code: populated.code,
      status: populated.status,
      mode: populated.mode,
      quiz: {
        topic: populated.quizId.topic,
        difficulty: populated.quizId.difficulty,
        questionCount: populated.quizId.questionCount,
        timerPerQuestion: populated.quizId.timerPerQuestion
      }
    }, 201);
  } catch (err) {
    if (err.message === 'QUIZ_NOT_FOUND') {
      return error(res, 'QUIZ_NOT_FOUND', 'The requested quizId does not exist.', 404);
    }
    next(err);
  }
}

export async function join(req, res, next) {
  try {
    const { code } = req.body;
    
    // Joint the room via service (this updates participants list)
    const room = await roomService.joinRoom({
      code,
      user: req.user,
      socketId: null // Handled later by socket connection
    });

    // Populate for response
    const populated = await Room.findById(room._id).populate('quizId hostId');

    return success(res, {
      roomId: populated._id,
      code: populated.code,
      status: populated.status,
      mode: populated.mode,
      host: {
        _id: populated.hostId._id,
        name: populated.hostId.name
      },
      participants: populated.participants.map(p => ({
        userId: p.userId,
        name: p.name,
        isReady: p.isReady
      })),
      quiz: {
        topic: populated.quizId.topic,
        difficulty: populated.quizId.difficulty,
        questionCount: populated.quizId.questionCount,
        timerPerQuestion: populated.quizId.timerPerQuestion
      }
    });
  } catch (err) {
    if (err.message === 'ROOM_NOT_FOUND') {
      return error(res, 'ROOM_NOT_FOUND', 'Room code does not match any active room.', 404);
    } else if (err.message === 'ROOM_IN_PROGRESS') {
      return error(res, 'ROOM_IN_PROGRESS', 'Cannot join a room that is already in progress.', 409);
    } else if (err.message === 'ROOM_COMPLETED') {
      return error(res, 'ROOM_COMPLETED', 'Cannot join a completed room.', 409);
    } else if (err.message === 'MAX_PARTICIPANTS') {
      return error(res, 'MAX_PARTICIPANTS', 'Room has reached the maximum participant limit.', 409);
    }
    next(err);
  }
}

export async function getRoom(req, res, next) {
  try {
    const { roomId } = req.params;
    const room = await Room.findById(roomId).populate('quizId hostId');
    if (!room) {
      return error(res, 'NOT_FOUND', 'Room not found.', 404);
    }

    return success(res, {
      roomId: room._id,
      code: room.code,
      status: room.status,
      mode: room.mode,
      host: {
        _id: room.hostId._id,
        name: room.hostId.name
      },
      participants: room.participants.map(p => ({
        userId: p.userId,
        name: p.name,
        isReady: p.isReady,
        score: p.score,
        rank: p.rank
      })),
      quiz: {
        topic: room.quizId.topic,
        difficulty: room.quizId.difficulty,
        questionCount: room.quizId.questionCount,
        timerPerQuestion: room.quizId.timerPerQuestion
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(req, res, next) {
  try {
    const { roomId } = req.params;
    const room = await Room.findById(roomId).populate('quizId');
    if (!room) {
      return error(res, 'NOT_FOUND', 'Room not found.', 404);
    }

    if (room.status !== 'completed') {
      return error(res, 'ROOM_IN_PROGRESS', 'Leaderboard is only available after room completion.', 409);
    }

    const leaderboard = scoringService.computeLeaderboard(room.participants, room.hostId);
    return success(res, leaderboard);
  } catch (err) {
    next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const { roomId } = req.params;
    const room = await Room.findById(roomId);
    if (!room) {
      return error(res, 'NOT_FOUND', 'Room not found.', 404);
    }

    // Verify requesting user is host
    if (room.hostId.toString() !== req.user._id.toString()) {
      return error(res, 'NOT_HOST', 'Only the room host can archive a room.', 403);
    }

    room.status = 'completed';
    room.completedAt = new Date();
    await room.save();

    return success(res, { message: 'Room archived successfully.' });
  } catch (err) {
    next(err);
  }
}

export default {
  create,
  join,
  getRoom,
  getLeaderboard,
  remove
};
