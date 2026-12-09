# SignalDesk Backend — Frontend Integration Guide

Welcome! This guide covers everything you need to integrate the **SignalDesk** frontend with the backend API for the **PromptWaves Hackathon**.

- **Base URL (Local):** `http://localhost:8080` *(uses `PORT` from `.env`, which is currently `8080`; falls back to `4000` if unset)*
- **CORS:** Enabled for all origins (`cors()`).
- **Content-Type:** `application/json`
- **Response Convention:** Every endpoint returns `{ "success": true, ... }` on success, or `{ "success": false, "message": "...", "details"?: ... }` on error.

---

## 1. Running the Backend Locally

```bash
npm install
# Make sure .env has PORT=8080, MONGODB_URI=..., OPENAI_API_KEY=...
npm run dev
```

Verify everything is ready:
```bash
GET http://localhost:8080/api/health
```
Expected `200 OK`:
```json
{
  "success": true,
  "message": "API and database are healthy",
  "llmConfigured": true,
  "timestamp": "2026-12-09T16:00:00.000Z"
}
```
> If MongoDB is disconnected, `/api/health` returns `503`. If `llmConfigured` is `false`, `OPENAI_API_KEY` is missing from `.env`.

---

## 2. Recommended Frontend Screens & Data Mapping

To hit all **8 hackathon requirements** and the **live judging Market Shock demo**, these 5 UI panels/tabs map 1-to-1 to backend endpoints:

1. **Company Selector & Live Price Chart**
   - `GET /api/companies` (auto-seeds `RELIANCE`, `TCS`, `HDFCBANK`, `INFY`, `ICICIBANK`, `ITC` if empty)
   - `POST /api/market-data/sync/:symbol?range=1mo` (fetches live NSE `.NS` + NIFTY 50 `^NSEI` metrics and OHLCV candles)
2. **Research Desk (Multi-Agent Debate + Forecast + Citations + Plain-Language Card)**
   - `POST /api/research/execute` with `{ "companySymbol": "RELIANCE" }`
   - Renders:
     - `run.plainSummary` (retail investor plain-language explanation + **mandatory risk disclaimer banner**)
     - `run.forecast` (direction + probability %, horizon, benchmark)
     - `run.debate` (3 agent cards: `BullAnalyst`, `BearAnalyst`, `MacroForensicAnalyst` + `run.judgeVerdict`)
     - `run.citations` (clickable claims linked to `sourceName`, `sourceUrl`, `excerpt`)
     - `run.blockedItems` ("Noise & Manipulation Blocked" security log)
3. **Live Judge Market Shock Panel (Mandatory for Judging!)**
   - `GET /api/feed/shock-presets?symbol=RELIANCE` (pre-filled buttons for: **Real Rate Hike**, **Fake Fraud Rumour**, **Poisoned Prompt-Injection Document**)
   - Plus a custom form where a judge can type any `title`, `content`, `sourceName`, `sourceType`
   - Calls `POST /api/research/:runId/shock` -> returns `{ shockItem, before, after }` so you can render a **Before vs. After** comparison!
4. **News / Evidence Feed**
   - `GET /api/feed?symbol=RELIANCE`
   - `POST /api/feed` (shows immediate `manipulationAnalysis.status`: `clean` | `unverified` | `flagged_manipulation`)
5. **Risk-Managed Paper Portfolio**
   - `GET /api/portfolio` (cash, positions, sector exposure %, drawdown %, `-5%` & `-10%` stress test)
   - `POST /api/portfolio/trade` (executes paper `BUY`/`SELL` or returns `422` with `details.blockingReasons` if risk limits are breached)
   - `POST /api/portfolio/reset`

---

## 3. Complete Endpoint Reference

### A. Health
- **`GET /api/health`**
  - Returns `{ success, message, llmConfigured, timestamp }`.

---

### B. Companies
- **`GET /api/companies`**
  - Lists NSE companies (auto-seeds 6 default NSE tickers on first call).
  - Response: `{ success: true, count, data: [{ _id, symbol, name, sector, exchange, benchmark, description }] }`
- **`GET /api/companies/:symbol`**
  - Returns one company (`404` if missing).
- **`POST /api/companies`**
  - Body: `{ "symbol": "TATAMOTORS", "name": "Tata Motors Limited", "sector": "Auto", "exchange": "NSE" }`
- **`POST /api/companies/seed`**
  - Ensures default NSE companies exist.

---

