# AI Quiz Builder — Architecture Reference

> **Version:** 1.0.0 | **Stack:** Node.js · Express · MongoDB · Socket.io · Claude AI | **Frontend:** Google Stitch (API-first, not included)

This document is the **single source of truth** for the AI Quiz Builder project. All backend implementation must strictly follow the models, API contracts, Socket.io events, file structure, and data flows defined here.

---

## Table of Contents

1. [Project Overview & Feature Set](#1-project-overview--feature-set)
2. [Tech Stack — Rationale & Versions](#2-tech-stack--rationale--versions)
3. [High-Level System Architecture](#3-high-level-system-architecture)
4. [Backend File & Folder Structure](#4-backend-file--folder-structure)
5. [Data Models (MongoDB Schemas)](#5-data-models-mongodb-schemas)
6. [REST API — Full Endpoint Reference](#6-rest-api--full-endpoint-reference)
7. [Socket.io — Real-Time Event Contract](#7-socketio--real-time-event-contract)
8. [AI Integration — Claude Quiz Generator](#8-ai-integration--claude-quiz-generator)
9. [Scoring Algorithm](#9-scoring-algorithm)
10. [Room & Game Flow (State Machine)](#10-room--game-flow-state-machine)
11. [Environment Variables](#11-environment-variables)
12. [Frontend Integration Guide (Google Stitch)](#12-frontend-integration-guide-google-stitch)
13. [Error Codes & Handling](#13-error-codes--handling)
14. [Development Checklist](#14-development-checklist)

---

## 1. Project Overview & Feature Set

AI Quiz Builder is a multiplayer quiz platform where quiz content is entirely AI-generated in real time using Claude. A host configures a quiz session, receives a 6-character room code, and up to N players join. Questions are pushed via WebSocket so every participant answers simultaneously. A live leaderboard updates after each question, and a final ranked results screen is shown at the end.

### Features

| Feature | Description |
|---|---|
| **AI Quiz Generation** | Claude `claude-sonnet-4-6` generates MCQs with 4 options + explanation based on topic, difficulty, and count. No pre-stored question banks. |
| **Difficulty Levels** | `easy` \| `medium` \| `hard` — passed directly to the AI prompt. Affects question depth and distractor quality. |
| **Variable Timer** | Host sets seconds-per-question (`10s, 20s, 30s, 45s, 60s`). Timer is enforced server-side; Socket emits a countdown tick every second. |
| **Question Count** | `5`, `10`, or `15` questions per session. Passed to AI. Enforced before quiz starts. |
| **Room System** | Host creates a room and receives a unique 6-char alphanumeric code. Players join using the code. No login required for players (guest session). |
| **Live Leaderboard** | After each question timer expires, the server broadcasts updated scores and ranks to all participants. |
| **Final Rankings** | When all questions are done, the server broadcasts the final leaderboard with score, rank, and correct-answer count. |
| **API-First Design** | All features exposed via clean REST + Socket.io APIs. Frontend is fully decoupled — Google Stitch connects via HTTP + WS. |

---

## 2. Tech Stack — Rationale & Versions

| Category | Package | Version | Rationale |
|---|---|---|---|
| Runtime | **Node.js** | v20 LTS | Single language across the stack; massive ecosystem; excellent Socket.io support. |
| Framework | **Express.js** | v4.x | Minimal, flexible, widely documented. Easy to add middlewares and modular routes. |
| Database | **MongoDB** | v7 / Atlas | Flexible schema ideal for nested quiz/question/answer documents. Atlas free tier available. |
| ODM | **Mongoose** | v8.x | Schema validation, virtuals, and pre/post hooks that enforce data integrity. |
| Real-time | **Socket.io** | v4.x | Bi-directional events, room namespacing, auto-reconnect. Works over WS and long-poll. |
| AI | **Anthropic SDK** | v0.x | `claude-sonnet-4-6` model. Structured JSON output for quiz questions via system prompt. |
| Auth | **jsonwebtoken** | v9.x | Stateless JWT tokens. Guest users get a short-lived token; hosts get a longer-lived one. |
| Validation | **Zod** | v3.x | Schema-based request validation. Keeps controllers clean. |
| Env | **dotenv** | v16.x | Standard `.env` loading. All secrets and config values live here. |
| Dev Tools | **nodemon** | — | Auto-restart on file changes during development. |

### Why NOT these alternatives

- **GraphQL** — Overkill. REST is simpler to debug and integrate with Google Stitch.
- **Redis (for rooms)** — Adds infrastructure complexity. MongoDB in-memory room state is sufficient for this scale.
- **PostgreSQL** — Relational schema is awkward for nested question arrays. MongoDB's document model maps 1:1.
- **Prisma** — Too much magic. Mongoose gives raw control needed for dynamic quiz structures.

---

## 3. High-Level System Architecture

The system is split into three logical layers. All communication is JSON over HTTPS (REST) or WSS (WebSocket). The frontend — built in Google Stitch — only needs to know the `BASE_URL` and socket server address.

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend (Stitch) | Google Stitch | UI rendering, user input, HTTP calls, Socket.io client. Not built here. |
| API Server | Node.js + Express | Business logic, auth, quiz generation trigger, REST endpoints. |
| Real-time Engine | Socket.io (same server) | Room management, question broadcasting, timer, live leaderboard. |
| AI Service | Anthropic Claude API | Generates quiz questions as structured JSON given topic + params. |
| Database | MongoDB (Atlas) | Persists users, quizzes, rooms, answers, final rankings. |

### Request Flow

```
[Google Stitch Frontend]
        |
        |  HTTPS REST (quiz config, room create/join)
        v
[Express.js API Server]  ─────────→  [Anthropic Claude API]
        |                                  (quiz generation)
        |  Mongoose ODM
        v
  [MongoDB Atlas]
        ^
        |
[Socket.io Server]  ←──────────────→  [All Room Participants]
  (same Node process)                  (real-time events via WS)
```

> **NOTE:** The Express HTTP server and Socket.io server run on the **SAME Node.js process** and share the same port (default `4000`). Socket.io is attached to the Express `http.Server` instance.

---

## 4. Backend File & Folder Structure

Every file listed below must be created. Do not add files outside this structure without updating this document.

```
quiz-builder-backend/
│
├── src/
│   │
│   ├── config/
│   │   ├── db.js              # Mongoose connect() call, uses MONGODB_URI from .env
│   │   └── env.js             # Validates required env vars on startup (throws if missing)
│   │
│   ├── models/
│   │   ├── User.js            # User schema (host + guest)
│   │   ├── Quiz.js            # Quiz + embedded Question sub-schema
│   │   └── Room.js            # Room + embedded Participant + Answer sub-schemas
│   │
│   ├── routes/
│   │   ├── auth.routes.js     # /api/auth/*
│   │   ├── quiz.routes.js     # /api/quiz/*
│   │   └── room.routes.js     # /api/rooms/*
│   │
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── quiz.controller.js
│   │   └── room.controller.js
│   │
│   ├── services/
│   │   ├── ai.service.js      # Anthropic SDK wrapper — generateQuiz()
│   │   ├── room.service.js    # Room CRUD, code generation, participant logic
│   │   └── scoring.service.js # calculateScore(), updateLeaderboard()
│   │
│   ├── socket/
│   │   ├── index.js           # io setup, auth middleware, namespace registration
│   │   ├── gameLoop.js        # Per-room game loop: question broadcast + timer
│   │   └── handlers/
│   │       ├── room.handler.js   # room:join, room:ready, room:leave events
│   │       └── quiz.handler.js   # quiz:answer, quiz timer management
│   │
│   ├── middleware/
│   │   ├── auth.js            # JWT verify middleware for REST routes
│   │   ├── validate.js        # Zod schema validation middleware factory
│   │   └── errorHandler.js    # Global Express error handler
│   │
│   ├── utils/
│   │   ├── roomCode.js        # generateRoomCode() — 6-char unique code
│   │   ├── response.js        # success() and error() response helpers
│   │   └── logger.js          # Simple console logger with timestamps
│   │
│   ├── app.js                 # Express app setup (middleware, routes, error handler)
│   └── server.js              # http.Server creation, Socket.io attach, DB connect, listen
│
├── .env                       # Never commit. See Section 11 for all keys.
├── .env.example               # Committed. Template with placeholder values.
├── .gitignore
├── package.json
└── README.md
```

### Key Architecture Rules

- `server.js` is the **only entry point**. Run with: `node src/server.js`
- `app.js` creates the Express app but does **NOT** call `listen()`. `server.js` does that.
- Socket.io is initialized in `socket/index.js` and receives the `http.Server` from `server.js`.
- All DB operations go through Mongoose models only. No raw MongoDB driver calls.
- Services contain all business logic. Controllers only parse `req`/`res` and call services.
- `gameLoop.js` manages per-room question timing via `setTimeout`/`setInterval` — no external queue needed.

---

## 5. Data Models (MongoDB Schemas)

### 5.1 User Model — `src/models/User.js`

| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | ObjectId | Auto-generated by MongoDB. Primary key. |
| `name` | String | Required. Display name shown in leaderboard. |
| `email` | String | Optional. Only for registered (non-guest) users. Unique sparse index. |
| `passwordHash` | String | Optional. bcrypt hash. Null for guest users. |
| `isGuest` | Boolean | Default: `false`. True for players who join without registering. |
| `guestToken` | String | Optional. Unique token for guest re-identification within session. |
| `createdAt` | Date | Auto-managed by Mongoose `timestamps: true`. |
| `updatedAt` | Date | Auto-managed by Mongoose `timestamps: true`. |

---

### 5.2 Quiz Model — `src/models/Quiz.js`

| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | ObjectId | Auto-generated. |
| `topic` | String | Required. The user-provided topic string, passed to Claude. |
| `difficulty` | String | Required. Enum: `'easy'` \| `'medium'` \| `'hard'`. |
| `questionCount` | Number | Required. Enum: `5` \| `10` \| `15`. Enforced at schema level. |
| `timerPerQuestion` | Number | Required. Seconds. Enum: `10` \| `20` \| `30` \| `45` \| `60`. |
| `questions` | Array | Embedded sub-documents. See Question sub-schema below. |
| `createdBy` | ObjectId | Ref: User. The host who triggered generation. |
| `createdAt` | Date | Auto via timestamps. |

#### Question Sub-Schema (embedded in `Quiz.questions[]`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `questionId` | String | UUID v4. Generated server-side before storing. Used in socket events. |
| `text` | String | Required. The question text from Claude. |
| `options` | Array | 4 objects: `{ optionId: String (A/B/C/D), text: String }`. |
| `correctOptionId` | String | Required. One of `A, B, C, D`. **NEVER sent to frontend during quiz.** |
| `explanation` | String | Claude's explanation. Sent after question ends for review. |
| `order` | Number | 0-indexed position. Determines broadcast order. |

> ⚠️ **SECURITY RULE:** The `correctOptionId` and `explanation` fields MUST be stripped from any API response or Socket payload sent during an active quiz. Only expose them after the question timer has expired.

---

### 5.3 Room Model — `src/models/Room.js`

| Field | Type | Constraints / Notes |
|---|---|---|
| `_id` | ObjectId | Auto-generated. |
| `code` | String | Required. 6-char uppercase alphanumeric. Unique index. Generated by `roomCode.js`. |
| `hostId` | ObjectId | Ref: User. Required. The user who created the room. |
| `quizId` | ObjectId | Ref: Quiz. Set when host creates room. |
| `status` | String | Enum: `'waiting'` \| `'in_progress'` \| `'completed'`. Default: `'waiting'`. |
| `currentQuestionIndex` | Number | Default: `-1`. Increments as game progresses. `-1` = not started. |
| `participants` | Array | Embedded Participant sub-documents. See below. |
| `startedAt` | Date | Set when host triggers `quiz:start`. |
| `completedAt` | Date | Set when last question ends. |
| `createdAt` | Date | Auto via timestamps. |

#### Participant Sub-Schema (embedded in `Room.participants[]`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `userId` | ObjectId | Ref: User. |
| `name` | String | Snapshot of user name at join time. |
| `socketId` | String | Current `socket.id`. Updated on reconnect. |
| `score` | Number | Default: `0`. Cumulative score across all questions. |
| `rank` | Number | Computed after each question. `1` = highest. |
| `isReady` | Boolean | Default: `false`. Host can start only when all true OR manually. |
| `answers` | Array | Answer sub-docs. See below. |
| `joinedAt` | Date | Timestamp of join event. |

#### Answer Sub-Schema (embedded in `Participant.answers[]`)

| Field | Type | Constraints / Notes |
|---|---|---|
| `questionId` | String | Matches Quiz question's `questionId`. |
| `selectedOptionId` | String | `A`, `B`, `C`, or `D`. `null` if timed out. |
| `isCorrect` | Boolean | Server-evaluated after comparing to `correctOptionId`. |
| `timeTaken` | Number | Milliseconds from question broadcast to answer receipt. |
| `pointsEarned` | Number | Score awarded for this question. See Section 9. |
| `answeredAt` | Date | Server timestamp of answer receipt. |

---

## 6. REST API — Full Endpoint Reference

All endpoints are prefixed with `/api`. All request and response bodies are JSON. Auth-protected endpoints require `Authorization: Bearer <token>` header.

### 6.1 Auth Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register a new host account | None |
| `POST` | `/api/auth/login` | Login, returns JWT | None |
| `POST` | `/api/auth/guest` | Create guest session, returns JWT | None |
| `GET` | `/api/auth/me` | Get current user profile | JWT |

**POST `/api/auth/register` — Request Body**
```json
{
  "name": "string (required)",
  "email": "string (required)",
  "password": "string (required, min 8 chars)"
}
```

**POST `/api/auth/login` — Request Body**
```json
{ "email": "string", "password": "string" }
```

**POST `/api/auth/guest` — Request Body**
```json
{ "name": "string (required, display name)" }
```

**Auth Success Response (all 3 endpoints)**
```json
{
  "success": true,
  "data": {
    "token": "jwt_string",
    "user": { "_id": "", "name": "", "email": "", "isGuest": false }
  }
}
```

---

### 6.2 Quiz Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/api/quiz/generate` | AI-generate a quiz. Returns quiz with questions (no correct answers). | JWT |
| `GET` | `/api/quiz/:quizId` | Get quiz metadata (no correct answers, no explanation). | JWT |
| `GET` | `/api/quiz/:quizId/full` | Get quiz with correct answers (host only, after completion). | JWT |

**POST `/api/quiz/generate` — Request Body**
```json
{
  "topic": "string (required) — e.g. 'World War II'",
  "difficulty": "easy | medium | hard (required)",
  "questionCount": "5 | 10 | 15 (required)",
  "timerPerQuestion": "10 | 20 | 30 | 45 | 60 (required, seconds)"
}
```

**POST `/api/quiz/generate` — Response (200)**
```json
{
  "success": true,
  "data": {
    "quizId": "mongo_object_id",
    "topic": "World War II",
    "difficulty": "medium",
    "questionCount": 10,
    "timerPerQuestion": 30,
    "questions": [
      {
        "questionId": "uuid-v4",
        "order": 0,
        "text": "Which year did WWII end?",
        "options": [
          { "optionId": "A", "text": "1943" },
          { "optionId": "B", "text": "1944" },
          { "optionId": "C", "text": "1945" },
          { "optionId": "D", "text": "1946" }
        ]
      }
    ]
  }
}
```
> `correctOptionId` is **NOT** included in this response.

---

### 6.3 Room Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `POST` | `/api/rooms/create` | Create room. Host only. Returns room code. | JWT |
| `POST` | `/api/rooms/join` | Validate room code. Returns room info. | JWT |
| `GET` | `/api/rooms/:roomId` | Get room details and participant list. | JWT |
| `GET` | `/api/rooms/:roomId/leaderboard` | Get final leaderboard after completion. | JWT |
| `DELETE` | `/api/rooms/:roomId` | Archive/close a room. Host only. | JWT |

**POST `/api/rooms/create` — Request Body**
```json
{ "quizId": "mongo_object_id (required)" }
```

**POST `/api/rooms/create` — Response (201)**
```json
{
  "success": true,
  "data": {
    "roomId": "mongo_object_id",
    "code": "XK9P2M",
    "status": "waiting",
    "quiz": { "topic": "", "difficulty": "", "questionCount": 10, "timerPerQuestion": 30 }
  }
}
```

**POST `/api/rooms/join` — Request Body**
```json
{ "code": "XK9P2M (required, 6-char)" }
```

**POST `/api/rooms/join` — Response (200)**
```json
{
  "success": true,
  "data": {
    "roomId": "mongo_object_id",
    "code": "XK9P2M",
    "status": "waiting",
    "host": { "_id": "", "name": "" },
    "participants": [{ "userId": "", "name": "", "isReady": false }],
    "quiz": { "topic": "", "difficulty": "", "questionCount": 10, "timerPerQuestion": 30 }
  }
}
```

---

## 7. Socket.io — Real-Time Event Contract

The Socket.io server runs on the same port as Express. Clients connect to `ws://BASE_URL` with `auth: { token: 'JWT' }` in the handshake. All socket payloads are plain JavaScript objects.

```
Connection URL: ws://BASE_URL  (default namespace /)
```

### 7.1 Client → Server Events

| Event | Payload | Description |
|---|---|---|
| `room:join` | `{ roomId: "string" }` | Player joins the Socket.io room after successful REST `/rooms/join`. Required before any quiz events. |
| `room:ready` | `{ roomId: "string" }` | Player signals they are ready to start. Host sees ready count update. |
| `room:start` | `{ roomId: "string" }` | **HOST ONLY.** Triggers quiz start. Server validates sender is host. |
| `quiz:answer` | `{ roomId, questionId, optionId, timeTaken }` | Player submits answer. `timeTaken` = ms since question was received. Ignored if submitted after timer expired. |
| `room:leave` | `{ roomId: "string" }` | Player voluntarily leaves. Removes from participant list if game not started. |

### 7.2 Server → Client Events

| Event | Payload | Description |
|---|---|---|
| `room:joined` | `{ roomId, participants[], quiz{} }` | Emitted to the joining player only. Full room state. |
| `room:player_joined` | `{ userId, name, participantCount }` | Broadcast to ALL in room when someone joins. |
| `room:player_left` | `{ userId, name }` | Broadcast when a player disconnects or sends `room:leave`. |
| `room:player_ready` | `{ userId, name, readyCount, totalCount }` | Broadcast when a player marks ready. |
| `quiz:starting` | `{ startsIn: 3 }` | Countdown before first question. 3-second warning. |
| `quiz:question` | `{ questionIndex, total, question{}, timerSeconds }` | Sent to ALL. Contains question **without** `correctOptionId`. Starts client timer. |
| `quiz:timer_tick` | `{ questionId, secondsLeft }` | Sent every second. Client uses this for accurate countdown. |
| `quiz:answer_received` | `{ questionId }` | Sent ONLY to answering player. Confirms server received the answer. |
| `quiz:question_end` | `{ questionId, correctOptionId, explanation, leaderboard[] }` | Broadcast after timer expires. Reveals answer + updated scores. |
| `quiz:completed` | `{ finalLeaderboard[], stats{} }` | Broadcast when all questions done. Final rankings. |
| `room:error` | `{ code, message }` | Error event for invalid actions (e.g. wrong room, game already started). |

### 7.3 Leaderboard Payload Structure

```js
// leaderboard[] item — inside quiz:question_end and quiz:completed
{
  rank:         1,            // 1 = highest score
  userId:       "mongo_id",
  name:         "PlayerName",
  score:        450,          // cumulative score
  correctCount: 3,            // questions answered correctly so far
  lastPoints:   150,          // points earned on the question just ended
  isHost:       false
}
```

### 7.4 Socket.io Auth Middleware

Every socket connection MUST pass a valid JWT in the handshake. The middleware in `socket/index.js` verifies the token and attaches the decoded user to `socket.data.user`.

```js
// socket/index.js — auth middleware pattern
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("AUTH_REQUIRED"));
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.data.user = decoded;   // { _id, name, isGuest }
    next();
  } catch (err) {
    next(new Error("AUTH_INVALID"));
  }
});
```

---

## 8. AI Integration — Claude Quiz Generator

Quiz generation is handled entirely in `src/services/ai.service.js`. The service calls the Anthropic Messages API with a structured system prompt that forces Claude to return valid JSON only.

### 8.1 Model & SDK Usage

| Setting | Value |
|---|---|
| Model ID | `claude-sonnet-4-6` |
| SDK | `@anthropic-ai/sdk` — `import Anthropic from '@anthropic-ai/sdk'` |
| max_tokens | `4096` — sufficient for 15 detailed questions |
| API Key | `ANTHROPIC_API_KEY` from `.env`. Never hard-coded. |

### 8.2 System Prompt (exact template)

```
You are a quiz question generator. You MUST respond with ONLY valid JSON.
No markdown, no explanation, no preamble. Just the JSON object.

Generate exactly {questionCount} multiple-choice questions about: "{topic}"
Difficulty level: {difficulty}

Rules:
- Each question must have exactly 4 options labeled A, B, C, D
- Exactly one option must be correct
- For "easy": factual, straightforward questions
- For "medium": require some reasoning or deeper knowledge
- For "hard": nuanced, tricky, require expert-level knowledge
- Distractors (wrong options) must be plausible, not obviously wrong
- Explanation must be 1-2 sentences, educational

Respond with this exact JSON structure:
{
  "questions": [
    {
      "order": 0,
      "text": "Question text here?",
      "options": [
        { "optionId": "A", "text": "Option A text" },
        { "optionId": "B", "text": "Option B text" },
        { "optionId": "C", "text": "Option C text" },
        { "optionId": "D", "text": "Option D text" }
      ],
      "correctOptionId": "B",
      "explanation": "B is correct because..."
    }
  ]
}
```

### 8.3 `generateQuiz()` Function Contract

```js
// src/services/ai.service.js

// Input:
async function generateQuiz({ topic, difficulty, questionCount })

// Returns:
{
  questions: [
    {
      order: Number,
      text: String,
      options: [{ optionId: String, text: String }],
      correctOptionId: String,
      explanation: String
    }
  ]
}

// Throws:
// - AIServiceError('GENERATION_FAILED') — if Claude returns invalid JSON after 2 retries
// - AIServiceError('API_ERROR')         — if Anthropic API call fails
// Always wrap in try/catch in the controller.
```

### 8.4 JSON Parsing Guard

After receiving the Claude response, always validate the JSON with Zod before saving. If parsing fails, retry the AI call once. If it fails twice, throw `AIServiceError('GENERATION_FAILED')`.

```js
// Parse + validate pattern in ai.service.js
const raw = response.content[0].text;
const parsed = JSON.parse(raw);                       // Step 1: JSON.parse
const validated = QuizGenerationSchema.parse(parsed); // Step 2: Zod validation
// QuizGenerationSchema enforces questions[], 4 options each, correctOptionId is A/B/C/D
```

---

## 9. Scoring Algorithm

Scoring is **fully server-side**. The client never computes or self-reports scores. All scoring logic lives in `src/services/scoring.service.js`.

### 9.1 Points Formula

```js
const BASE_POINTS    = 100;   // For a correct answer
const SPEED_BONUS    = 50;    // Max bonus for instant answer
const TIMEOUT_POINTS = 0;     // No answer submitted

function calculatePoints({ isCorrect, timeTaken, timerSeconds }) {
  if (!isCorrect) return 0;

  const timeLeft   = Math.max(0, timerSeconds * 1000 - timeTaken); // ms remaining
  const speedRatio = timeLeft / (timerSeconds * 1000);              // 0.0 to 1.0
  const speedBonus = Math.round(speedRatio * SPEED_BONUS);

  return BASE_POINTS + speedBonus;
  // Range: 100 (last millisecond) to 150 (instant answer)
  // Wrong or timed out: 0
}
```

### 9.2 Leaderboard Computation

```js
function computeLeaderboard(participants) {
  // Sort by score descending; tie-break by total timeTaken ascending
  const sorted = [...participants].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aTime = a.answers.reduce((s, x) => s + (x.timeTaken || 999999), 0);
    const bTime = b.answers.reduce((s, x) => s + (x.timeTaken || 999999), 0);
    return aTime - bTime;
  });

  return sorted.map((p, i) => ({
    rank:         i + 1,
    userId:       p.userId,
    name:         p.name,
    score:        p.score,
    correctCount: p.answers.filter(a => a.isCorrect).length,
  }));
}
```

### 9.3 When Scoring Runs

1. Timer for question N expires (or all players have answered, whichever is first).
2. `gameLoop.js` calls `scoring.service.evaluateAnswers(room, questionId)`.
3. For each participant, check `selectedOptionId` vs `correctOptionId`.
4. `calculatePoints()` is called per participant.
5. `participant.score` is incremented; `answer.isCorrect` and `answer.pointsEarned` are set.
6. `computeLeaderboard()` is called, ranks are updated.
7. `quiz:question_end` is emitted to all in room with `correctOptionId`, `explanation`, `leaderboard`.
8. After a 3-second review pause, the next question is sent (`quiz:question`).

---

## 10. Room & Game Flow (State Machine)

### 10.1 Room Status States

| Status | When |
|---|---|
| `waiting` | Room created, players joining. No quiz running. Host can kick players. |
| `in_progress` | Quiz actively running. No new joins. `currentQuestionIndex >= 0`. |
| `completed` | All questions done. Final leaderboard available. Room read-only. |

### 10.2 Full Game Flow

```
[HOST]    POST /api/quiz/generate           →  AI generates quiz  →  quizId returned
[HOST]    POST /api/rooms/create { quizId } →  roomId + 6-char code returned
[HOST]    socket.emit('room:join', { roomId })
[PLAYER]  POST /api/rooms/join { code }     →  roomId returned
[PLAYER]  socket.emit('room:join', { roomId })
[PLAYER]  socket.emit('room:ready', { roomId })
[HOST]    socket.emit('room:start', { roomId })
[SERVER]  Emits quiz:starting { startsIn: 3 } to ALL
[SERVER]  Broadcasts quiz:question { question (no answer), timerSeconds } to ALL
[SERVER]  Starts per-second quiz:timer_tick to ALL
[PLAYER]  socket.emit('quiz:answer', { questionId, optionId, timeTaken })
[SERVER]  Emits quiz:answer_received to answering player only
[SERVER]  On timer expiry → scores → emits quiz:question_end to ALL
[SERVER]  3-second pause → repeat from quiz:question for next question
[SERVER]  After last question → emit quiz:completed { finalLeaderboard, stats } to ALL
[SERVER]  Sets room.status = 'completed', room.completedAt = now
[ANY]     GET /api/rooms/:roomId/leaderboard  →  fetch persisted final results
```

### 10.3 `gameLoop.js` — Responsibilities

```js
// gameLoop.js manages:
const activeLoops = new Map(); // roomId -> { questionTimer, tickInterval }

// startGameLoop(io, room)
//   1. Broadcasts quiz:starting (3s delay)
//   2. Calls broadcastQuestion(io, room, 0)

// broadcastQuestion(io, room, index)
//   1. Strips correctOptionId from question
//   2. Emits quiz:question to room
//   3. Starts tick interval (1s) emitting quiz:timer_tick
//   4. Sets timer for (timerSeconds * 1000)ms
//   5. On timer fire: calls endQuestion(io, room, index)

// endQuestion(io, room, index)
//   1. Clears tick interval
//   2. Calls scoring.service.evaluateAnswers()
//   3. Saves updated room to DB
//   4. Emits quiz:question_end with answer + leaderboard
//   5. If more questions: setTimeout(3000) then broadcastQuestion(index+1)
//   6. Else: emits quiz:completed, marks room completed in DB
```

---

## 11. Environment Variables

All variables below are **REQUIRED** unless marked optional. The app must throw an error on startup if any required variable is missing (enforced in `src/config/env.js`).

| Variable | Example Value | Description |
|---|---|---|
| `PORT` | `4000` | Port for Express + Socket.io server. |
| `NODE_ENV` | `development` | `development` \| `production`. Affects logging and error verbosity. |
| `MONGODB_URI` | `mongodb+srv://...` | Full MongoDB connection string. Use Atlas URI in production. |
| `JWT_SECRET` | `long_random_str` | Min 32 chars. Used for signing all JWTs. |
| `JWT_EXPIRES_IN` | `7d` | Expiry for host/registered user tokens. |
| `JWT_GUEST_EXPIRES_IN` | `2h` | Expiry for guest session tokens. |
| `ANTHROPIC_API_KEY` | `sk-ant-...` | From Anthropic console. **NEVER expose to frontend.** |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed origin for CORS. Set to Stitch frontend URL in production. |
| `ROOM_CODE_LENGTH` | `6` | Optional. Default 6. Length of generated room codes. |
| `MAX_PARTICIPANTS` | `50` | Optional. Max players per room. Default 50. |

```bash
# .env.example (commit this file, NOT .env)
PORT=4000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/quizbuilder
JWT_SECRET=replace_with_minimum_32_char_random_string
JWT_EXPIRES_IN=7d
JWT_GUEST_EXPIRES_IN=2h
ANTHROPIC_API_KEY=sk-ant-replace-with-real-key
CORS_ORIGIN=http://localhost:3000
ROOM_CODE_LENGTH=6
MAX_PARTICIPANTS=50
```

---

## 12. Frontend Integration Guide (Google Stitch)

The backend is fully API-first. Google Stitch connects via two channels: **HTTP (REST)** for data fetching and mutations, and **WebSocket (Socket.io client)** for real-time events.

### 12.1 HTTP Integration

| Setting | Value |
|---|---|
| Base URL (Dev) | `http://localhost:4000` |
| Base URL (Prod) | `https://your-deployed-backend.com` |
| All calls | JSON body. Set header: `Content-Type: application/json` |
| Auth calls | Set header: `Authorization: Bearer <token>` |

### 12.2 Socket.io Client Setup

```js
// Install: npm install socket.io-client
import { io } from 'socket.io-client';

const socket = io('http://localhost:4000', {
  auth: { token: localStorage.getItem('quiz_token') },
  transports: ['websocket', 'polling'],  // WS preferred, polling fallback
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

socket.on('connect',       () => console.log('Connected:', socket.id));
socket.on('connect_error', (err) => console.error('Auth failed:', err.message));
socket.on('disconnect',    (reason) => console.log('Disconnected:', reason));
```

### 12.3 Recommended Stitch Screen Flow

| Screen | Action |
|---|---|
| **Home** | Options: Create Quiz → Setup Screen, or Join Room → Join Screen |
| **Setup Screen** | Form: topic, difficulty, questionCount, timerPerQuestion → `POST /api/quiz/generate` |
| **Host Lobby** | `POST /api/rooms/create` → shows room code + participant list via socket events |
| **Join Screen** | Input room code → `POST /api/rooms/join` → connect socket → emit `room:join` |
| **Player Lobby** | Waiting room with ready toggle. Listen for `room:player_joined`, `room:player_ready` |
| **Question Screen** | Listen for `quiz:question`. Show countdown from `quiz:timer_tick`. Submit = emit `quiz:answer` |
| **Review Screen** | After `quiz:question_end`. Shows correct answer, explanation, mini-leaderboard. Auto-advances. |
| **Final Results** | Listen for `quiz:completed`. Shows final leaderboard + stats. Option to play again. |

### 12.4 Token Storage Convention

Store the JWT in `localStorage` under the key `quiz_token`. On app launch, check for an existing token; if valid (not expired), skip login. Pass the same token to both the REST `Authorization` header AND `Socket.io auth.token`.

---

## 13. Error Codes & Handling

All REST error responses follow this shape:

```json
{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human readable" } }
```

### REST Error Codes

| Code | HTTP Status | Meaning |
|---|---|---|
| `AUTH_REQUIRED` | 401 | No JWT token provided in Authorization header. |
| `AUTH_INVALID` | 401 | JWT is expired, malformed, or signature mismatch. |
| `NOT_FOUND` | 404 | Requested resource (quiz/room/user) does not exist. |
| `ROOM_NOT_FOUND` | 404 | Room code does not match any active room. |
| `ROOM_IN_PROGRESS` | 409 | Cannot join a room that is already `in_progress`. |
| `ROOM_COMPLETED` | 409 | Cannot join a completed room. |
| `NOT_HOST` | 403 | Action requires host privileges (e.g. `room:start`). |
| `QUIZ_NOT_FOUND` | 404 | `quizId` does not exist in DB. |
| `GENERATION_FAILED` | 500 | Claude returned invalid JSON after 2 retries. |
| `API_ERROR` | 502 | Anthropic API call failed (network or rate limit). |
| `VALIDATION_ERROR` | 422 | Request body failed Zod schema validation. |
| `DUPLICATE_ANSWER` | 409 | Player already answered this question. |
| `INVALID_OPTION` | 422 | Submitted `optionId` is not A, B, C, or D. |
| `MAX_PARTICIPANTS` | 409 | Room has reached `MAX_PARTICIPANTS` limit. |

### Socket Error Events

| Event | Payload | Description |
|---|---|---|
| `room:error` | `{ code: "NOT_HOST", message: "..." }` | Emitted back to the offending socket only. |
| `connect_error` | `"AUTH_REQUIRED"` or `"AUTH_INVALID"` | Fired during handshake. Client should redirect to login. |

---

## 14. Development Checklist

Follow this order exactly. Each phase depends on the previous one being complete and tested.

### Phase 1: Project Setup
- [ ] `npm init`, install all dependencies from Section 2
- [ ] Create exact folder structure from Section 4
- [ ] Set up `.env` with all variables from Section 11
- [ ] Create `src/config/env.js` — throw if any required var missing
- [ ] Create `src/config/db.js` — Mongoose `connect()`
- [ ] Create `src/app.js` — Express setup, CORS, JSON body parser
- [ ] Create `src/server.js` — `http.Server`, attach Socket.io, call `db.connect()`, listen
- [ ] Verify: `node src/server.js` starts without errors

### Phase 2: Data Models
- [ ] Create `User.js` schema (Section 5.1)
- [ ] Create `Quiz.js` schema with embedded Question sub-schema (Section 5.2)
- [ ] Create `Room.js` schema with embedded Participant and Answer sub-schemas (Section 5.3)
- [ ] Verify: models import without errors

### Phase 3: Auth
- [ ] Create `auth.controller.js` — register, login, guest, me
- [ ] Create `auth.routes.js`
- [ ] Create `middleware/auth.js` — JWT verify middleware
- [ ] Create `utils/response.js` — `success()` and `error()` helpers
- [ ] Test: `POST /api/auth/register`, login, guest all return tokens
- [ ] Test: `GET /api/auth/me` with valid token returns user

### Phase 4: AI Quiz Generation
- [ ] Create `services/ai.service.js` — `generateQuiz()` with Claude API
- [ ] Implement system prompt from Section 8.2 exactly
- [ ] Add Zod validation for Claude response
- [ ] Create `quiz.controller.js` — generate endpoint
- [ ] Create `quiz.routes.js`
- [ ] Test: `POST /api/quiz/generate` returns valid quiz without `correctOptionId`s

### Phase 5: Room REST
- [ ] Create `utils/roomCode.js` — `generateRoomCode()` with uniqueness check
- [ ] Create `services/room.service.js` — createRoom, joinRoom, getRoom
- [ ] Create `room.controller.js` — create, join, get, leaderboard, delete
- [ ] Create `room.routes.js`
- [ ] Test: Create room → get code. Join room with code → see room details

### Phase 6: Socket.io Base
- [ ] Create `socket/index.js` — io init, attach JWT auth middleware
- [ ] Create `socket/handlers/room.handler.js` — `room:join`, `room:ready`, `room:leave`
- [ ] Wire handlers in `socket/index.js` on connection
- [ ] Test: Connect with valid token → emit `room:join` → see `room:joined` response

### Phase 7: Game Loop
- [ ] Create `services/scoring.service.js` — `calculatePoints`, `computeLeaderboard`
- [ ] Create `socket/gameLoop.js` — `startGameLoop`, `broadcastQuestion`, `endQuestion`
- [ ] Create `socket/handlers/quiz.handler.js` — `quiz:answer` handler
- [ ] Add `room:start` handler in `room.handler.js` (host check + call `startGameLoop`)
- [ ] Test: Full end-to-end — 2 browser clients, host starts, play through all questions

### Phase 8: Polish & Edge Cases
- [ ] Handle player disconnect mid-game (mark answer as timeout)
- [ ] Handle host disconnect (emit `room:error`, pause or cancel game)
- [ ] Add rate limiting to `/api/quiz/generate` (max 10/hour per user)
- [ ] Add input sanitization for topic string before passing to Claude
- [ ] Verify: `correctOptionId` is **NEVER** in any socket payload during active quiz
- [ ] Test: Room with `MAX_PARTICIPANTS` limit

---

*END OF ARCHITECTURE DOCUMENT — AI Quiz Builder v1.0.0*

> Any deviation from this document must be discussed and this document updated first. Do not add libraries, change model names, rename endpoints, or alter data schemas without a document revision.
