import Room from '../models/Room.js';
import Quiz from '../models/Quiz.js';
import { generateRoomCode } from '../utils/roomCode.js';

export async function createRoom({ quizId, hostId, mode }) {
  // Verify quiz exists
  const quiz = await Quiz.findById(quizId);
  if (!quiz) {
    throw new Error('QUIZ_NOT_FOUND');
  }

  // Generate unique room code
  let code = '';
  let unique = false;
  let attempts = 10;
  while (!unique && attempts > 0) {
    code = generateRoomCode(Number(process.env.ROOM_CODE_LENGTH) || 6);
    const existing = await Room.findOne({ code });
    if (!existing) {
      unique = true;
    }
    attempts--;
  }

  if (!unique) {
    throw new Error('SERVER_ERROR_CODE_GENERATION');
  }

  // Create room
  const room = new Room({
    code,
    hostId,
    quizId,
    mode: mode || 'multi',
    status: 'waiting',
    currentQuestionIndex: -1,
    participants: []
  });

  await room.save();
  return room;
}

export async function joinRoom({ code, user, socketId }) {
  const room = await Room.findOne({ code }).populate('quizId');
  if (!room) {
    throw new Error('ROOM_NOT_FOUND');
  }

  if (room.status === 'in_progress') {
    throw new Error('ROOM_IN_PROGRESS');
  }

  if (room.status === 'completed') {
    throw new Error('ROOM_COMPLETED');
  }

  // Check if room is full
  const maxParticipants = Number(process.env.MAX_PARTICIPANTS) || 50;
  if (room.participants.length >= maxParticipants) {
    throw new Error('MAX_PARTICIPANTS');
  }

  // Check if already in room
  let participant = room.participants.find(p => p.userId.toString() === user._id.toString());
  if (!participant) {
    participant = {
      userId: user._id,
      name: user.name,
      socketId,
      score: 0,
      isReady: false,
      answers: []
    };
    room.participants.push(participant);
  } else {
    // Update socketId if reconnecting
    participant.socketId = socketId;
  }

  await room.save();
  return room;
}

export async function leaveRoom({ roomId, userId }) {
  const room = await Room.findById(roomId);
  if (!room) return null;

  // Only remove player if game is not started yet.
  // If in progress or completed, keep their record for score tracking.
  if (room.status === 'waiting') {
    room.participants = room.participants.filter(p => p.userId.toString() !== userId.toString());
    await room.save();
  }

  return room;
}

export default {
  createRoom,
  joinRoom,
  leaveRoom
};
