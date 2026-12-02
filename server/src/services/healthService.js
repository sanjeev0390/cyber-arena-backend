import mongoose from "mongoose";

export function getHealthStatus() {
  const database = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  return {
    status: database === "connected" ? "ok" : "degraded",
    database,
    timestamp: new Date().toISOString(),
  };
}
