import http from 'http';
import app from './app.js';
import { validateEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import { initSocket } from './socket/index.js';
import { logger } from './utils/logger.js';

// 1. Validate environment configuration
validateEnv();

const PORT = process.env.PORT || 4000;

async function startServer() {
  try {
    // 2. Connect to Database (falls back to memory-db if local mongo isn't active)
    await connectDB();

    // 3. Create HTTP server instance
    const server = http.createServer(app);

    // 4. Attach Socket.io server engine
    initSocket(server);

    // 5. Start listening
    server.listen(PORT, () => {
      logger.info(`===============================================`);
      logger.info(`   MakeMyQuiz Server running at http://localhost:${PORT}`);
      logger.info(`   Mode: ${process.env.NODE_ENV}`);
      logger.info(`===============================================`);
    });

  } catch (err) {
    logger.error(`Critical failure starting server: ${err.message}`);
    process.exit(1);
  }
}

startServer();
