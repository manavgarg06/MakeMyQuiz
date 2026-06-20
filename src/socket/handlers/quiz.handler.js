import Room from '../../models/Room.js';
import { startGameLoop, handleAnswerSubmission } from '../gameLoop.js';
import { logger } from '../../utils/logger.js';

export default function registerQuizHandlers(io, socket) {
  const user = socket.data.user;

  socket.on('room:start', async ({ roomId }) => {
    try {
      logger.info(`[Socket Quiz] Start requested for room: ${roomId} by host: ${user.name}`);
      
      const room = await Room.findById(roomId);
      if (!room) {
        return socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found.' });
      }

      // Verify user is host
      if (room.hostId.toString() !== user._id.toString()) {
        return socket.emit('room:error', { code: 'NOT_HOST', message: 'Only the host can start the quiz.' });
      }

      if (room.status !== 'waiting') {
        return socket.emit('room:error', { code: 'ROOM_IN_PROGRESS', message: 'Quiz has already started.' });
      }

      // Trigger game loop
      await startGameLoop(io, room);

    } catch (err) {
      logger.error(`[Socket Quiz] Error in room:start: ${err.message}`);
      socket.emit('room:error', { code: 'SERVER_ERROR', message: 'Could not start quiz.' });
    }
  });

  socket.on('quiz:answer', async ({ roomId, questionId, optionId, timeTaken }) => {
    try {
      // Validate option
      if (!['A', 'B', 'C', 'D'].includes(optionId)) {
        return socket.emit('room:error', { code: 'INVALID_OPTION', message: 'Option must be A, B, C, or D.' });
      }

      // Process answer submission via game loop manager
      await handleAnswerSubmission(io, roomId, user._id, {
        questionId,
        optionId,
        timeTaken
      });

      // Confirm receipt to answering player
      socket.emit('quiz:answer_received', { questionId });

    } catch (err) {
      logger.error(`[Socket Quiz] Error in quiz:answer: ${err.message}`);
    }
  });
}
