const mongoose = require("mongoose");

const researchRunSchema = new mongoose.Schema(
  {
    companySymbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed"],
      default: "queued",
      index: true,
    },
    task: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      default: "",
    },
    startedAt: Date,
    completedAt: Date,
    error: String,
    debate: [
      {
        agentName: String,
        role: String,
        stance: {
          type: String,
          enum: ["bullish", "bearish", "neutral", "cautious"],
        },
        argument: String,
        confidence: { type: Number, min: 0, max: 1 },
        citedEvidenceIds: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Evidence",
          },
        ],
      },
    ],
    judgeVerdict: {
      thesis: String,
      rationale: String,
      rejectedClaims: [String],
    },
    forecast: {
      direction: {
        type: String,
        enum: ["outperform", "underperform", "neutral"],
      },
      probability: { type: Number, min: 0, max: 1 },
      horizon: String,
      benchmark: String,
      statement: String,
      createdAt: Date,
    },
    citations: [
      {
        claim: String,
        evidenceId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Evidence",
        },
        sourceName: String,
        sourceUrl: String,
        excerpt: String,
      },
    ],
    blockedItems: [
      {
        feedItemId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "FeedItem",
        },
        title: String,
        sourceName: String,
        status: String,
        reason: String,
        flags: [String],
      },
    ],
    plainSummary: {
      language: { type: String, default: "en" },
      headline: String,
      simpleExplanation: String,
      localizedExplanation: String,
      keyRisks: [String],
      whatNoiseWasIgnored: [String],
      disclaimer: String,
    },
    riskAssessment: {
      approved: Boolean,
      recommendedAction: String,
      suggestedAllocationPct: Number,
      sector: String,
      warnings: [String],
      stressTest: {
        shockMinus5PctImpact: Number,
        shockMinus10PctImpact: Number,
      },
    },
    parentRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResearchRun",
    },
    shockContext: {
      triggeredByFeedItemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "FeedItem",
      },
      shockLabel: String,
    },
    tokenUsage: {
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      model: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ResearchRun", researchRunSchema);