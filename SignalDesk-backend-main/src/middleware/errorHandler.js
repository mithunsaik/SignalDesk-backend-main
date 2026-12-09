const AppError = require("../utils/AppError");

/**
 * Centralized Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    const payload = {
      success: false,
      message: err.message,
    };
    if (err.details !== undefined) {
      payload.details = err.details;
    }
    return res.status(err.statusCode).json(payload);
  }

  if (err && err.name === "ValidationError") {
    const errors = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      details: errors,
    });
  }

  if (err && err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: `Invalid ${err.path || "identifier"}`,
    });
  }

  if (err && err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate record already exists",
    });
  }

  console.error("Unhandled error:", err && err.message ? err.message : err);
  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
}

module.exports = errorHandler;
