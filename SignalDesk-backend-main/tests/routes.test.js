const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const app = require("../src/app");

describe("Express API route validation and presets", () => {
  let server;
  let baseUrl;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it("GET /api/health returns 503 JSON when MongoDB is disconnected", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 503);
    assert.equal(body.success, false);
    assert.equal(typeof body.llmConfigured, "boolean");
    assert.ok(body.timestamp);
  });

  it("POST /api/market-data/ingest rejects empty payload with 400", async () => {
    const res = await fetch(`${baseUrl}/api/market-data/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: [] }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it("POST /api/market-data/ingest rejects invalid records with invalidIndexes", async () => {
    const res = await fetch(`${baseUrl}/api/market-data/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ symbol: "TCS", date: "bad-date", close: -5 }]),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.deepEqual(body.invalidIndexes, [0]);
  });

  it("POST /api/market-data/ingest rejects more than 5000 records", async () => {
    const records = Array.from({ length: 5001 }, () => ({
      symbol: "TCS",
      date: "2026-12-09",
      close: 3000,
    }));
    const res = await fetch(`${baseUrl}/api/market-data/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(records),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it("GET /api/feed/shock-presets returns all 3 hackathon Market Shock scenarios", async () => {
    const res = await fetch(`${baseUrl}/api/feed/shock-presets?symbol=TCS`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.length, 3);
    const types = body.data.map((p) => p.shockType);
    assert.deepEqual(types, ["real_rate_hike", "fake_fraud_rumor", "poisoned_document"]);
  });

  it("POST /api/research rejects missing fields with 400", async () => {
    const res = await fetch(`${baseUrl}/api/research`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companySymbol: "TCS" }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it("POST /api/research/execute rejects missing companySymbol", async () => {
    const res = await fetch(`${baseUrl}/api/research/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: "Analyze TCS" }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.message, "companySymbol is required");
  });

  it("POST /api/research/:runId/shock rejects an invalid run ID", async () => {
    const res = await fetch(`${baseUrl}/api/research/not-an-object-id/shock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Rate hike",
        content: "The central bank raised rates.",
        sourceName: "Central Bank",
      }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.message, "Invalid research run ID");
  });

  it("POST /api/research/:runId/evidence rejects an invalid run ID", async () => {
    const res = await fetch(`${baseUrl}/api/research/not-an-object-id/evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claim: "Rates increased",
        sourceName: "Central Bank",
      }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.message, "Invalid research run ID");
  });

  it("POST /api/companies rejects missing required fields", async () => {
    const res = await fetch(`${baseUrl}/api/companies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol: "TCS" }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.message, "symbol, name, and sector are required");
  });

  it("POST /api/feed rejects missing required fields", async () => {
    const res = await fetch(`${baseUrl}/api/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companySymbol: "TCS", title: "News" }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(
      body.message,
      "companySymbol, title, content, and sourceName are required"
    );
  });

  it("POST /api/portfolio/trade rejects invalid action with 400", async () => {
    const res = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "HOLD", symbol: "TCS", shares: 10, price: 3000 }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.success, false);
  });

  it("POST /api/portfolio/trade rejects missing trade values", async () => {
    const res = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "BUY", symbol: "TCS", shares: 0, price: 3000 }),
    });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(
      body.message,
      "Valid symbol, positive shares, and positive price are required"
    );
  });
});
