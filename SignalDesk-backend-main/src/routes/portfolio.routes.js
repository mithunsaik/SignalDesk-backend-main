const express = require("express");
const portfolioRiskService = require("../services/portfolioRisk.service");

const router = express.Router();

// GET /api/portfolio
router.get("/", async (req, res, next) => {
  try {
    const summary = await portfolioRiskService.getPortfolioSummary(req.query.name || "default");
    return res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/portfolio/trade — execute risk-checked paper trade
router.post("/trade", async (req, res, next) => {
  try {
    const result = await portfolioRiskService.executePaperTrade(req.body || {});
    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/portfolio/reset — reset paper portfolio to initial capital
router.post("/reset", async (req, res, next) => {
  try {
    const { name = "default", initialCapital = 1000000 } = req.body || {};
    const portfolio = await portfolioRiskService.resetPortfolio(name, Number(initialCapital));
    return res.json({
      success: true,
      data: portfolio,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
