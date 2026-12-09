const express = require("express");
const FeedItem = require("../models/FeedItem");
const { createFeedItemWithGuard, getShockPresets } = require("../services/seed.service");
const { syncLiveNews } = require("../services/newsProvider.service");
const AppError = require("../utils/AppError");

const router = express.Router();

// GET /api/feed/shock-presets?symbol=RELIANCE — ready-made Market Shock scenarios for live judging
router.get("/shock-presets", (req, res) => {
  const presets = getShockPresets(req.query.symbol || "RELIANCE");
  return res.json({
    success: true,
    data: presets,
  });
});

// POST /api/feed/sync/:symbol — fetch and screen live NSE news headlines
router.post("/sync/:symbol", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 5, 1), 15);
    const items = await syncLiveNews(req.params.symbol, { limit });
    return res.json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    return next(error);
  }
});

// GET /api/feed?symbol=RELIANCE
router.get("/", async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.symbol) {
      const upper = String(req.query.symbol).trim().toUpperCase();
      filter.companySymbol = { $in: [upper, "MARKET"] };
    }
    const items = await FeedItem.find(filter)
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/feed — add a news/filing/rumour/document item and run manipulation guard
router.post("/", async (req, res, next) => {
  try {
    const { companySymbol, title, content, sourceName } = req.body || {};
    if (!companySymbol || !title || !content || !sourceName) {
      throw new AppError(
        "companySymbol, title, content, and sourceName are required",
        400
      );
    }

    const item = await createFeedItemWithGuard(req.body);
    return res.status(201).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
