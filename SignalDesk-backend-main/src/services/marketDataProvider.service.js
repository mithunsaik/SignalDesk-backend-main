const MarketData = require("../models/MarketData");

const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";

function normalizeNseTicker(symbol) {
  const clean = String(symbol || "").trim().toUpperCase();
  if (!clean) return "";
  if (clean.startsWith("^") || clean.endsWith(".NS") || clean.endsWith(".BO")) {
    return clean;
  }
  return `${clean}.NS`;
}

function stripExchangeSuffix(symbol) {
  return String(symbol || "")
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, "");
}

function normalizeDateToUtcMidnight(dateInput) {
  const d = new Date(dateInput);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Shared bulk upsert helper for normalized MarketData records.
 */
async function upsertMarketDataRecords(records, MarketDataModel = MarketData) {
  const operations = records.map((record) => {
    const symbol = stripExchangeSuffix(record.symbol);
    const date = normalizeDateToUtcMidnight(record.date);

    const values = {
      symbol,
      date,
      close: Number(record.close),
    };

    for (const field of ["open", "high", "low", "volume"]) {
      if (record[field] !== undefined && record[field] !== null && Number.isFinite(Number(record[field]))) {
        values[field] = Number(record[field]);
      }
    }

    return {
      updateOne: {
        filter: { symbol, date },
        update: { $set: values },
        upsert: true,
      },
    };
  });

  if (operations.length === 0) {
    return { upsertedCount: 0, modifiedCount: 0 };
  }

  return MarketDataModel.bulkWrite(operations, { ordered: false });
}

function parseYahooChartResponse(payload, internalSymbol) {
  const result = payload?.chart?.result?.[0];
  if (!result) {
    throw new Error(`No Yahoo Finance chart data returned for ${internalSymbol}`);
  }

  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const meta = result.meta || {};

  const records = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const close = quote.close?.[i];
    if (close === undefined || close === null || !Number.isFinite(Number(close))) {
      continue;
    }

    records.push({
      symbol: internalSymbol,
      date: new Date(timestamps[i] * 1000),
      open: quote.open?.[i] ?? undefined,
      high: quote.high?.[i] ?? undefined,
      low: quote.low?.[i] ?? undefined,
      close: Number(Number(close).toFixed(2)),
      volume: quote.volume?.[i] ?? undefined,
    });
  }

  return {
    meta: {
      yahooSymbol: meta.symbol || normalizeNseTicker(internalSymbol),
      currency: meta.currency || "INR",
      regularMarketPrice: meta.regularMarketPrice,
      previousClose: meta.chartPreviousClose,
      exchangeName: meta.exchangeName || "NSI",
    },
    records,
  };
}

/**
 * Compute deterministic return, volatility, and drawdown statistics from sorted daily bars.
 */
