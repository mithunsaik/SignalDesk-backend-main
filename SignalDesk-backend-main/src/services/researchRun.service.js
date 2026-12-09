const mongoose = require("mongoose");
const ResearchRun = require("../models/ResearchRun");
const Evidence = require("../models/Evidence");
const AppError = require("../utils/AppError");

const VALID_TRANSITIONS = Object.freeze({
  queued: ["running", "failed"],
  running: ["completed", "failed"],
  completed: [],
  failed: [],
});

/**
 * Check whether a state transition on ResearchRun is permitted.
 */
function canTransition(fromStatus, toStatus) {
  const allowed = VALID_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

/**
 * Create a new research run service instance (allows dependency injection in tests).
 */
function createResearchRunService({
  ResearchRunModel = ResearchRun,
  EvidenceModel = Evidence,
} = {}) {
  async function findRunOrThrow(runId) {
    if (!mongoose.isValidObjectId(runId)) {
      throw new AppError("Invalid research run ID", 400);
    }

    const run = await ResearchRunModel.findById(runId);
    if (!run) {
      throw new AppError("Research run not found", 404);
    }
    return run;
  }

  function assertTransition(run, targetStatus) {
    if (!canTransition(run.status, targetStatus)) {
      throw new AppError(
        `Invalid status transition from '${run.status}' to '${targetStatus}'`,
        409
      );
    }
  }

  async function createRun({
    companySymbol,
    task,
    parentRunId = undefined,
    shockContext = undefined,
  }) {
    if (!companySymbol || !String(companySymbol).trim()) {
      throw new AppError("companySymbol and task are required", 400);
    }
    if (!task || !String(task).trim()) {
      throw new AppError("companySymbol and task are required", 400);
    }

    const payload = {
      companySymbol: String(companySymbol).trim().toUpperCase(),
      task: String(task).trim(),
      status: "queued",
    };

    if (parentRunId) {
      payload.parentRunId = parentRunId;
    }
    if (shockContext) {
      payload.shockContext = shockContext;
    }

    return ResearchRunModel.create(payload);
  }

  async function startRun(runId) {
    const run = await findRunOrThrow(runId);
    assertTransition(run, "running");

    run.status = "running";
    run.startedAt = new Date();
    run.error = undefined;
    return run.save();
  }

  async function completeRun(runId, result = {}) {
    const run = await findRunOrThrow(runId);
    assertTransition(run, "completed");

    run.status = "completed";
    run.completedAt = new Date();

    if (typeof result === "string") {
      run.summary = result;
    } else if (result && typeof result === "object") {
      const assignIfDefined = [
        "summary",
        "debate",
        "judgeVerdict",
        "forecast",
        "citations",
        "blockedItems",
        "plainSummary",
        "riskAssessment",
        "tokenUsage",
      ];
      for (const field of assignIfDefined) {
        if (result[field] !== undefined) {
          run[field] = result[field];
        }
      }
    }

    return run.save();
  }

  async function failRun(runId, errorMessage) {
    const run = await findRunOrThrow(runId);
    assertTransition(run, "failed");

    run.status = "failed";
    run.completedAt = new Date();
    run.error = errorMessage ? String(errorMessage) : "Research run failed";
    return run.save();
  }

  async function getRunWithEvidence(runId) {
    if (!mongoose.isValidObjectId(runId)) {
      throw new AppError("Invalid research run ID", 400);
    }

    const run = await ResearchRunModel.findById(runId).lean();
    if (!run) {
      throw new AppError("Research run not found", 404);
    }

    const evidence = await EvidenceModel.find({ researchRun: runId })
      .sort({ retrievedAt: -1 })
      .lean();

    return { run, evidence };
  }

  async function listRuns({ companySymbol, status, limit = 20 } = {}) {
    const filter = {};
    if (companySymbol) {
      filter.companySymbol = String(companySymbol).trim().toUpperCase();
    }
    if (status) {
      filter.status = status;
    }

    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    return ResearchRunModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean();
  }

  async function addEvidence(runId, evidenceInput) {
    const run = await findRunOrThrow(runId);
    const {
      claim,
      sourceName,
      sourceUrl,
      excerpt,
      publishedAt,
      sourceType,
      trustStatus,
      manipulationFlags,
      feedItem,
    } = evidenceInput || {};

    if (!claim || !sourceName) {
      throw new AppError("claim and sourceName are required", 400);
    }

    return EvidenceModel.create({
      researchRun: run._id,
      companySymbol: run.companySymbol,
      claim,
      sourceName,
      sourceUrl,
      excerpt,
      publishedAt,
      sourceType,
      trustStatus,
      manipulationFlags,
      feedItem,
    });
  }

  return {
    createRun,
    startRun,
    completeRun,
    failRun,
    getRunWithEvidence,
    listRuns,
    addEvidence,
  };
}

const defaultService = createResearchRunService();

module.exports = {
  VALID_TRANSITIONS,
  canTransition,
  createResearchRunService,
  ...defaultService,
};
