import Groq from 'groq-sdk';
import { z } from 'zod';
import { logger } from '../utils/logger.js';

// Schema validation for the generated quiz questions
const questionSchema = z.object({
  order: z.number(),
  text: z.string(),
  options: z.array(z.object({
    optionId: z.enum(['A', 'B', 'C', 'D']),
    text: z.string()
  })).length(4),
  correctOptionId: z.enum(['A', 'B', 'C', 'D']),
  explanation: z.string()
});

const quizGenerationSchema = z.object({
  questions: z.array(questionSchema)
});

export class AIServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function getMockQuestions(topic, difficulty, questionCount) {
  logger.info(`[AI Service] Generating mock questions for topic: "${topic}"`);
  
  const mockTemplates = [
    {
      text: `What is a fundamental concept related to '${topic}'?`,
      options: [
        { optionId: 'A', text: "It involves systematic analysis of core principles." },
        { optionId: 'B', text: "It primarily focuses on aesthetic considerations." },
        { optionId: 'C', text: "It has no established theoretical framework." },
        { optionId: 'D', text: "It was only recently discovered in the 21st century." }
      ],
      correctOptionId: 'A',
      explanation: `Understanding the core principles is essential to mastering '${topic}'.`
    },
    {
      text: `Which of the following is most closely associated with '${topic}'?`,
      options: [
        { optionId: 'A', text: "Random unrelated phenomena." },
        { optionId: 'B', text: "Its historical development and key contributors." },
        { optionId: 'C', text: "Purely mathematical abstractions." },
        { optionId: 'D', text: "Fictional literature references." }
      ],
      correctOptionId: 'B',
      explanation: `The historical development and key contributors shaped the field of '${topic}'.`
    },
    {
      text: `At the '${difficulty}' level, which skill is most important for '${topic}'?`,
      options: [
        { optionId: 'A', text: "Memorizing all related terminology." },
        { optionId: 'B', text: "Understanding the underlying patterns and relationships." },
        { optionId: 'C', text: "Speed-reading through material." },
        { optionId: 'D', text: "Ignoring context and focusing on isolated facts." }
      ],
      correctOptionId: 'B',
      explanation: `Understanding patterns and relationships is key at the ${difficulty} level.`
    },
    {
      text: `What common misconception exists about '${topic}'?`,
      options: [
        { optionId: 'A', text: "That it requires no prior knowledge to master." },
        { optionId: 'B', text: "That it has been fully explored with nothing new to learn." },
        { optionId: 'C', text: "That it is too simple to study formally." },
        { optionId: 'D', text: "All of the above are common misconceptions." }
      ],
      correctOptionId: 'D',
      explanation: `All of these are common misconceptions about '${topic}'.`
    },
    {
      text: `How has '${topic}' evolved in recent years?`,
      options: [
        { optionId: 'A', text: "It has remained completely static." },
        { optionId: 'B', text: "New discoveries and technologies have significantly advanced it." },
        { optionId: 'C', text: "It has become less relevant over time." },
        { optionId: 'D', text: "It merged entirely with an unrelated discipline." }
      ],
      correctOptionId: 'B',
      explanation: `'${topic}' continues to evolve through new discoveries and technologies.`
    }
  ];

  const questions = [];
  for (let i = 0; i < questionCount; i++) {
    const template = mockTemplates[i % mockTemplates.length];
    const questionId = `mock-q-${i}-${Math.random().toString(36).substring(2, 9)}`;

    questions.push({
      questionId,
      order: i,
      text: template.text,
      options: template.options,
      correctOptionId: template.correctOptionId,
      explanation: template.explanation
    });
  }

  return { questions };
}

export async function generateQuiz({ topic, difficulty, questionCount }) {
  const apiKey = process.env.GROQ_API_KEY;

  // Fallback to mock if no valid Groq key
  if (!apiKey || apiKey === 'mock-mode' || apiKey.startsWith('replace-') || apiKey.startsWith('gsk-replace-')) {
    logger.warn('[AI Service] GROQ_API_KEY is not set or is mock. Using mock generator.');
    return getMockQuestions(topic, difficulty, questionCount);
  }

  const groq = new Groq({ apiKey });

  const prompt = `You are a quiz question generator. Generate exactly ${questionCount} multiple-choice questions about: "${topic}"
Difficulty level: ${difficulty}

Rules:
- Each question MUST be specifically and accurately about "${topic}" — do NOT generate generic or placeholder questions
- Each question must have exactly 4 options labeled A, B, C, D
- Exactly one option must be correct
- For "easy": factual, straightforward questions
- For "medium": require some reasoning or deeper knowledge
- For "hard": nuanced, tricky, require expert-level knowledge
- Distractors (wrong options) must be plausible, not obviously wrong
- Explanation must be 1-2 sentences, educational
- Questions should test real knowledge about "${topic}"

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
}`;

  let retries = 3;
  while (retries >= 0) {
    try {
      logger.info(`[AI Service] Requesting quiz from Groq. Topic: "${topic}", count: ${questionCount}, difficulty: "${difficulty}", retries left: ${retries}`);
      
      const chatCompletion = await groq.chat.completions.create({
        messages: [
          {
            role: 'system',
            content: 'You are a quiz question generator that returns raw JSON data only.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        model: 'llama-3.3-70b-versatile',
        response_format: { type: 'json_object' },
        temperature: 0.8,
        max_tokens: 4000
      });

      const content = chatCompletion.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No content returned from Groq');
      }
      
      logger.info(`[AI Service] Groq raw response length: ${content.length} characters`);

      let cleanJson = content.trim();
      const parsed = JSON.parse(cleanJson);
      const validated = quizGenerationSchema.parse(parsed);
      
      // Inject UUIDs for questions
      const questionsWithIds = validated.questions.map((q, idx) => {
        const questionId = `q-${idx}-${Math.random().toString(36).substring(2, 9)}`;
        return {
          ...q,
          questionId,
          order: idx
        };
      });

      logger.info(`[AI Service] Successfully generated ${questionsWithIds.length} questions for "${topic}"`);
      return { questions: questionsWithIds };

    } catch (err) {
      const isRateLimit = err.status === 429 || (err.message && err.message.includes('429'));
      logger.warn(`[AI Service] Groq generation attempt failed: ${err.message}. Rate limit: ${isRateLimit}. Retries left: ${retries}`);
      retries--;
      
      if (retries < 0) {
        if (isRateLimit) {
          logger.warn(`[AI Service] Groq rate limited after all retries. Falling back to mock generator.`);
          return getMockQuestions(topic, difficulty, questionCount);
        } else if (err instanceof SyntaxError || err instanceof z.ZodError) {
          logger.error(`[AI Service] All retries exhausted — invalid response structure.`);
          throw new AIServiceError('GENERATION_FAILED', 'Failed to generate valid quiz questions structure.');
        } else {
          logger.error(`[AI Service] All retries exhausted — API error: ${err.message}`);
          throw new AIServiceError('API_ERROR', `Groq API Error: ${err.message}`);
        }
      }
      
      const delayMs = isRateLimit ? 10000 : 2000;
      logger.info(`[AI Service] Waiting ${delayMs / 1000}s before retry...`);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
}

export default { generateQuiz };
