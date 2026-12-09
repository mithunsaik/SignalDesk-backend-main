const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  computePortfolioSnapshot,
  evaluateTradeRisk,
} = require("../src/services/portfolioRisk.service");

describe("portfolioRisk.service", () => {
  const basePortfolio = {
    name: "default",
    initialCapital: 1000000,
    cash: 850000,
    peakEquity: 1000000,
    riskLimits: {
      maxPositionPct: 20,
      maxSectorPct: 35,
      maxDrawdownPct: 10,
      minCashPct: 10,
    },
    positions: [
      {
        symbol: "TCS",
        sector: "IT Services",
        shares: 50,
        avgPrice: 3000,
        currentPrice: 3000, // ₹150,000 = 15% of ₹1,000,000
      },
    ],
    trades: [],
  };

  it("computes weights, sector exposure, and shock stress tests", () => {
    const snap = computePortfolioSnapshot(basePortfolio);
    assert.equal(snap.totalEquity, 1000000);
    assert.equal(snap.investedValue, 150000);
    assert.equal(snap.sectorExposurePct["IT Services"], 15);
    assert.equal(snap.stressTest.shockMinus5PctLoss, 7500);
    assert.equal(snap.stressTest.shockMinus10PctLoss, 15000);
  });

  it("approves BUY within position, sector, and cash limits", () => {
    const check = evaluateTradeRisk(basePortfolio, {
      action: "BUY",
      symbol: "RELIANCE",
      sector: "Energy & Telecom",
      shares: 100,
      price: 1300, // ₹130,000 = 13% <= 20%
    });
    assert.equal(check.approved, true);
    assert.equal(check.blockingReasons.length, 0);
  });

  it("blocks BUY exceeding 20% max single-position limit", () => {
    const check = evaluateTradeRisk(basePortfolio, {
      action: "BUY",
      symbol: "RELIANCE",
      sector: "Energy & Telecom",
      shares: 200,
      price: 1300, // ₹260,000 = 26% > 20%
    });
    assert.equal(check.approved, false);
    assert.ok(check.blockingReasons.some((r) => /max position limit/i.test(r)));
  });

  it("blocks BUY exceeding 35% max sector limit", () => {
    const portfolioWithHighIT = {
      ...basePortfolio,
      cash: 700000,
      positions: [
        { symbol: "TCS", sector: "IT Services", shares: 50, avgPrice: 3000, currentPrice: 3000 },
        { symbol: "WIPRO", sector: "IT Services", shares: 300, avgPrice: 500, currentPrice: 500 },
      ], // IT = 30%
    };

    const check = evaluateTradeRisk(portfolioWithHighIT, {
      action: "BUY",
      symbol: "INFY",
      sector: "IT Services",
      shares: 100,
      price: 1500, // +15% => 45% IT > 35%
    });
    assert.equal(check.approved, false);
    assert.ok(check.blockingReasons.some((r) => /max sector limit/i.test(r)));
  });

  it("blocks BUY when drawdown circuit-breaker is triggered", () => {
    const drawdownPortfolio = {
      ...basePortfolio,
      cash: 700000,
      peakEquity: 1000000,
      positions: [
        { symbol: "TCS", sector: "IT Services", shares: 50, avgPrice: 3000, currentPrice: 3000 }, // equity 850,000 => 15% drawdown
      ],
    };

    const check = evaluateTradeRisk(drawdownPortfolio, {
      action: "BUY",
      symbol: "RELIANCE",
      sector: "Energy & Telecom",
      shares: 50,
      price: 1300,
    });
    assert.equal(check.approved, false);
    assert.ok(check.blockingReasons.some((r) => /drawdown/i.test(r)));
  });
});
