import mongoose from 'mongoose';

let mongod = null;

export async function connectDB() {
  const uri = process.env.MONGODB_URI;

  try {
    console.log(`[INFO] Attempting to connect to MongoDB at ${uri}...`);
    // Set connection options
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000 // 3 seconds timeout
    });
    console.log(`[INFO] Connected to MongoDB database successfully.`);
  } catch (error) {
    console.warn(`[WARNING] Failed to connect to local MongoDB: ${error.message}`);
    
    if (process.env.NODE_ENV === 'development') {
      console.log(`[INFO] Attempting to start in-memory MongoDB Server for development...`);
      try {
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        mongod = await MongoMemoryServer.create();
        const mongoUri = mongod.getUri();
        
        console.log(`[INFO] In-memory MongoDB Server running at: ${mongoUri}`);
        await mongoose.connect(mongoUri);
        console.log(`[INFO] Connected to In-memory MongoDB successfully.`);
      } catch (memError) {
        console.error(`[ERROR] Failed to start in-memory MongoDB: ${memError.message}`);
        process.exit(1);
      }
    } else {
      console.error(`[ERROR] MongoDB connection failed: ${error.message}`);
      process.exit(1);
    }
  }
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
}
