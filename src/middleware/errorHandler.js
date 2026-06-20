import { logger } from '../utils/logger.js';

export function errorHandler(err, req, res, next) {
  logger.error(`[Unhandled Error] ${err.message}\n${err.stack}`);

  const status = err.statusCode || 500;
  const code = err.code || 'INTERNAL_SERVER_ERROR';
  
  res.status(status).json({
    success: false,
    error: {
      code,
      message: err.message || 'An unexpected error occurred.'
    }
  });
}

export default errorHandler;
