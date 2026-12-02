import { createServer } from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectMongo } from "./db/mongoose.js";
import { seedCatalog } from "./services/catalogService.js";
import { recoverPendingMatchProgression } from "./services/progressionService.js";
import { createSocketServer } from "./socket/index.js";

async function startServer() {
  await connectMongo();
  await seedCatalog();
  const reportRecoveryFailures = async () => {
    const failures = await recoverPendingMatchProgression();
    for (const failure of failures) {
      logger.error({ err: failure.error, roomId: failure.roomId }, "Failed to recover match rewards");
    }
  };
  await reportRecoveryFailures();
  let recoveryRunning = false;
  const recoveryTimer = setInterval(async () => {
    if (recoveryRunning) return;
    recoveryRunning = true;
    try {
      await reportRecoveryFailures();
    } catch (error) {
      logger.error({ err: error }, "Failed to scan pending match rewards");
    } finally {
      recoveryRunning = false;
    }
  }, 30_000);
  recoveryTimer.unref?.();

  const httpServer = createServer(createApp());
  const io = createSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    logger.info({ port: env.port }, "CYBER ARENA server listening");
  });

  let isShuttingDown = false;
  const shutdown = (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    clearInterval(recoveryTimer);
    logger.info({ signal }, "Shutting down server");
    io.close(() => {
      mongoose.connection
        .close()
        .then(() => process.exit(0))
        .catch((error) => {
          logger.error({ err: error }, "Failed to close MongoDB connection");
          process.exit(1);
        });
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

startServer().catch((error) => {
  logger.fatal({ err: error }, "Server startup failed");
  process.exitCode = 1;
});
