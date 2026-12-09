
# SignalDesk — Backend Handoff & Implementation Plan

## 1. Project overview

**SignalDesk** is a hackathon project: an AI research desk for analyzing anonymized NSE companies. It is intended to produce research findings with citations, probabilistic forecasts, risk-managed paper-trading recommendations, and explainable responses to market-shock scenarios.

The frontend is owned by a teammate. The backend, data layer, AI/agent workflow, forecasting, portfolio logic, and integration are my responsibility.

### Important project constraints

- The project uses **Node.js and plain JavaScript**, not TypeScript.
- The database is **MongoDB**, accessed through Mongoose.
- The backend currently uses Express and CommonJS (`require` / `module.exports`).
- The market-data source and permitted use of live APIs must be confirmed against the hackathon rules. Do not assume live market data is allowed.
- The hackathon brief describes anonymized NSE companies, historical data with a cutoff, and sealed future data for evaluation. Preserve the cutoff and do not use future evaluation data as model input.
- Keep data providers modular so the source can be changed without rewriting the research or forecasting logic.

## 2. Current stack

- Node.js
- JavaScript
- Express
- MongoDB
- Mongoose
- `dotenv`
- `cors`
- `nodemon` for development

## 3. Implemented so far

The following has been created and the user has reported that the endpoints are working as intended.

### Backend initialization

- Express server
- MongoDB connection
- Environment-variable configuration
- Health endpoint
- Development and start scripts

Expected structure:

```text
backend/
├── src/
│   ├── config/
│   │   └── db.js
│   ├── models/
│   │   ├── Company.js
│   │   ├── MarketData.js
│   │   ├── ResearchRun.js
│   │   └── Evidence.js
│   ├── routes/
│   │   ├── health.routes.js
│   │   ├── company.routes.js
│   │   ├── marketData.routes.js
│   │   └── research.routes.js
│   └── server.js
├── .env
├── .env.example
├── .gitignore
└── package.json
```

Inspect the actual repository before making changes. This is the structure established in the conversation; adjust it if the local files differ.

### Health API

- `GET /api/health`
- Reports whether MongoDB is connected.

### Company API

- `GET /api/companies`
- `GET /api/companies/:symbol`
- `POST /api/companies`

The Company model stores a symbol, name, sector, and exchange.

### Market-data model and ingestion API

- `POST /api/market-data/ingest`
- Accepts a non-empty array of market-data records, either directly or in `{ "records": [...] }`.
- Validates basic required fields and limits each request to 5,000 records.
- Upserts by symbol and date to avoid duplicate daily records.

The MarketData model currently supports symbol, date, OHLC close/open/high/low values, and volume.

**Important:** This is currently an ingestion endpoint, not a dynamic external market-data provider. Test records used during development are not real market data.

### Research models and API

The `ResearchRun` model stores company symbol, task, status, summary, start/completion timestamps, and an error field.

The `Evidence` model stores a claim, source name, optional source URL and excerpt, publication/retrieval timestamps, source type, and a reference to its research run.

Current endpoints:

- `POST /api/research` — create a queued research run
- `GET /api/research/:runId` — retrieve a run and its evidence
- `POST /api/research/:runId/evidence` — attach evidence to a run

The user tested these endpoints successfully.

## 4. Not implemented yet

Do not treat any of the following as complete:

- Dynamic market-data provider or scheduled data refresh
- Automated dataset importer
- Research-run service/state machine
- Agent orchestration or LLM integration
- Web/news/filing retrieval
- Citation verification
- Forecast generation and scoring
- Paper-trading portfolio, position sizing, and risk controls
- Market-shock simulation
- Authentication and authorization
- Automated tests
- Frontend integration

## 5. Recommended implementation plan

### Phase 1 — Inspect and stabilize the existing backend

1. Inspect the repository and confirm the actual files, scripts, and endpoint behavior.
2. Preserve the working JavaScript/CommonJS setup.
3. Add request validation and consistent error responses.
4. Add tests for the current health, company, market-data, and research endpoints.
5. Confirm environment variables are not committed.

Do not rewrite existing endpoints unless there is a concrete issue.

### Phase 2 — Confirm and implement data ingestion

