import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema({
  questionId: {
    type: String,
    required: true
  },
  selectedOptionId: {
    type: String,
    enum: ['A', 'B', 'C', 'D', null],
    default: null
  },
  isCorrect: {
    type: Boolean,
    default: false
  },
  timeTaken: {
    type: Number,
    default: 0
  },
  pointsEarned: {
    type: Number,
    default: 0
  },
  answeredAt: {
    type: Date
  }
}, { _id: false });

const participantSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  socketId: {
    type: String
  },
  score: {
    type: Number,
    default: 0
  },
  rank: {
    type: Number
  },
  isReady: {
    type: Boolean,
    default: false
  },
  answers: [answerSchema],
  joinedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const roomSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    quizId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true
    },
    mode: {
      type: String,
      enum: ['single', 'multi'],
      default: 'multi'
    },
    status: {
      type: String,
      required: true,
      enum: ['waiting', 'in_progress', 'completed'],
      default: 'waiting'
    },
    currentQuestionIndex: {
      type: Number,
      default: -1
    },
    participants: [participantSchema],
    startedAt: {
      type: Date
    },
    completedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

export const Room = mongoose.model('Room', roomSchema);
export default Room;
