# 🧠 MakeMyQuiz

> **AI-Powered Quiz Builder** — Generate quizzes on any topic in seconds and play solo or compete with friends in real-time multiplayer.

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.x-010101?style=flat-square&logo=socket.io)](https://socket.io)
[![MongoDB](https://img.shields.io/badge/MongoDB-8.x-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![Groq AI](https://img.shields.io/badge/Groq_AI-Powered-F55036?style=flat-square)](https://groq.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

---

## ✨ Features

- 🤖 **AI Question Generation** — Powered by Groq (LLaMA 3) to generate high-quality MCQs on any topic
- 🎮 **Solo Mode** — Jump straight into a quiz, no waiting required
- 👥 **Multiplayer Lobby** — Create a room, share a 6-character code, and compete live with friends
- ⚡ **Real-time Gameplay** — Socket.IO-powered live timer, leaderboard updates, and answer reveals
- 🏆 **Scoring & Leaderboard** — Points based on correctness and speed; podium at the end
- 📖 **Explanations** — Each question includes an AI-generated explanation shown after answering
- 🎯 **Configurable Quizzes** — Choose topic, difficulty (Easy / Medium / Hard), question count (5/10/15), and timer
- 🗄️ **Zero-config DB** — Falls back to an in-memory MongoDB automatically in development if no local MongoDB is running

---

## 🖥️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Runtime** | Node.js (ESM) |
| **Web Framework** | Express.js |
| **Real-time** | Socket.IO |
| **Database** | MongoDB + Mongoose |
| **AI Provider** | Groq SDK (LLaMA 3.3 70B) |
| **Auth** | JWT (guest tokens, no sign-up required) |
| **Validation** | Zod |
| **Frontend** | Vanilla HTML/CSS/JS + Tailwind CSS |
| **Dev DB** | mongodb-memory-server (auto fallback) |

---

## 📁 Project Structure

```
MakeMyQuiz/
├── public/                  # Frontend pages
│   ├── index.html           # Home / registration
│   ├── setup.html           # Quiz configuration
│   ├── lobby.html           # Multiplayer waiting room
│   └── quiz.html            # Active quiz / results
│
└── src/
    ├── server.js            # Entry point
    ├── app.js               # Express app setup
    ├── config/
    │   ├── db.js            # MongoDB connection (with in-memory fallback)
    │   └── env.js           # Environment validation
    ├── controllers/         # Route handlers
    ├── middleware/          # Auth, validation, error handling
    ├── models/              # Mongoose schemas (User, Quiz, Room)
    ├── routes/              # API route definitions
    ├── services/            # Business logic (AI, room, scoring)
    ├── socket/
    │   ├── index.js         # Socket.IO setup & auth middleware
    │   ├── gameLoop.js      # Timer, question broadcast, fast-forward logic
    │   └── handlers/        # room.handler.js, quiz.handler.js
    └── utils/               # Logger, response helpers, room code generator
```

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- A [Groq API key](https://console.groq.com) (free tier available)
- MongoDB (optional — the app runs with an in-memory database automatically in development)

### 1. Clone the repository

```bash
git clone https://github.com/manavgarg06/MakeMyQuiz.git
cd MakeMyQuiz
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env` and fill in your values:

```env
PORT=4000
NODE_ENV=development

# Optional: provide a real MongoDB URI, or leave default to use in-memory DB
MONGODB_URI=mongodb://127.0.0.1:27017/makemyquiz

# JWT secret — use any long random string
JWT_SECRET=your_very_long_secret_key_minimum_32_characters

# Get your free key at https://console.groq.com
GROQ_API_KEY=your_groq_api_key_here
```

### 4. Start the server

```bash
# Production
npm start

# Development (auto-restart on file changes)
npm run dev
```

### 5. Open the app

Visit **[http://localhost:4000](http://localhost:4000)** in your browser.

---

## 🎮 How to Play

### Solo Mode
1. Enter your name on the home page
2. Go to **Setup Quiz** → select **Solo Walk**
3. Enter a topic (e.g. *"Game of Thrones"*, *"Quantum Physics"*, *"90s Hip Hop"*)
4. Choose difficulty, question count, and timer
5. Click **Generate Quiz** — the AI builds your quiz in seconds
6. The quiz starts automatically — answer before the timer runs out!

### Multiplayer Mode
1. **Host**: Select **Lobby Match** on setup, generate the quiz, and share the **6-character room code** with friends
2. **Players**: Enter the code on the home page to join the lobby
3. Once everyone clicks **Ready**, the host clicks **Start** to begin
4. Questions are shown to all players simultaneously with a live countdown
5. After each question the correct answer + explanation is revealed
6. A final leaderboard with podium is shown at the end

---

## 🌐 API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/register` | Register as a named guest (returns JWT) |
| `GET` | `/api/auth/me` | Get current user info |

### Quiz
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/quiz/generate` | Generate a quiz via Groq AI |

### Rooms
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/rooms/create` | Create a new room |
| `POST` | `/api/rooms/join` | Join a room by code |
| `GET` | `/api/rooms/:roomId` | Get room info |
| `GET` | `/api/rooms/:roomId/leaderboard` | Get final leaderboard |

### Socket Events

**Client → Server**
| Event | Payload | Description |
|-------|---------|-------------|
| `room:join` | `{ roomId }` | Join a socket.io room |
| `room:ready` | `{ roomId }` | Toggle ready state in lobby |
| `quiz:start` | `{ roomId }` | Host starts the game |
| `quiz:answer` | `{ roomId, questionId, optionId, timeTaken }` | Submit an answer |

**Server → Client**
| Event | Payload | Description |
|-------|---------|-------------|
| `room:joined` | Room info | Confirmed join |
| `room:player_joined` | Player info | Another player joined |
| `quiz:starting` | `{ startsIn }` | Countdown before first question |
| `quiz:question` | Question data | New question broadcast |
| `quiz:timer_tick` | `{ secondsLeft }` | Timer tick every second |
| `quiz:question_end` | Answer + leaderboard | Question ended |
| `quiz:completed` | Final leaderboard | Quiz finished |

---

## ⚙️ Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4000` | Server port |
| `NODE_ENV` | `development` | Environment |
| `MONGODB_URI` | `mongodb://...` | MongoDB connection string |
| `JWT_SECRET` | — | Secret for signing JWTs (required) |
| `JWT_EXPIRES_IN` | `7d` | Token expiry |
| `GROQ_API_KEY` | — | Groq API key (required) |
| `ROOM_CODE_LENGTH` | `6` | Length of multiplayer room codes |
| `MAX_PARTICIPANTS` | `50` | Max players per room |

---

## 🤝 Contributing

Contributions are welcome!

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m 'Add some feature'`
4. Push to the branch: `git push origin feature/your-feature`
5. Open a Pull Request

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  Built with ❤️ by <a href="https://github.com/manavgarg06">manavgarg06</a>
</div>
