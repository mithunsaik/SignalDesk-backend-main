const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeNseTicker,
  stripExchangeSuffix,
  parseYahooChartResponse,
  computeMarketMetrics,
} = require("../src/services/marketDataProvider.service");

describe("marketDataProvider.service", () => {
  it("normalizes NSE symbols and strips exchange suffixes", () => {
    assert.equal(normalizeNseTicker("reliance"), "RELIANCE.NS");
    assert.equal(normalizeNseTicker("TCS.NS"), "TCS.NS");
    assert.equal(normalizeNseTicker("^NSEI"), "^NSEI");
    assert.equal(stripExchangeSuffix("RELIANCE.NS"), "RELIANCE");
  });

  it("parses Yahoo Finance chart payload into OHLCV records", () => {
    const samplePayload = {
      chart: {
        result: [
          {
            meta: { symbol: "RELIANCE.NS", currency: "INR", regularMarketPrice: 1324.9 },
            timestamp: [1733702400, 1733788800],
            indicators: {
              quote: [
                {
                  open: [1300, 1310],
                  high: [1320, 1330],
                  low: [1295, 1305],
                  close: [1310, 1324.9],
                  volume: [1000000, 1200000],
                },
              ],
            },
          },
        ],
      },
    };

    const parsed = parseYahooChartResponse(samplePayload, "RELIANCE");
    assert.equal(parsed.records.length, 2);
    assert.equal(parsed.records[0].symbol, "RELIANCE");
    assert.equal(parsed.records[1].close, 1324.9);
  });

  it("computes return, volatility, max drawdown, and benchmark relative alpha", () => {
    const stockBars = [
      { date: "2026-12-01", close: 100 },
      { date: "2026-12-02", close: 110 },
      { date: "2026-12-03", close: 99 },
      { date: "2026-12-04", close: 105 },
    ];
    const benchBars = [
      { date: "2026-12-01", close: 1000 },
      { date: "2026-12-04", close: 1020 },
    ];

    const metrics = computeMarketMetrics(stockBars, benchBars);
    assert.equal(metrics.latestClose, 105);
    assert.equal(metrics.periodReturnPct, 5);
    assert.equal(metrics.maxDrawdownPct, 10); // 110 -> 99
    assert.equal(metrics.benchmarkReturnPct, 2);
    assert.equal(metrics.relativePerformanceVsNiftyPct, 3);
    assert.ok(metrics.annualizedVolatilityPct > 0);
  });
});
