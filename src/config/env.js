import dotenv from 'dotenv';

dotenv.config();

const requiredEnv = [
  'PORT',
  'NODE_ENV',
  'MONGODB_URI',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'JWT_GUEST_EXPIRES_IN'
];

export function validateEnv() {
  const missing = [];
  for (const key of requiredEnv) {
    if (!process.env[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    console.error(`[ERROR] Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }

  // Ensure JWT secret length
  if (process.env.JWT_SECRET.length < 32) {
    console.warn(`[WARNING] JWT_SECRET is less than 32 characters. Consider using a stronger key.`);
  }

  console.log(`[INFO] Environment variables validated successfully.`);
}
