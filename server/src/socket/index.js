import { Server } from "socket.io";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { User } from "../models/User.js";
import { verifyAccessToken } from "../services/authService.js";
import { registerConnectionHandler } from "./handlers/connectionHandler.js";
import { registerSocialHandlers } from "./handlers/socialHandler.js";
import { registerGameRoomHandlers } from "./services/gameRoomService.js";
import { SOCKET_EVENTS } from "./events.js";
import { setSocketServer } from "./socketServer.js";

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || env.clientOrigins.includes(origin)) return callback(null, true);
        return callback(new Error("Origin is not allowed by Socket.IO CORS."));
      },
      methods: ["GET", "POST"],
    },
    maxHttpBufferSize: 16_384,
    pingTimeout: 20_000,
  });
  setSocketServer(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== "string" || !token) return next(new Error("Authentication required."));
      const payload = verifyAccessToken(token);
      if (typeof payload === "string" || typeof payload.sub !== "string") {
        return next(new Error("Invalid or expired access token."));
      }
      const user = await User.findById(payload.sub).select("_id username").lean();
      if (!user) return next(new Error("Player account not found."));
      socket.data.userId = user._id.toString();
      socket.data.username = user.username;
      return next();
    } catch (error) {
      logger.warn({ err: error }, "Socket authentication failed");
      return next(new Error("Invalid or expired access token."));
    }
  });

  registerConnectionHandler(io, logger);
  registerGameRoomHandlers(io, logger);
  registerSocialHandlers(io, logger);
  io.on(SOCKET_EVENTS.CONNECTION, (socket) => {
    socket.on("error", (error) => logger.error({ err: error, socketId: socket.id }, "Socket error"));
  });
  return io;
}
