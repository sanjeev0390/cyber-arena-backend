import { SOCKET_EVENTS } from "../events.js";

export function registerConnectionHandler(io, logger) {
  io.on(SOCKET_EVENTS.CONNECTION, (socket) => {
    logger.info({ socketId: socket.id, userId: socket.data.userId }, "Socket connected");

  });
}