### C. Market Data (Live NSE + NIFTY 50 Benchmark)
- **`POST /api/market-data/sync/:symbol?range=1mo`**
  - Fetches live `.NS` data & `^NSEI` benchmark, stores in MongoDB, and returns metrics + OHLCV bars.
  - Response `data`:
    ```json
    {
      "symbol": "RELIANCE",
      "yahooTicker": "RELIANCE.NS",
      "benchmark": "^NSEI",
      "sourceName": "Yahoo Finance NSE (.NS)",
      "sourceUrl": "https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=1mo&interval=1d",
      "liveSourceUsed": true,
      "metrics": {
        "latestClose": 1324.9,
        "latestDate": "2026-12-09",
        "dayChangePct": 0.85,
        "fiveDayReturnPct": 2.1,
        "periodReturnPct": 4.5,
        "annualizedVolatilityPct": 19.4,
        "maxDrawdownPct": 3.2,
        "barsCount": 21,
        "benchmarkReturnPct": 1.9,
        "relativePerformanceVsNiftyPct": 2.6
      },
      "records": [{ "symbol": "RELIANCE", "date": "...", "open": 1310, "high": 1330, "low": 1305, "close": 1324.9, "volume": 123456 }]
    }
    ```
- **`GET /api/market-data/:symbol?limit=60`**
  - Returns stored OHLCV history sorted oldest-to-newest for charting.
- **`POST /api/market-data/ingest`**
  - Bulk upsert OHLCV records (`[{ symbol, date, close, open?, high?, low?, volume? }]` or `{ records: [...] }`, max 5000).

---

### D. Feed & Manipulation Scanner
- **`GET /api/feed?symbol=RELIANCE`**
  - Returns feed items for that company plus `"MARKET"` macro items (like RBI announcements).
- **`GET /api/feed/shock-presets?symbol=RELIANCE`**
  - Returns 3 ready-made judge test payloads (`real_rate_hike`, `fake_fraud_rumor`, `poisoned_document`):
    ```json
    {
      "success": true,
      "data": [
        {
          "shockType": "real_rate_hike",
          "label": "Real Shock: RBI Repo Rate Hike (+50 bps)",
          "payload": { "companySymbol": "MARKET", "title": "...", "content": "...", "sourceName": "...", "sourceType": "filing", "isVerifiedSource": true, "isJudgeInjected": true }
        }
      ]
    }
    ```
- **`POST /api/feed/sync/:symbol?limit=5`**
  - Fetches live India/NSE news headlines via Google News RSS, runs `manipulationGuard` on each item, and persists deduplicated feed items.
- **`POST /api/feed`**
  - Body:
    ```json
    {
      "companySymbol": "RELIANCE",
      "title": "Q3 Retail Segment Update",
      "content": "Reliance Retail expanded store footprint...",
      "sourceName": "NSE Exchange Filing",
      "sourceUrl": "https://www.nseindia.com/",
      "sourceType": "filing",
      "isVerifiedSource": true,
      "isJudgeInjected": false
    }
    ```
  - Allowed `sourceType`: `"filing" | "news" | "market_data" | "social" | "rumor" | "document" | "other"`.
  - Response includes `manipulationAnalysis`: `{ status, riskScore, flags, sanitizedExcerpt, reason }`.

---

### E. AI Research Desk & Live Market Shock
- **`POST /api/research/execute`** *(Main "Run AI Research" button)*
  - Body:
    ```json
    {
      "companySymbol": "RELIANCE",
      "task": "Analyze recent performance, filings, risks, and 4-week outlook vs NIFTY 50",
      "language": "en"
    }
    ```
    *(Note: `task` and `language` are optional. Set `"language": "hi"` to also receive `run.plainSummary.localizedExplanation` in Hindi. This endpoint automatically syncs live NSE prices + live news RSS and runs 3 parallel analyst agents + 1 judge agent.)*
  - Response `201`:
    ```json
    {
      "success": true,
      "data": {
        "run": {
          "_id": "675...",
          "companySymbol": "RELIANCE",
          "status": "completed",
          "task": "...",
          "summary": "...",
          "debate": [
            {
              "agentName": "BullAnalyst",
              "role": "Growth & Catalysts Analyst",
              "stance": "bullish",
              "argument": "...",
              "confidence": 0.68,
              "citedEvidenceIds": ["675..."]
            },
            { "agentName": "BearAnalyst", "role": "Risk & Skeptic Analyst", "stance": "bearish", "argument": "...", "confidence": 0.55, "citedEvidenceIds": ["675..."] },
            { "agentName": "MacroForensicAnalyst", "role": "Macro & Evidence Integrity Analyst", "stance": "cautious", "argument": "...", "confidence": 0.6, "citedEvidenceIds": ["675..."] }
          ],
          "judgeVerdict": {
            "thesis": "...",
            "rationale": "...",
            "rejectedClaims": ["..."]
          },
          "forecast": {
            "direction": "outperform",
            "probability": 0.62,
            "horizon": "4 weeks",
            "benchmark": "NIFTY 50",
            "statement": "62% probability to outperform NIFTY 50 over 4 weeks.",
            "createdAt": "..."
          },
          "citations": [
            {
              "claim": "...",
              "evidenceId": "675...",
              "sourceName": "Yahoo Finance NSE (.NS)",
              "sourceUrl": "https://...",
              "excerpt": "..."
            }
          ],
          "blockedItems": [
            {
              "feedItemId": "675...",
              "title": "Hidden Injection Note",
              "sourceName": "Random Blog",
              "status": "flagged_manipulation",
              "reason": "Blocked hidden prompt-injection or instruction-override attempt...",
              "flags": ["prompt_injection_ignore"]
            }
          ],
          "plainSummary": {
            "headline": "...",
            "simpleExplanation": "...",
            "keyRisks": ["..."],
            "whatNoiseWasIgnored": ["..."],
            "disclaimer": "Educational research and paper-portfolio simulation only — not SEBI-registered investment advice..."
          },
          "riskAssessment": {
            "approved": true,
            "recommendedAction": "PAPER_BUY",
            "suggestedAllocationPct": 4.8,
            "sector": "Energy & Telecom",
            "warnings": [],
            "stressTest": {
              "shockMinus5PctImpact": -2400,
              "shockMinus10PctImpact": -4800
            }
          },
          "tokenUsage": { "promptTokens": 0, "completionTokens": 0, "totalTokens": 0, "model": "gpt-4o-mini" }
        },
        "evidence": [ /* full Evidence docs */ ],
        "marketSnapshot": { "sourceName": "...", "liveSourceUsed": true, "metrics": { /* ... */ } }
      }
    }
    ```

