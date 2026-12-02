import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  logger.error({ err: error, method: req.method, url: req.originalUrl }, "Request failed");
  const status =
    Number.isInteger(error.status) ? error.status :
    error.name === "ValidationError" || error.name === "CastError" ? 400 :
    error.code === 11000 ? 409 :
    500;
  const message =
    error.code === 11000
      ? "An account with that username or email already exists."
      : error.name === "ValidationError"
        ? Object.values(error.errors).map((item) => item.message).join(", ")
        : status >= 500 && env.nodeEnv === "production"
          ? "Internal server error"
          : error.message;

  res.status(status).json({
    error: {
      message,
    },
  });
}
