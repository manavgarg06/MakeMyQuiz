import mongoose from 'mongoose';

const optionSchema = new mongoose.Schema({
  optionId: {
    type: String,
    required: true,
    enum: ['A', 'B', 'C', 'D']
  },
  text: {
    type: String,
    required: true
  }
}, { _id: false });

const questionSchema = new mongoose.Schema({
  questionId: {
    type: String,
    required: true
  },
  text: {
    type: String,
    required: true
  },
  options: {
    type: [optionSchema],
    validate: [arr => arr.length === 4, 'A question must have exactly 4 options']
  },
  correctOptionId: {
    type: String,
    required: true,
    enum: ['A', 'B', 'C', 'D']
  },
  explanation: {
    type: String,
    required: true
  },
  order: {
    type: Number,
    required: true
  }
}, { _id: false });

const quizSchema = new mongoose.Schema(
  {
    topic: {
      type: String,
      required: true,
      trim: true
    },
    difficulty: {
      type: String,
      required: true,
      enum: ['easy', 'medium', 'hard']
    },
    questionCount: {
      type: Number,
      required: true,
      enum: [5, 10, 15]
    },
    timerPerQuestion: {
      type: Number,
      required: true,
      enum: [10, 20, 30, 45, 60]
    },
    questions: [questionSchema],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: true
  }
);

export const Quiz = mongoose.model('Quiz', quizSchema);
export default Quiz;
