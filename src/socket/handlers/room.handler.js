import Room from '../../models/Room.js';
import { startGameLoop } from '../gameLoop.js';
import { logger } from '../../utils/logger.js';

export default function registerRoomHandlers(io, socket) {
  const user = socket.data.user;

  socket.on('room:join', async ({ roomId }) => {
    try {
      logger.info(`[Socket Room] User ${user.name} joining room ID ${roomId}`);
      
      const room = await Room.findById(roomId).populate('quizId');
      if (!room) {
        return socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found.' });
      }

      if (room.status === 'completed') {
        return socket.emit('room:error', { code: 'ROOM_COMPLETED', message: 'This quiz has already ended.' });
      }

      // Check if participant is registered in DB
      let pIdx = room.participants.findIndex(p => p.userId.toString() === user._id.toString());
      if (pIdx === -1) {
        if (room.status === 'in_progress') {
          return socket.emit('room:error', { code: 'ROOM_IN_PROGRESS', message: 'Cannot join a quiz already in progress.' });
        }
        room.participants.push({
          userId: user._id,
          name: user.name,
          socketId: socket.id,
          score: 0,
          isReady: false,
          answers: []
        });
      } else {
        // Existing participant reconnecting — update socket ID
        room.participants[pIdx].socketId = socket.id;
      }
      
      await room.save();

      // Join the socket.io channel
      socket.join(roomId);
      socket.data.roomId = roomId;

      // Emit room:joined to joining user
      socket.emit('room:joined', {
        roomId: room._id,
        participants: room.participants.map(p => ({
          userId: p.userId,
          name: p.name,
          isReady: p.isReady
        })),
        quiz: {
          topic: room.quizId.topic,
          difficulty: room.quizId.difficulty,
          questionCount: room.quizId.questionCount,
          timerPerQuestion: room.quizId.timerPerQuestion
        }
      });

      // If the room is already in_progress, send the current question to the reconnecting player
      if (room.status === 'in_progress') {
        if (room.currentQuestionIndex >= 0) {
          const quiz = room.quizId;
          const question = quiz.questions.find(q => q.order === room.currentQuestionIndex);
          if (question) {
            logger.info(`[Socket Room] Sending current question ${room.currentQuestionIndex + 1}/${quiz.questionCount} to reconnecting user ${user.name}`);
            socket.emit('quiz:question', {
              questionIndex: room.currentQuestionIndex,
              total: quiz.questionCount,
              question: {
                questionId: question.questionId,
                order: question.order,
                text: question.text,
                options: question.options.map(opt => ({
                  optionId: opt.optionId,
                  text: opt.text
                }))
              },
              timerSeconds: quiz.timerPerQuestion
            });
          }
        } else {
          // Room is starting, but first question hasn't been broadcasted yet.
          logger.info(`[Socket Room] Room starting, sending quiz:starting to reconnecting user ${user.name}`);
          socket.emit('quiz:starting', { startsIn: 3 });
        }
      }

      // Broadcast room:player_joined to other players (only in waiting state)
      if (room.status === 'waiting') {
        socket.to(roomId).emit('room:player_joined', {
          userId: user._id,
          name: user.name,
          participantCount: room.participants.length
        });
      }

      // If single player and room status is 'waiting', start the quiz game loop immediately!
      if (room.mode === 'single' && room.status === 'waiting') {
        logger.info(`[Socket Room] Single player room joined. Starting game loop immediately.`);
        await startGameLoop(io, room);
      }

    } catch (err) {
      logger.error(`[Socket Room] Error during room:join: ${err.message}`);
      socket.emit('room:error', { code: 'SERVER_ERROR', message: 'Could not join room.' });
    }
  });

  socket.on('room:ready', async ({ roomId }) => {
    try {
      const room = await Room.findById(roomId);
      if (!room) return;

      const pIdx = room.participants.findIndex(p => p.userId.toString() === user._id.toString());
      if (pIdx !== -1) {
        room.participants[pIdx].isReady = !room.participants[pIdx].isReady;
        await room.save();

        const readyCount = room.participants.filter(p => p.isReady).length;
        const totalCount = room.participants.length;

        io.to(roomId).emit('room:player_ready', {
          userId: user._id,
          name: user.name,
          readyCount,
          totalCount,
          isReady: room.participants[pIdx].isReady
        });
      }
    } catch (err) {
      logger.error(`[Socket Room] Error in room:ready: ${err.message}`);
    }
  });

  socket.on('room:leave', async ({ roomId }) => {
    try {
      const room = await Room.findById(roomId);
      if (!room) return;

      if (room.status === 'waiting') {
        room.participants = room.participants.filter(p => p.userId.toString() !== user._id.toString());
        await room.save();

        socket.leave(roomId);
        socket.data.roomId = null;

        io.to(roomId).emit('room:player_left', {
          userId: user._id,
          name: user.name
        });
      }
    } catch (err) {
      logger.error(`[Socket Room] Error in room:leave: ${err.message}`);
    }
  });

  // Handle client socket disconnect while in lobby
  socket.on('disconnect', async () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    try {
      const room = await Room.findById(roomId);
      if (!room) return;

      // If game has not started, remove the player on disconnect (only in multiplayer).
      // In single-player, keep the participant so they can reconnect during the startup countdown.
      if (room.status === 'waiting' && room.mode !== 'single') {
        room.participants = room.participants.filter(p => p.userId.toString() !== user._id.toString());
        await room.save();

        io.to(roomId).emit('room:player_left', {
          userId: user._id,
          name: user.name
        });
      }
    } catch (err) {
      logger.error(`[Socket Room] Error handling disconnect cleanup: ${err.message}`);
    }
  });
}
