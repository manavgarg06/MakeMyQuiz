import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger.js';
import registerRoomHandlers from './handlers/room.handler.js';
import registerQuizHandlers from './handlers/quiz.handler.js';

export let io = null;

export function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGIN || '*',
      methods: ['GET', 'POST']
    }
  });

  // JWT Auth Middleware for Socket.io
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
    if (!token) {
      return next(new Error('AUTH_REQUIRED'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.data.user = decoded; // { _id, name, isGuest }
      next();
    } catch (err) {
      logger.warn(`[Socket Auth] Connection rejected: ${err.message}`);
      next(new Error('AUTH_INVALID'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    logger.info(`[Socket] Client connected: ${socket.id} (User: ${user.name}, ID: ${user._id})`);

    // Register event handlers
    registerRoomHandlers(io, socket);
    registerQuizHandlers(io, socket);

    socket.on('disconnect', async () => {
      logger.info(`[Socket] Client disconnected: ${socket.id} (User: ${user.name})`);
    });
  });

  return io;
}

export default {
  initSocket,
  get io() { return io; }
};
