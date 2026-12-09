const mongoose = require("mongoose");

const positionSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    sector: {
      type: String,
      required: true,
      trim: true,
    },
    shares: {
      type: Number,
      required: true,
      min: 0,
    },
    avgPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    currentPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const tradeSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["BUY", "SELL"],
      required: true,
    },
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    sector: {
      type: String,
      required: true,
      trim: true,
    },
    shares: {
      type: Number,
      required: true,
      min: 0,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    value: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: String,
    riskChecksPassed: {
      type: Boolean,
      default: true,
    },
    warnings: [String],
    researchRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResearchRun",
    },
    executedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const paperPortfolioSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      default: "default",
      trim: true,
    },
    initialCapital: {
      type: Number,
      required: true,
      default: 1000000, // INR 10,00,000 paper capital
      min: 0,
    },
    cash: {
      type: Number,
      required: true,
      default: 1000000,
      min: 0,
    },
    peakEquity: {
      type: Number,
      required: true,
      default: 1000000,
      min: 0,
    },
    riskLimits: {
      maxPositionPct: { type: Number, default: 20 },
      maxSectorPct: { type: Number, default: 35 },
      maxDrawdownPct: { type: Number, default: 10 },
      minCashPct: { type: Number, default: 10 },
    },
    positions: [positionSchema],
    trades: [tradeSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model("PaperPortfolio", paperPortfolioSchema);