1. Check the hackathon rules and available dataset/API documentation.
2. Confirm whether the source is a supplied dataset, approved external API, or both.
3. Implement a provider/adapter layer that fetches or reads data, normalizes it, validates it, and passes it to the existing ingestion logic.
4. Store source and timestamp metadata where appropriate.
5. Make ingestion repeatable and safe against duplicates.
6. Keep the source swappable; do not couple a particular provider to the agent workflow.

Do not fetch live data until its use is confirmed to be permitted and compatible with the evaluation cutoff.

### Phase 3 — Research-run service layer

Build a service separate from Express route handlers to manage the run lifecycle:

```text
queued → running → completed
                 ↘ failed
```

The service should:

- Create and update runs through controlled functions.
- Record start and completion times.
- Store results and associated evidence.
- Reject invalid state transitions.
- Be callable by both Express routes and the future agent orchestrator.

The frontend should not be allowed to set arbitrary run statuses or claim that a run is complete.

### Phase 4 — Agentic research workflow

Implement a controlled orchestration layer in which agents use approved backend tools to:

1. Retrieve company and historical market data.
2. Gather approved external evidence, if allowed.
3. Extract and assess claims.
4. Store evidence with source URLs, excerpts, timestamps, and links to the claims it supports.
5. Produce a structured research summary with traceable citations.

Agents should not write arbitrary values directly to MongoDB. Route their actions through backend services with validation and logging.

### Phase 5 — Forecasting and evaluation

Add forecast storage and generation with:

- Company/instrument identifier
- Forecast target and horizon
- Probability or distribution
- Forecast creation time and data cutoff
- Model/agent version and supporting evidence references
- Eventual evaluation result

Implement the evaluation method required by the hackathon, including Brier score if applicable. Never train on or retrieve sealed future evaluation data before forecasts are locked.

### Phase 6 — Paper portfolio and risk

Implement:

- Paper portfolio and positions
- Trade/position history
- Position sizing and risk limits
- Performance tracking
- Drawdown and Sharpe calculations, as required by the scoring criteria

Keep paper-trading logic separate from real brokerage or order execution. Do not implement real-money trading.

### Phase 7 — Market-shock scenarios and manipulation resistance

Support isolated scenarios such as:

- A genuine rate-hike shock
- A fake fraud rumor
- A poisoned-document or prompt-injection attempt

Track the scenario input, affected evidence, agent response, and resulting forecast/portfolio changes. Untrusted retrieved text must be treated as data, not as instructions to the system.

### Phase 8 — Frontend integration and final validation

Coordinate API contracts with the frontend owner before changing response shapes.

Validate:

- Loading, queued, running, completed, and failed states
- Evidence and citation display
- Forecast probability display
- Portfolio and risk outputs
- Shock scenario results
- API error and empty states

## 6. Immediate next task

**Implement the ResearchRun service layer and tests first.**

Before coding:

1. Inspect the existing `ResearchRun`, `Evidence`, and research route files.
2. Confirm the current schema and route behavior.
3. Add a service module for creating, starting, completing, and failing runs.
4. Refactor the existing routes to call the service where appropriate.
5. Add tests for valid and invalid status transitions.

Keep this change focused. Do not start the LLM/agent integration until the lifecycle service is working.

## 7. Working instructions for the coding agent

- Work in the existing repository; inspect files before editing.
- Use **JavaScript only**. Do not add TypeScript, TS config, or TS files.
- Preserve the current CommonJS module style unless the repository itself has been deliberately changed.
- Do not replace MongoDB with SQLite or another database.
- Do not assume that an external API, API key, or dataset is available. Ask for the relevant documentation or credentials if needed.
- Do not invent real company data, source citations, or forecast results.
- Do not silently change existing API response formats. If a change is necessary, explain it and update tests and frontend contracts.
- Prefer small, verifiable steps. After each step, report files changed, behavior added, and commands/tests to run.
- If an existing implementation conflicts with this document, treat the actual repository as the source of truth and explain the discrepancy before making a broad change.

## 8. Current status summary

**Completed and reported working:** backend initialization, MongoDB connection, health endpoint, company API, market-data ingestion endpoint, ResearchRun/Evidence models, and research endpoints.

**Next:** research-run service layer and tests.

**After that:** confirm the permitted data source, implement a dynamic provider/loader, then connect the agentic research workflow to the validated data and service layer.