function computeMarketMetrics(records, benchmarkRecords = []) {
  const sorted = [...records].sort((a, b) => new Date(a.date) - new Date(b.date));
  if (sorted.length === 0) {
    return null;
  }

  const latest = sorted[sorted.length - 1];
  const prev = sorted.length > 1 ? sorted[sorted.length - 2] : latest;
  const first = sorted[0];

  const pctChange = (fromVal, toVal) => {
    if (!fromVal || fromVal <= 0) return 0;
    return Number((((toVal - fromVal) / fromVal) * 100).toFixed(2));
  };

  const dailyReturns = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prevClose = sorted[i - 1].close;
    const currClose = sorted[i].close;
    if (prevClose > 0) {
      dailyReturns.push((currClose - prevClose) / prevClose);
    }
  }

  let annualizedVolatilityPct = 0;
  if (dailyReturns.length > 1) {
    const mean = dailyReturns.reduce((acc, v) => acc + v, 0) / dailyReturns.length;
    const variance =
      dailyReturns.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (dailyReturns.length - 1);
    annualizedVolatilityPct = Number((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
  }

  let peak = sorted[0].close;
  let maxDrawdownPct = 0;
  for (const bar of sorted) {
    if (bar.close > peak) peak = bar.close;
    if (peak > 0) {
      const dd = ((peak - bar.close) / peak) * 100;
      if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    }
  }

  let benchmarkReturnPct = null;
  let relativePerformancePct = null;
  if (benchmarkRecords.length > 1) {
    const benchSorted = [...benchmarkRecords].sort((a, b) => new Date(a.date) - new Date(b.date));
    benchmarkReturnPct = pctChange(benchSorted[0].close, benchSorted[benchSorted.length - 1].close);
    const stockPeriodReturn = pctChange(first.close, latest.close);
    relativePerformancePct = Number((stockPeriodReturn - benchmarkReturnPct).toFixed(2));
  }

  const fiveBarBack = sorted[Math.max(0, sorted.length - 6)];

  return {
    latestClose: latest.close,
    latestDate: new Date(latest.date).toISOString().slice(0, 10),
    dayChangePct: pctChange(prev.close, latest.close),
    fiveDayReturnPct: pctChange(fiveBarBack.close, latest.close),
    periodReturnPct: pctChange(first.close, latest.close),
    annualizedVolatilityPct,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    barsCount: sorted.length,
    benchmarkReturnPct,
    relativePerformanceVsNiftyPct: relativePerformancePct,
  };
}

function createMarketDataProvider({
  fetchImpl = global.fetch,
  MarketDataModel = MarketData,
} = {}) {
  async function fetchYahooSeries(ticker, range = "1mo") {
    const url = `${YAHOO_CHART_BASE}/${encodeURIComponent(ticker)}?range=${encodeURIComponent(range)}&interval=1d`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetchImpl(url, {
        headers: { "User-Agent": "SignalDesk/1.0" },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Yahoo Finance returned HTTP ${response.status} for ${ticker}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetch live NSE OHLCV + NIFTY 50 benchmark, persist to MongoDB, and fall back to DB if offline.
   */
  async function syncAndGetMarketSnapshot(symbol, { range = "1mo", benchmark = "^NSEI" } = {}) {
    const cleanSymbol = stripExchangeSuffix(symbol);
    const nseTicker = normalizeNseTicker(cleanSymbol);
    const sourceUrl = `${YAHOO_CHART_BASE}/${encodeURIComponent(nseTicker)}?range=${range}&interval=1d`;

    let liveMeta = null;
    let liveSourceUsed = false;
    let syncWarning = null;
    let benchmarkRecords = [];

    try {
      const [stockPayload, benchPayload] = await Promise.all([
        fetchYahooSeries(nseTicker, range),
        fetchYahooSeries(benchmark, range).catch(() => null),
      ]);

      const parsedStock = parseYahooChartResponse(stockPayload, cleanSymbol);
      liveMeta = parsedStock.meta;

      if (parsedStock.records.length > 0) {
        await upsertMarketDataRecords(parsedStock.records, MarketDataModel);
        liveSourceUsed = true;
      }

      if (benchPayload) {
        const parsedBench = parseYahooChartResponse(benchPayload, benchmark);
        benchmarkRecords = parsedBench.records;
      }
    } catch (err) {
      syncWarning = err.message;
    }

    const storedRecords = await MarketDataModel.find({ symbol: cleanSymbol })
      .sort({ date: -1 })
      .limit(60)
      .lean();

    const orderedRecords = [...storedRecords].reverse();
    const metrics = computeMarketMetrics(orderedRecords, benchmarkRecords);

    return {
      symbol: cleanSymbol,
      yahooTicker: nseTicker,
      benchmark,
      sourceName: liveSourceUsed ? "Yahoo Finance NSE (.NS)" : "MongoDB MarketData Store",
      sourceUrl: liveSourceUsed ? sourceUrl : undefined,
      liveSourceUsed,
      syncWarning,
      meta: liveMeta,
      metrics,
      records: orderedRecords,
    };
  }

  return {
    syncAndGetMarketSnapshot,
  };
}

const defaultProvider = createMarketDataProvider();

module.exports = {
  normalizeNseTicker,
  stripExchangeSuffix,
  upsertMarketDataRecords,
  parseYahooChartResponse,
  computeMarketMetrics,
  createMarketDataProvider,
  ...defaultProvider,
};
