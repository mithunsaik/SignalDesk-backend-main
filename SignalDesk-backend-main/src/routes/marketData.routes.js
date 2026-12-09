const express = require("express");
const MarketData = require("../models/MarketData");
const {
  upsertMarketDataRecords,
  syncAndGetMarketSnapshot,
  stripExchangeSuffix,
} = require("../services/marketDataProvider.service");

const router = express.Router();

function isValidRecord(record) {
  if (!record || typeof record !== "object") return false;

  const validDate =
    record.date && !Number.isNaN(new Date(record.date).getTime());

  const validClose =
    record.close !== undefined &&
    Number.isFinite(Number(record.close)) &&
    Number(record.close) >= 0;

  return Boolean(record.symbol && validDate && validClose);
}

// POST /api/market-data/ingest
router.post("/ingest", async (req, res, next) => {
  try {
    const records = Array.isArray(req.body) ? req.body : req.body?.records;

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Send a non-empty array of records, or { records: [...] }",
      });
    }

    if (records.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Maximum 5000 records per request",
      });
    }

    const invalidIndexes = records
      .map((record, index) => (isValidRecord(record) ? null : index))
      .filter((index) => index !== null);

    if (invalidIndexes.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Some records are invalid",
        invalidIndexes,
        requiredFields: ["symbol", "date", "close"],
      });
    }

    const result = await upsertMarketDataRecords(records);

    return res.status(200).json({
      success: true,
      received: records.length,
      inserted: result.upsertedCount,
      updated: result.modifiedCount,
      message: "Market data ingestion completed",
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/market-data/sync/:symbol — sync live NSE data + NIFTY 50 benchmark
router.post("/sync/:symbol", async (req, res, next) => {
  try {
    const range = req.query.range || req.body?.range || "1mo";
    const snapshot = await syncAndGetMarketSnapshot(req.params.symbol, { range });
    return res.json({
      success: true,
      data: snapshot,
    });
  } catch (error) {
    return next(error);
  }
});

// GET /api/market-data/:symbol — fetch stored OHLCV history
router.get("/:symbol", async (req, res, next) => {
  try {
    const symbol = stripExchangeSuffix(req.params.symbol);
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 365);

    const records = await MarketData.find({ symbol })
      .sort({ date: -1 })
      .limit(limit)
      .lean();

    return res.json({
      success: true,
      symbol,
      count: records.length,
      data: [...records].reverse(),
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;