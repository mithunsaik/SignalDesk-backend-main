const PaperPortfolio = require("../models/PaperPortfolio");
const Company = require("../models/Company");
const AppError = require("../utils/AppError");

function round2(value) {
  return Number(Number(value || 0).toFixed(2));
}

/**
 * Compute full portfolio valuation, weights, sector exposure, drawdown, and shock stress tests.
 */
function computePortfolioSnapshot(portfolioDoc) {
  const doc = portfolioDoc.toObject ? portfolioDoc.toObject() : portfolioDoc;
  const positions = (doc.positions || []).map((pos) => {
    const marketValue = round2(pos.shares * pos.currentPrice);
    const costBasis = round2(pos.shares * pos.avgPrice);
    const unrealizedPnl = round2(marketValue - costBasis);
    return {
      ...pos,
      marketValue,
      costBasis,
      unrealizedPnl,
    };
  });

  const investedValue = round2(positions.reduce((acc, p) => acc + p.marketValue, 0));
  const totalEquity = round2((doc.cash || 0) + investedValue);
  const peakEquity = Math.max(doc.peakEquity || doc.initialCapital || totalEquity, totalEquity);
  const currentDrawdownPct =
    peakEquity > 0 ? round2(((peakEquity - totalEquity) / peakEquity) * 100) : 0;

  const sectorExposureMap = {};
  const enrichedPositions = positions.map((pos) => {
    const weightPct = totalEquity > 0 ? round2((pos.marketValue / totalEquity) * 100) : 0;
    sectorExposureMap[pos.sector] = round2((sectorExposureMap[pos.sector] || 0) + weightPct);
    return { ...pos, weightPct };
  });

  const cashPct = totalEquity > 0 ? round2(((doc.cash || 0) / totalEquity) * 100) : 100;

  // Stress tests assuming an equity market shock on invested positions
  const shockMinus5Loss = round2(investedValue * 0.05);
  const shockMinus10Loss = round2(investedValue * 0.1);

  return {
    name: doc.name,
    paperTradingOnly: true,
    initialCapital: doc.initialCapital,
    cash: round2(doc.cash),
    cashPct,
    investedValue,
    totalEquity,
    peakEquity: round2(peakEquity),
    totalReturnPct:
      doc.initialCapital > 0
        ? round2(((totalEquity - doc.initialCapital) / doc.initialCapital) * 100)
        : 0,
    currentDrawdownPct,
    riskLimits: doc.riskLimits,
    sectorExposurePct: sectorExposureMap,
    positions: enrichedPositions,
    tradesCount: (doc.trades || []).length,
    recentTrades: [...(doc.trades || [])].slice(-20).reverse(),
    stressTest: {
      shockMinus5PctEquity: round2(totalEquity - shockMinus5Loss),
      shockMinus5PctLoss: shockMinus5Loss,
      shockMinus10PctEquity: round2(totalEquity - shockMinus10Loss),
      shockMinus10PctLoss: shockMinus10Loss,
    },
  };
}

/**
 * Evaluate a proposed allocation or BUY/SELL paper order against portfolio risk limits.
 */
function evaluateTradeRisk(portfolioDoc, { action, symbol, sector, shares, price }) {
  const snapshot = computePortfolioSnapshot(portfolioDoc);
  const limits = snapshot.riskLimits || {
    maxPositionPct: 20,
    maxSectorPct: 35,
    maxDrawdownPct: 10,
    minCashPct: 10,
  };

  const upperSymbol = String(symbol || "").trim().toUpperCase();
  const cleanSector = String(sector || "General").trim();
  const orderValue = round2(shares * price);
  const warnings = [];
  const blockingReasons = [];

  if (snapshot.currentDrawdownPct >= limits.maxDrawdownPct && action === "BUY") {
    blockingReasons.push(
      `Portfolio drawdown (${snapshot.currentDrawdownPct}%) reached max limit (${limits.maxDrawdownPct}%); new BUY orders paused.`
    );
  }

  if (action === "BUY") {
    if (orderValue > snapshot.cash) {
      blockingReasons.push(
        `Insufficient paper cash (need ₹${orderValue}, available ₹${snapshot.cash}).`
      );
    }

    const postCashPct =
      snapshot.totalEquity > 0
        ? round2(((snapshot.cash - orderValue) / snapshot.totalEquity) * 100)
        : 0;
    if (postCashPct < limits.minCashPct) {
      blockingReasons.push(
        `Post-trade cash (${postCashPct}%) would breach minimum cash buffer (${limits.minCashPct}%).`
      );
    }

    const existingPos = snapshot.positions.find((p) => p.symbol === upperSymbol);
    const newPosValue = round2((existingPos ? existingPos.marketValue : 0) + orderValue);
    const newPosPct =
      snapshot.totalEquity > 0 ? round2((newPosValue / snapshot.totalEquity) * 100) : 0;

    if (newPosPct > limits.maxPositionPct) {
      blockingReasons.push(
        `Position weight for ${upperSymbol} (${newPosPct}%) exceeds max position limit (${limits.maxPositionPct}%).`
      );
    } else if (newPosPct > limits.maxPositionPct * 0.8) {
      warnings.push(
        `Position weight for ${upperSymbol} (${newPosPct}%) is nearing max limit (${limits.maxPositionPct}%).`
      );
    }

    const existingSectorPct = snapshot.sectorExposurePct[cleanSector] || 0;
    const addedPct =
      snapshot.totalEquity > 0 ? round2((orderValue / snapshot.totalEquity) * 100) : 0;
    const newSectorPct = round2(existingSectorPct + addedPct);

    if (newSectorPct > limits.maxSectorPct) {
      blockingReasons.push(
        `Sector exposure for ${cleanSector} (${newSectorPct}%) exceeds max sector limit (${limits.maxSectorPct}%).`
      );
    }
  } else if (action === "SELL") {
    const existingPos = snapshot.positions.find((p) => p.symbol === upperSymbol);
    if (!existingPos || existingPos.shares < shares) {
      blockingReasons.push(
        `Cannot sell ${shares} shares of ${upperSymbol}; held shares: ${existingPos ? existingPos.shares : 0}.`
      );
    }
  }

  const shockMinus5PctImpact = round2(-(orderValue * 0.05));
  const shockMinus10PctImpact = round2(-(orderValue * 0.1));

  return {
    approved: blockingReasons.length === 0,
    blockingReasons,
    warnings,
    orderValue,
    stressTest: {
      shockMinus5PctImpact,
      shockMinus10PctImpact,
    },
  };
}

