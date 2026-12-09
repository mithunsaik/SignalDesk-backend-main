const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
  canTransition,
  createResearchRunService,
} = require("../src/services/researchRun.service");

function makeInMemoryStores() {
  const runs = new Map();
  const evidenceList = [];

  const ResearchRunModel = {
    async create(payload) {
      const id = new mongoose.Types.ObjectId();
      const doc = {
        _id: id,
        ...payload,
        createdAt: new Date(),
        updatedAt: new Date(),
        async save() {
          this.updatedAt = new Date();
          runs.set(String(this._id), this);
          return this;
        },
        toObject() {
          const { save: _s, toObject: _t, ...rest } = this;
          return rest;
        },
      };
      runs.set(String(id), doc);
      return doc;
    },
    async findById(id) {
      const found = runs.get(String(id)) || null;
      if (!found) return null;
      return Object.assign(found, {
        lean() {
          return found.toObject();
        },
      });
    },
  };

  // Patch findById().lean() support cleanly
  ResearchRunModel.findById = (id) => {
    const found = runs.get(String(id)) || null;
    const promise = Promise.resolve(found);
    promise.lean = async () => (found ? found.toObject() : null);
    return promise;
  };

  const EvidenceModel = {
    async create(payload) {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        retrievedAt: new Date(),
        ...payload,
        toObject() {
          const { toObject: _t, ...rest } = this;
          return rest;
        },
      };
      evidenceList.push(doc);
      return doc;
    },
    find(filter) {
      const matching = evidenceList.filter(
        (e) => String(e.researchRun) === String(filter.researchRun)
      );
      return {
        sort() {
          return {
            async lean() {
              return [...matching].reverse();
            },
          };
        },
      };
    },
  };

  return { ResearchRunModel, EvidenceModel };
}

describe("researchRun.service lifecycle transitions", () => {
  it("validates allowed transition matrix", () => {
    assert.equal(canTransition("queued", "running"), true);
    assert.equal(canTransition("queued", "failed"), true);
    assert.equal(canTransition("running", "completed"), true);
    assert.equal(canTransition("running", "failed"), true);

    assert.equal(canTransition("queued", "completed"), false);
    assert.equal(canTransition("completed", "running"), false);
    assert.equal(canTransition("completed", "failed"), false);
    assert.equal(canTransition("failed", "running"), false);
    assert.equal(canTransition("failed", "completed"), false);
  });

  it("transitions queued -> running -> completed and records timestamps", async () => {
    const stores = makeInMemoryStores();
    const service = createResearchRunService(stores);

    const run = await service.createRun({
      companySymbol: " reliance ",
      task: "Analyze Q3 results",
    });
    assert.equal(run.companySymbol, "RELIANCE");
    assert.equal(run.status, "queued");

    const running = await service.startRun(run._id);
    assert.equal(running.status, "running");
    assert.ok(running.startedAt instanceof Date);

    const completed = await service.completeRun(run._id, {
      summary: "Strong margin expansion",
    });
    assert.equal(completed.status, "completed");
    assert.equal(completed.summary, "Strong margin expansion");
    assert.ok(completed.completedAt instanceof Date);
  });

  it("rejects invalid transitions with 409 conflict", async () => {
    const stores = makeInMemoryStores();
    const service = createResearchRunService(stores);

    const run = await service.createRun({
      companySymbol: "TCS",
      task: "Check outlook",
    });

    await assert.rejects(
      () => service.completeRun(run._id, { summary: "Premature" }),
      (err) => err.statusCode === 409 && /queued.*completed/i.test(err.message)
    );

    await service.startRun(run._id);
    await service.failRun(run._id, "Provider timeout");

    await assert.rejects(
      () => service.startRun(run._id),
      (err) => err.statusCode === 409 && /failed.*running/i.test(err.message)
    );
  });

  it("adds evidence and retrieves run with evidence", async () => {
    const stores = makeInMemoryStores();
    const service = createResearchRunService(stores);

    const run = await service.createRun({
      companySymbol: "INFY",
      task: "Check filings",
    });

    const ev = await service.addEvidence(run._id, {
      claim: "Revenue grew 5% YoY",
      sourceName: "NSE Filing",
      excerpt: "Consolidated revenue rose 5%.",
      sourceType: "filing",
    });
    assert.equal(ev.companySymbol, "INFY");

    const loaded = await service.getRunWithEvidence(run._id);
    assert.equal(loaded.run.companySymbol, "INFY");
    assert.equal(loaded.evidence.length, 1);
    assert.equal(loaded.evidence[0].claim, "Revenue grew 5% YoY");
  });

  it("rejects invalid ObjectId with 400", async () => {
    const stores = makeInMemoryStores();
    const service = createResearchRunService(stores);

    await assert.rejects(
      () => service.getRunWithEvidence("not-an-object-id"),
      (err) => err.statusCode === 400
    );
  });
});
