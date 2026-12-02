import { randomUUID } from "node:crypto";
import { ChatMessage } from "../../models/ChatMessage.js";
import { areFriends } from "../../services/friendshipService.js";
import { addUserSocket, isUserOnline, removeUserSocket } from "../../services/presenceService.js";
import { SOCKET_EVENTS as E } from "../events.js";
import { getInviteableRoom } from "../services/gameRoomService.js";

const CHAT_WINDOW_MS = 10_000;
const CHAT_MAX_MESSAGES = 8;
const MAX_MESSAGE_LENGTH = 500;
const chatTimestampsByUser = new Map();

function reply(ack, value) {
  if (typeof ack === "function") ack(value);
}

function cleanMessage(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, MAX_MESSAGE_LENGTH);
}

function allowChat(userId) {
  const now = Date.now();
  const timestamps = (chatTimestampsByUser.get(userId) ?? []).filter((time) => now - time < CHAT_WINDOW_MS);
  if (timestamps.length >= CHAT_MAX_MESSAGES) {
    chatTimestampsByUser.set(userId, timestamps);
    return false;
  }
  timestamps.push(now);
  chatTimestampsByUser.set(userId, timestamps);
  return true;
}

function conversationKey(first, second) {
  return [first.toString(), second.toString()].sort().join(":");
}

export function registerSocialHandlers(io, logger) {
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [userId, timestamps] of chatTimestampsByUser) {
      const recent = timestamps.filter((time) => now - time < CHAT_WINDOW_MS);
      if (recent.length) chatTimestampsByUser.set(userId, recent);
      else chatTimestampsByUser.delete(userId);
    }
  }, CHAT_WINDOW_MS);
  cleanupTimer.unref?.();

  io.on(E.CONNECTION, (socket) => {
    const userId = socket.data.userId;
    socket.join(userId);
    if (addUserSocket(userId, socket.id)) {
      io.emit(E.PRESENCE_CHANGED, { userId, online: true });
    }

    socket.on(E.CHAT_SEND, async (payload = {}, ack) => {
      try {
        if (!allowChat(userId)) {
          reply(ack, { ok: false, error: "Chat rate limit reached. Wait a moment and try again." });
          return;
        }
        const text = cleanMessage(payload.text);
        if (!text) {
          reply(ack, { ok: false, error: "Enter a message before sending." });
          return;
        }
        const sender = { _id: userId, username: socket.data.username };
        if (payload.scope === "global") {
          const record = await ChatMessage.create({
            scope: "global",
            conversationKey: "global",
            sender: userId,
            text,
          });
          io.emit(E.CHAT_MESSAGE, {
            id: record._id.toString(),
            scope: "global",
            sender,
            text,
            createdAt: record.createdAt,
          });
          reply(ack, { ok: true });
          return;
        }
        if (payload.scope === "direct") {
          const targetUserId = typeof payload.targetUserId === "string" ? payload.targetUserId.toLowerCase() : "";
          if (!/^[a-f\d]{24}$/i.test(targetUserId) || targetUserId === userId ||
              !(await areFriends(userId, targetUserId))) {
            reply(ack, { ok: false, error: "Private messages are available to accepted friends only." });
            return;
          }
          const key = conversationKey(userId, targetUserId);
          const record = await ChatMessage.create({
            scope: "direct",
            conversationKey: key,
            sender: userId,
            recipient: targetUserId,
            text,
          });
          const message = {
            id: record._id.toString(),
            scope: "direct",
            sender,
            recipientId: targetUserId,
            text,
            createdAt: record.createdAt,
          };
          io.to(userId).to(targetUserId).emit(E.CHAT_MESSAGE, message);
          reply(ack, { ok: true });
          return;
        }
        if (payload.scope === "room") {
          const roomId = typeof payload.roomId === "string" ? payload.roomId.trim().toUpperCase() : "";
          const room = getInviteableRoom(roomId, userId, { requireOwner: false });
          if (!room || !socket.rooms.has(roomId)) {
            reply(ack, { ok: false, error: "Join that room before sending room chat." });
            return;
          }
          const message = {
            id: randomUUID(),
            scope: "room",
            sender,
            roomId,
            text,
            createdAt: new Date(),
          };
          io.to(roomId).emit(E.CHAT_MESSAGE, message);
          reply(ack, { ok: true });
          return;
        }
        reply(ack, { ok: false, error: "Choose global, friend, or room chat." });
      } catch (error) {
        logger.error({ err: error, userId }, "Failed to send social message");
        reply(ack, { ok: false, error: "Message could not be sent right now." });
      }
    });

    socket.on(E.FRIEND_INVITE, async (payload = {}, ack) => {
      try {
        const targetUserId = typeof payload.targetUserId === "string" ? payload.targetUserId.toLowerCase() : "";
        if (!/^[a-f\d]{24}$/i.test(targetUserId) || targetUserId === userId ||
            !(await areFriends(userId, targetUserId))) {
          reply(ack, { ok: false, error: "Room invitations can only be sent to accepted friends." });
          return;
        }
        const roomId = typeof payload.roomId === "string" ? payload.roomId.trim().toUpperCase() : "";
        const room = getInviteableRoom(roomId, userId, { requireOwner: true });
        if (!room || !isUserOnline(targetUserId)) {
          reply(ack, { ok: false, error: room
            ? "That friend is currently offline."
            : "Only the owner can invite friends to a waiting room." });
          return;
        }
        io.to(targetUserId).emit(E.ROOM_INVITE, {
          roomId: room.id,
          mode: room.mode,
          owner: socket.data.username,
          isPrivate: room.isPrivate,
        });
        reply(ack, { ok: true });
      } catch (error) {
        logger.error({ err: error, userId }, "Failed to send room invitation");
        reply(ack, { ok: false, error: "Invitation could not be sent right now." });
      }
    });

    socket.on(E.DISCONNECT, () => {
      if (removeUserSocket(userId, socket.id)) {
        io.emit(E.PRESENCE_CHANGED, { userId, online: false });
      }
    });
  });
}
