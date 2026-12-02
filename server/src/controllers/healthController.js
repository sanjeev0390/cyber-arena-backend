import { getHealthStatus } from "../services/healthService.js";

export function getHealth(req, res) {
  const health = getHealthStatus();
  res.status(health.status === "ok" ? 200 : 503).json(health);
}
