const socketsByUser = new Map();

export function addUserSocket(userId, socketId) {
  let sockets = socketsByUser.get(userId);
  if (!sockets) {
    sockets = new Set();
    socketsByUser.set(userId, sockets);
  }
  const wasOnline = sockets.size > 0;
  sockets.add(socketId);
  return !wasOnline;
}

export function removeUserSocket(userId, socketId) {
  const sockets = socketsByUser.get(userId);
  if (!sockets) return false;
  sockets.delete(socketId);
  if (sockets.size > 0) return false;
  socketsByUser.delete(userId);
  return true;
}

export function isUserOnline(userId) {
  return (socketsByUser.get(userId.toString())?.size ?? 0) > 0;
}

export function onlineUserIds() {
  return new Set(socketsByUser.keys());
}