function createPortfolioRiskService({
  PaperPortfolioModel = PaperPortfolio,
  CompanyModel = Company,
} = {}) {
  async function getOrCreatePortfolio(name = "default") {
    let portfolio = await PaperPortfolioModel.findOne({ name });
    if (!portfolio) {
      portfolio = await PaperPortfolioModel.create({ name });
    }
    return portfolio;
  }

  async function getPortfolioSummary(name = "default") {
    const portfolio = await getOrCreatePortfolio(name);
    return computePortfolioSnapshot(portfolio);
  }

  /**
   * Compute a risk-managed allocation suggestion for a research run without mutating portfolio cash.
   */
  async function assessRunRecommendation({
    symbol,
    forecast,
    annualizedVolatilityPct = 25,
    latestPrice = 1000,
    portfolioName = "default",
  }) {
    const portfolio = await getOrCreatePortfolio(portfolioName);
    const company = await CompanyModel.findOne({ symbol: String(symbol).toUpperCase() }).lean();
    const sector = company?.sector || "NSE Equity";
    const snapshot = computePortfolioSnapshot(portfolio);
    const limits = snapshot.riskLimits;

    const prob = Number(forecast?.probability ?? 0.5);
    const direction = forecast?.direction || "neutral";

    let recommendedAction = "HOLD / WATCH";
    let rawAllocationPct = 0;

    if (direction === "outperform" && prob >= 0.55) {
      recommendedAction = "PAPER_BUY";
      // Higher confidence + lower volatility -> larger size, capped by position & sector headroom
      const confidenceEdge = (prob - 0.5) * 2; // 0.1 to 0.9
      const volScale = Math.min(1, 25 / Math.max(annualizedVolatilityPct || 25, 10));
      rawAllocationPct = round2(Math.min(limits.maxPositionPct, 20 * confidenceEdge * volScale));
    } else if (direction === "underperform" && prob >= 0.55) {
      recommendedAction = "AVOID / TRIM_PAPER_POSITION";
      rawAllocationPct = 0;
    }

    const existingPos = snapshot.positions.find(
      (p) => p.symbol === String(symbol).toUpperCase()
    );
    const existingPosPct = existingPos ? existingPos.weightPct : 0;
    const existingSectorPct = snapshot.sectorExposurePct[sector] || 0;
    const availableCashPct = Math.max(0, snapshot.cashPct - limits.minCashPct);

    const posHeadroom = Math.max(0, limits.maxPositionPct - existingPosPct);
    const sectorHeadroom = Math.max(0, limits.maxSectorPct - existingSectorPct);
    const cappedAllocationPct = round2(
      Math.max(0, Math.min(rawAllocationPct, posHeadroom, sectorHeadroom, availableCashPct))
    );

    const warnings = [];
    let approved = true;

    if (snapshot.currentDrawdownPct >= limits.maxDrawdownPct && recommendedAction === "PAPER_BUY") {
      approved = false;
      warnings.push(
        `Drawdown circuit-breaker active (${snapshot.currentDrawdownPct}% >= ${limits.maxDrawdownPct}%).`
      );
    }
    if (recommendedAction === "PAPER_BUY" && cappedAllocationPct < rawAllocationPct) {
      warnings.push(
        `Allocation capped from ${rawAllocationPct}% to ${cappedAllocationPct}% by position/sector/cash limits.`
      );
    }
    if (annualizedVolatilityPct > 35) {
      warnings.push(
        `Elevated volatility (${annualizedVolatilityPct}% annualized); position sized conservatively.`
      );
    }

    const simulatedOrderValue =
      latestPrice > 0 ? round2((snapshot.totalEquity * cappedAllocationPct) / 100) : 0;

    return {
      approved,
      recommendedAction,
      suggestedAllocationPct: approved ? cappedAllocationPct : 0,
      sector,
      warnings,
      stressTest: {
        shockMinus5PctImpact: round2(-(simulatedOrderValue * 0.05)),
        shockMinus10PctImpact: round2(-(simulatedOrderValue * 0.1)),
      },
    };
  }

  async function executePaperTrade({
    action,
    symbol,
    sector,
    shares,
    price,
    reason = "",
    researchRunId = undefined,
    portfolioName = "default",
  }) {
    const upperAction = String(action || "").trim().toUpperCase();
    const upperSymbol = String(symbol || "").trim().toUpperCase();
    const numShares = Number(shares);
    const numPrice = Number(price);

    if (!["BUY", "SELL"].includes(upperAction)) {
      throw new AppError("action must be BUY or SELL", 400);
    }
    if (!upperSymbol || !Number.isFinite(numShares) || numShares <= 0 || !Number.isFinite(numPrice) || numPrice <= 0) {
      throw new AppError("Valid symbol, positive shares, and positive price are required", 400);
    }

    const portfolio = await getOrCreatePortfolio(portfolioName);
    const company = await CompanyModel.findOne({ symbol: upperSymbol }).lean();
    const resolvedSector = sector || company?.sector || "NSE Equity";

    const riskCheck = evaluateTradeRisk(portfolio, {
      action: upperAction,
      symbol: upperSymbol,
      sector: resolvedSector,
      shares: numShares,
      price: numPrice,
    });

    if (!riskCheck.approved) {
      throw new AppError(
        `Paper trade blocked by risk limits: ${riskCheck.blockingReasons.join(" ")}`,
        422,
        riskCheck
      );
    }

    const orderValue = riskCheck.orderValue;
    const posIndex = portfolio.positions.findIndex((p) => p.symbol === upperSymbol);

    if (upperAction === "BUY") {
      portfolio.cash = round2(portfolio.cash - orderValue);
      if (posIndex >= 0) {
        const pos = portfolio.positions[posIndex];
        const totalCost = pos.shares * pos.avgPrice + orderValue;
        const totalShares = pos.shares + numShares;
        pos.shares = totalShares;
        pos.avgPrice = round2(totalCost / totalShares);
        pos.currentPrice = numPrice;
      } else {
        portfolio.positions.push({
          symbol: upperSymbol,
          sector: resolvedSector,
          shares: numShares,
          avgPrice: numPrice,
          currentPrice: numPrice,
        });
      }
    } else {
      const pos = portfolio.positions[posIndex];
      portfolio.cash = round2(portfolio.cash + orderValue);
      pos.shares -= numShares;
      pos.currentPrice = numPrice;
      if (pos.shares <= 0) {
        portfolio.positions.splice(posIndex, 1);
      }
    }

    const snapshotAfter = computePortfolioSnapshot(portfolio);
    if (snapshotAfter.totalEquity > portfolio.peakEquity) {
      portfolio.peakEquity = snapshotAfter.totalEquity;
    }

    portfolio.trades.push({
      action: upperAction,
      symbol: upperSymbol,
      sector: resolvedSector,
      shares: numShares,
      price: numPrice,
      value: orderValue,
      reason: reason || `Paper ${upperAction} executed within risk limits`,
      riskChecksPassed: true,
      warnings: riskCheck.warnings,
      researchRunId,
    });

    await portfolio.save();
    return {
      trade: portfolio.trades[portfolio.trades.length - 1],
      riskCheck,
      portfolio: computePortfolioSnapshot(portfolio),
    };
  }

  async function resetPortfolio(name = "default", initialCapital = 1000000) {
    await PaperPortfolioModel.deleteOne({ name });
    const fresh = await PaperPortfolioModel.create({
      name,
      initialCapital,
      cash: initialCapital,
      peakEquity: initialCapital,
    });
    return computePortfolioSnapshot(fresh);
  }

  return {
    getOrCreatePortfolio,
    getPortfolioSummary,
    assessRunRecommendation,
    executePaperTrade,
    resetPortfolio,
  };
}

const defaultPortfolioRiskService = createPortfolioRiskService();

module.exports = {
  computePortfolioSnapshot,
  evaluateTradeRisk,
  createPortfolioRiskService,
  ...defaultPortfolioRiskService,
};
