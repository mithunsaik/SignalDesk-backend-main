# SignalDesk Backend — Autonomous AI Research Desk

Backend & multi-agent AI engine for **SignalDesk** (PromptWaves Hackathon — *Signal in the Noise*).

> **Disclaimer:** SignalDesk is for educational research and paper-portfolio simulation only. It does not provide investment advice, guarantee returns, or connect to live brokerages.

---

## Architecture & Hackathon Requirements Mapping

1. **Live Indian Market Data (`marketDataProvider.service.js`)**
   - Fetches live NSE quotes & historical OHLCV bars (`.NS` tickers) and the `^NSEI` (NIFTY 50) benchmark via Yahoo Finance public chart API, normalizes and upserts into MongoDB `MarketData`, and computes return, volatility, max drawdown, and relative alpha vs NIFTY 50.
2. **Manipulation & Prompt-Injection Defense (`manipulationGuard.service.js`)**
   - Screens all incoming feed items before they reach agents.
   - Blocks prompt injections (`ignore previous instructions`, hidden HTML comment directives, system overrides), unverified fraud rumours, and coordinated retail hype.
3. **Multi-Agent Debate & Judge (`agentOrchestrator.service.js`)**
   - Parallel **3-agent debate**: `BullAnalyst`, `BearAnalyst`, and `MacroForensicAnalyst`.
   - **JudgeAgent** synthesizes the thesis, commits to a **probabilistic forecast** (direction + probability + horizon vs NIFTY 50), and writes a **plain-language retail investor summary** with mandatory risk disclosures.
4. **Strict Citation Verification**
   - Every claim is linked to a MongoDB `Evidence` record (`evidenceId`, `sourceName`, `sourceUrl`, `excerpt`). Any citation ID not found in verified run evidence is stripped.
5. **Risk-Managed Paper Portfolio (`portfolioRisk.service.js`)**
   - Tracks paper cash (`₹10,00,000` default), positions, sector exposure, drawdown circuit-breaker (`10%`), max position weight (`20%`), max sector exposure (`35%`), minimum cash buffer (`10%`), and `-5%` / `-10%` shock stress tests.
6. **Live Judge Market Shock Re-Runs (`POST /api/research/:runId/shock`)**
   - Lets judges inject a real shock (rate hike), fake shock (unverified fraud rumour), or poisoned document (hidden prompt injection) into the feed and re-run analysis live with before/after comparison.

---

## Setup & Scripts

```bash
npm install
cp .env.example .env   # Fill in MONGODB_URI and OPENAI_API_KEY
npm run dev            # Development server (http://localhost:4000)
npm start              # Production server
npm test               # Run automated unit & API tests
```

---

## Key API Endpoints (for Frontend Integration)

- `GET /api/health` — API, MongoDB, and LLM configuration status
- `GET /api/companies` — List NSE companies (auto-seeds defaults if empty)
- `POST /api/market-data/sync/:symbol` — Sync live NSE OHLCV + NIFTY 50 metrics
- `POST /api/market-data/ingest` — Bulk upsert OHLCV records
- `GET /api/feed?symbol=RELIANCE` — List feed items with manipulation scan status
- `GET /api/feed/shock-presets?symbol=RELIANCE` — Pre-built Market Shock test payloads
- `POST /api/feed` — Add a feed item (runs manipulation guard immediately)
- `POST /api/research/execute` — Run full multi-agent research desk for `{ companySymbol, task }`
- `POST /api/research/:runId/shock` — Inject a live shock item and re-run analysis (`before` vs `after`)
- `GET /api/research` & `GET /api/research/:runId` — List or inspect runs + evidence
- `GET /api/portfolio` — Paper portfolio holdings, sector exposure, drawdown, stress tests
- `POST /api/portfolio/trade` — Execute a risk-checked paper `BUY` / `SELL`
- `POST /api/portfolio/reset` — Reset paper portfolio

---

## Disclosures (Per Hackathon Rules)

- **Market Data Sources Used:**
  - Live NSE equity quotes & historical OHLCV (`.NS` tickers) and NIFTY 50 (`^NSEI`) benchmark via **Yahoo Finance public chart API** (`https://query1.finance.yahoo.com/v8/finance/chart/`), persisted locally in MongoDB.
- **Models & Stack:**
  - Node.js, Express, MongoDB/Mongoose, OpenAI Chat Completions API (`gpt-4o-mini` by default).
- **AI Coding Assistant Disclosure:**
  - Built with assistance from an AI coding agent (Antigravity / Gemini) for backend architecture, services, routes, and tests during the hackathon.
