const express = require("express");
const researchRunService = require("../services/researchRun.service");
const agentOrchestrator = require("../services/agentOrchestrator.service");
const { createFeedItemWithGuard } = require("../services/seed.service");
const AppError = require("../utils/AppError");

const router = express.Router();

// List recent research runs
// GET /api/research
router.get("/", async (req, res, next) => {
  try {
    const runs = await researchRunService.listRuns({
      companySymbol: req.query.symbol,
      status: req.query.status,
      limit: req.query.limit,
    });
    return res.json({
      success: true,
      count: runs.length,
      data: runs,
    });
  } catch (error) {
    return next(error);
  }
});

// Create a queued research run (preserved existing endpoint)
// POST /api/research
router.post("/", async (req, res, next) => {
  try {
    const { companySymbol, task } = req.body || {};
    const run = await researchRunService.createRun({ companySymbol, task });

    return res.status(201).json({
      success: true,
      data: run,
    });
  } catch (error) {
    return next(error);
  }
});

// Execute full multi-agent research desk pipeline (live data + manipulation guard + 3-agent debate + judge + risk)
// POST /api/research/execute
router.post("/execute", async (req, res, next) => {
  try {
    const { companySymbol, task, language } = req.body || {};
    if (!companySymbol || !String(companySymbol).trim()) {
      throw new AppError("companySymbol is required", 400);
    }

    const result = await agentOrchestrator.executeResearch({
      companySymbol,
      task,
      language,
    });

    return res.status(201).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
});

// Live Judge Market Shock: add an item to the feed and re-run analysis comparing before vs after
// POST /api/research/:runId/shock
router.post("/:runId/shock", async (req, res, next) => {
  try {
    const { runId } = req.params;
    const { run: previousRun } = await researchRunService.getRunWithEvidence(runId);

    const {
      companySymbol,
      title,
      content,
      sourceName,
      sourceUrl,
      sourceType,
      isVerifiedSource,
      shockLabel,
      task,
      language,
    } = req.body || {};

    if (!title || !content || !sourceName) {
      throw new AppError("title, content, and sourceName are required for a shock event", 400);
    }

    const shockItem = await createFeedItemWithGuard({
      companySymbol: companySymbol || previousRun.companySymbol,
      title,
      content,
      sourceName,
      sourceUrl,
      sourceType: sourceType || "news",
      isVerifiedSource: Boolean(isVerifiedSource),
      isJudgeInjected: true,
    });

    const afterResult = await agentOrchestrator.executeResearch({
      companySymbol: previousRun.companySymbol,
      task: task || `${previousRun.task} (Re-evaluated after feed shock: ${title})`,
      language,
      parentRunId: previousRun._id,
      shockContext: {
        triggeredByFeedItemId: shockItem._id,
        shockLabel: shockLabel || title,
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        shockItem,
        before: {
          runId: previousRun._id,
          forecast: previousRun.forecast,
          summary: previousRun.summary,
          blockedItemsCount: (previousRun.blockedItems || []).length,
        },
        after: afterResult,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// Get a research run and its evidence (preserved existing endpoint)
// GET /api/research/:runId
router.get("/:runId", async (req, res, next) => {
  try {
    const { runId } = req.params;
    const data = await researchRunService.getRunWithEvidence(runId);

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
});

// Attach evidence to a research run (preserved existing endpoint)
// POST /api/research/:runId/evidence
router.post("/:runId/evidence", async (req, res, next) => {
  try {
    const { runId } = req.params;
    const evidence = await researchRunService.addEvidence(runId, req.body);

    return res.status(201).json({
      success: true,
      data: evidence,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;