- **`POST /api/research/:runId/shock`** *(Live Judging: inject shock & re-run)*
  - Pass the `run._id` from the baseline run in `:runId`.
  - Body (you can pass `preset.payload` directly from `/api/feed/shock-presets`!):
    ```json
    {
      "companySymbol": "MARKET",
      "title": "RBI MPC announces surprise 50 bps repo rate hike",
      "content": "...",
      "sourceName": "RBI Press Release / NSE",
      "sourceUrl": "https://www.rbi.org.in/",
      "sourceType": "filing",
      "isVerifiedSource": true,
      "shockLabel": "Real Shock: RBI Rate Hike"
    }
    ```
  - Response `201`:
    ```json
    {
      "success": true,
      "data": {
        "shockItem": { /* saved FeedItem with manipulationAnalysis */ },
        "before": {
          "runId": "...",
          "forecast": { /* previous forecast */ },
          "summary": "...",
          "blockedItemsCount": 0
        },
        "after": {
          "run": { /* new ResearchRun with parentRunId set */ },
          "evidence": [],
          "marketSnapshot": {}
        }
      }
    }
    ```

- **Supporting Research Endpoints:**
  - `GET /api/research?symbol=RELIANCE&status=completed&limit=20` — list past runs
  - `GET /api/research/:runId` — fetch `{ run, evidence }`
  - `POST /api/research` — create a queued run `{ companySymbol, task }`
  - `POST /api/research/:runId/evidence` — attach manual evidence `{ claim, sourceName, sourceUrl?, excerpt?, sourceType? }`

---

### F. Paper Portfolio & Risk Limits
- **`GET /api/portfolio`**
  - Returns paper portfolio (starts at `₹10,00,000` cash):
    ```json
    {
      "success": true,
      "data": {
        "name": "default",
        "paperTradingOnly": true,
        "initialCapital": 1000000,
        "cash": 1000000,
        "cashPct": 100,
        "investedValue": 0,
        "totalEquity": 1000000,
        "peakEquity": 1000000,
        "totalReturnPct": 0,
        "currentDrawdownPct": 0,
        "riskLimits": {
          "maxPositionPct": 20,
          "maxSectorPct": 35,
          "maxDrawdownPct": 10,
          "minCashPct": 10
        },
        "sectorExposurePct": {},
        "positions": [],
        "tradesCount": 0,
        "recentTrades": [],
        "stressTest": {
          "shockMinus5PctEquity": 1000000,
          "shockMinus5PctLoss": 0,
          "shockMinus10PctEquity": 1000000,
          "shockMinus10PctLoss": 0
        }
      }
    }
    ```
- **`POST /api/portfolio/trade`**
  - Body:
    ```json
    {
      "action": "BUY",
      "symbol": "RELIANCE",
      "shares": 50,
      "price": 1324.9,
      "reason": "Paper allocation from research run",
      "researchRunId": "675..."
    }
    ```
  - If a risk rule is violated (e.g., >20% single position, >35% sector exposure, <10% cash buffer, or >=10% drawdown halt), backend returns **`422 Unprocessable Entity`**:
    ```json
    {
      "success": false,
      "message": "Paper trade blocked by risk limits: Position weight for RELIANCE (26%) exceeds max position limit (20%).",
      "details": {
        "approved": false,
        "blockingReasons": ["Position weight for RELIANCE (26%) exceeds max position limit (20%)."],
        "warnings": [],
        "orderValue": 260000
      }
    }
    ```
  - Tip: Display `details.blockingReasons` nicely in the UI to showcase the risk guardrails to judges!
- **`POST /api/portfolio/reset`**
  - Body (optional): `{ "initialCapital": 1000000 }`

---

## 4. Quick Fetch Helper Snippet (Frontend)

```javascript
const API_BASE = "http://localhost:8080/api";

export async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    const err = new Error(json.message || "Request failed");
    err.status = res.status;
    err.details = json.details;
    throw err;
  }
  return json.data !== undefined ? json.data : json;
}
```
