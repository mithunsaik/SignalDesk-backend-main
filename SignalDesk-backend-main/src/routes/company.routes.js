const express = require("express");
const Company = require("../models/Company");
const { seedDefaultCompanies } = require("../services/seed.service");
const AppError = require("../utils/AppError");

const router = express.Router();

// GET /api/companies
router.get("/", async (req, res, next) => {
  try {
    let companies = await Company.find().sort({ symbol: 1 }).lean();
    if (companies.length === 0) {
      companies = await seedDefaultCompanies();
    }
    return res.json({
      success: true,
      count: companies.length,
      data: companies,
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/companies/seed
router.post("/seed", async (req, res, next) => {
  try {
    const companies = await seedDefaultCompanies();
    return res.json({
      success: true,
      count: companies.length,
      data: companies,
    });
  } catch (error) {
    return next(error);
  }
});

// GET /api/companies/:symbol
router.get("/:symbol", async (req, res, next) => {
  try {
    const symbol = String(req.params.symbol || "").trim().toUpperCase();
    const company = await Company.findOne({ symbol }).lean();
    if (!company) {
      throw new AppError(`Company '${symbol}' not found`, 404);
    }
    return res.json({
      success: true,
      data: company,
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/companies
router.post("/", async (req, res, next) => {
  try {
    const { symbol, name, sector, exchange, description, benchmark } = req.body || {};
    if (!symbol || !name || !sector) {
      throw new AppError("symbol, name, and sector are required", 400);
    }

    const company = await Company.create({
      symbol,
      name,
      sector,
      exchange,
      description,
      benchmark,
    });

    return res.status(201).json({
      success: true,
      data: company,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
