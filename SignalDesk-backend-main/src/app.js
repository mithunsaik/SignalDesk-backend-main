const express = require("express");
const cors = require("cors");
const healthRoutes = require("./routes/health.routes");
const companyRoutes = require("./routes/company.routes");
const marketDataRoutes = require("./routes/marketData.routes");
const feedRoutes = require("./routes/feed.routes");
const researchRoutes = require("./routes/research.routes");
const portfolioRoutes = require("./routes/portfolio.routes");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.use("/api/health", healthRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/market-data", marketDataRoutes);
app.use("/api/feed", feedRoutes);
app.use("/api/research", researchRoutes);
app.use("/api/portfolio", portfolioRoutes);

app.use(errorHandler);

module.exports = app;
