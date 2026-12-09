# SignalDesk API Reference

Base URL:

```text
http://localhost:4000
```

All POST request bodies use `application/json`.

## POST /api/companies

Create a company.

```bash
curl -X POST http://localhost:4000/api/companies \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "RELIANCE",
    "name": "Reliance Industries Limited",
    "sector": "Energy & Telecom",
    "exchange": "NSE",
    "description": "Diversified energy and telecom company"
  }'
```

## POST /api/companies/seed

Create the default NSE company records.

```bash
curl -X POST http://localhost:4000/api/companies/seed
```

## POST /api/feed

Add a news item, filing, rumour, or document. The manipulation guard scans it before storage.

```bash
curl -X POST http://localhost:4000/api/feed \
  -H "Content-Type: application/json" \
  -d '{
    "companySymbol": "RELIANCE",
    "title": "Reliance announces renewable-energy expansion",
    "content": "Reliance announced an expansion of its renewable-energy operations.",
    "sourceName": "Company Press Release",
    "sourceUrl": "https://example.com/reliance-release",
    "sourceType": "filing",
    "isVerifiedSource": true
  }'
```

## POST /api/research

Create a queued research run.

```bash
curl -X POST http://localhost:4000/api/research \
  -H "Content-Type: application/json" \
  -d '{
    "companySymbol": "RELIANCE",
    "task": "Analyze Reliance versus NIFTY 50"
  }'
```

## POST /api/research/execute

Execute the complete multi-agent research pipeline.

```bash
curl -X POST http://localhost:4000/api/research/execute \
  -H "Content-Type: application/json" \
  -d '{
    "companySymbol": "RELIANCE",
    "task": "Assess Reliance outlook over the next 30 days"
  }'
```

## POST /api/research/:runId/shock

Add a live market shock and rerun a previous research run. Replace `<runId>` with a MongoDB research run ID.

```bash
curl -X POST http://localhost:4000/api/research/<runId>/shock \
  -H "Content-Type: application/json" \
  -d '{
    "title": "RBI announces a surprise repo-rate hike",
    "content": "The RBI increased the repo rate by 50 basis points.",
    "sourceName": "RBI Press Release",
    "sourceUrl": "https://www.rbi.org.in/",
    "sourceType": "filing",
    "isVerifiedSource": true,
    "shockLabel": "Real rate hike",
    "task": "Reevaluate Reliance after the rate hike"
  }'
```

## POST /api/research/:runId/evidence

Attach supporting evidence to a research run.

```bash
curl -X POST http://localhost:4000/api/research/<runId>/evidence \
  -H "Content-Type: application/json" \
  -d '{
    "claim": "RBI raised interest rates",
    "sourceName": "RBI",
    "sourceUrl": "https://www.rbi.org.in/",
    "excerpt": "The Monetary Policy Committee raised the repo rate.",
    "sourceType": "filing",
    "trustStatus": "verified"
  }'
```

## POST /api/market-data/sync/:symbol

Fetch live NSE OHLCV data and the NIFTY 50 benchmark, then store it in MongoDB.

```bash
curl -X POST "http://localhost:4000/api/market-data/sync/RELIANCE?range=1mo"
```

Supported ranges include values accepted by the Yahoo Finance chart endpoint, such as `1mo`, `3mo`, `6mo`, `1y`, `2y`, and `5y`.

## POST /api/market-data/ingest

Bulk ingest normalized market data records. A maximum of 5000 records is accepted per request.

```bash
curl -X POST http://localhost:4000/api/market-data/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "records": [
      {
        "symbol": "RELIANCE",
        "date": "2026-12-09",
        "open": 1450,
        "high": 1475,
        "low": 1440,
        "close": 1468,
        "volume": 1250000
      }
    ]
  }'
```

## POST /api/portfolio/trade

Execute a risk-checked paper BUY or SELL trade.

```bash
curl -X POST http://localhost:4000/api/portfolio/trade \
  -H "Content-Type: application/json" \
  -d '{
    "action": "BUY",
    "symbol": "RELIANCE",
    "sector": "Energy & Telecom",
    "shares": 10,
    "price": 1468,
    "reason": "Research outlook supports a paper position",
    "portfolioName": "default"
  }'
```

## POST /api/portfolio/reset

Reset a paper portfolio to initial capital.

```bash
curl -X POST http://localhost:4000/api/portfolio/reset \
  -H "Content-Type: application/json" \
  -d '{
    "name": "default",
    "initialCapital": 1000000
  }'
```

# External APIs Used

| API | URL | Purpose |
|---|---|---|
| Yahoo Finance Chart API | `https://query1.finance.yahoo.com/v8/finance/chart` | Live NSE OHLCV prices and NIFTY 50 benchmark data |
| OpenAI Chat Completions API | `https://api.openai.com/v1/chat/completions` | Bull, bear, macro, and judge AI JSON responses |
| MongoDB | Configured through `MONGODB_URI` | Persistent application data |

## OpenAI Request Example

The backend sends requests to OpenAI in this shape:

```json
{
  "model": "gpt-4o-mini",
  "temperature": 0.2,
  "max_tokens": 900,
  "response_format": {
    "type": "json_object"
  },
  "messages": [
    {
      "role": "system",
      "content": "Act as a financial research analyst."
    },
    {
      "role": "user",
      "content": "Analyze RELIANCE for the next 30 days."
    }
  ]
}
```

# GET APIs

- `GET /api/health`
- `GET /api/companies`
- `GET /api/companies/:symbol`
- `GET /api/feed?symbol=RELIANCE`
- `GET /api/feed/shock-presets?symbol=RELIANCE`
- `GET /api/research`
- `GET /api/research/:runId`
- `GET /api/market-data/:symbol?limit=60`
- `GET /api/portfolio?name=default`
