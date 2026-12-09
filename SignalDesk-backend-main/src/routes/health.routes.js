const express = require("express");
const mongoose = require("mongoose");
const llmClient = require("../services/llmClient.service");

const router = express.Router();

router.get("/", (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    success: connected,
    message: connected ? "API and database are healthy" : "Database is not connected",
    llmConfigured: llmClient.isConfigured(),
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;