const mongoose = require("mongoose");

const feedItemSchema = new mongoose.Schema(
  {
    companySymbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      required: true,
    },
    sourceName: {
      type: String,
      required: true,
      trim: true,
    },
    sourceUrl: {
      type: String,
      trim: true,
    },
    sourceType: {
      type: String,
      enum: ["filing", "news", "market_data", "social", "rumor", "document", "other"],
      default: "news",
    },
    publishedAt: {
      type: Date,
      default: Date.now,
    },
    isVerifiedSource: {
      type: Boolean,
      default: false,
    },
    isJudgeInjected: {
      type: Boolean,
      default: false,
    },
    manipulationAnalysis: {
      status: {
        type: String,
        enum: ["clean", "unverified", "flagged_manipulation"],
        default: "clean",
      },
      riskScore: {
        type: Number,
        min: 0,
        max: 1,
        default: 0,
      },
      flags: [String],
      sanitizedExcerpt: String,
      reason: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("FeedItem", feedItemSchema);
