import mongoose from 'mongoose';

export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MongoDB connection URI is required.');
  }

  mongoose.set('strictQuery', true);
  const connection = await mongoose.connect(uri);
  return connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
