const mongoose = require("mongoose");

const evidenceSchema = new mongoose.Schema(
  {
    researchRun: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResearchRun",
      required: true,
      index: true,
    },
    companySymbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    claim: {
      type: String,
      required: true,
    },
    sourceName: {
      type: String,
      required: true,
    },
    sourceUrl: String,
    excerpt: String,
    publishedAt: Date,
    retrievedAt: {
      type: Date,
      default: Date.now,
    },
    sourceType: {
      type: String,
      enum: ["market_data", "news", "filing", "report", "document", "other"],
      default: "other",
    },
    trustStatus: {
      type: String,
      enum: ["verified", "unverified", "flagged_manipulation"],
      default: "verified",
    },
    manipulationFlags: [String],
    feedItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FeedItem",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Evidence", evidenceSchema);
