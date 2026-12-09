const mongoose = require("mongoose");

const companySchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    sector: {
      type: String,
      required: true,
      trim: true,
    },
    exchange: {
      type: String,
      default: "NSE",
      uppercase: true,
      trim: true,
    },
    benchmark: {
      type: String,
      default: "^NSEI",
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Company", companySchema);
