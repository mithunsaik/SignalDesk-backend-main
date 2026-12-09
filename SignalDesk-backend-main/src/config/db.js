const mongoose = require("mongoose");

async function connectDB() {
  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    throw new Error("MONGODB_URI is missing from .env");
  }

  await mongoose.connect(mongoURI);
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}

module.exports = connectDB;