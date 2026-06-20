import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.routes.js';
import quizRoutes from './routes/quiz.routes.js';
import roomRoutes from './routes/room.routes.js';
import errorHandler from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Parse json payloads
app.use(express.json());

// Serve static assets from the public directory
app.use(express.static(path.join(__dirname, '../public')));

// Fallback routing to serve Stitch HTML files cleanly
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/setup', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/setup.html'));
});

app.get('/lobby', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/lobby.html'));
});

app.get('/quiz', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/quiz.html'));
});

// API Routes registration
app.use('/api/auth', authRoutes);
app.use('/api/quiz', quizRoutes);
app.use('/api/rooms', roomRoutes);

// Global unhandled error handler
app.use(errorHandler);

export default app;
