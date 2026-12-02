import mongoose from "mongoose";
import { ChatMessage } from "../models/ChatMessage.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { areFriends } from "../services/friendshipService.js";

export const getChatHistory = asyncHandler(async (req, res) => {
  const { scope, targetUserId, page, limit } = req.validated.query;
  let filter;
  if (scope === "global") {
    filter = { scope: "global", conversationKey: "global" };
  } else {
    if (!mongoose.isValidObjectId(targetUserId) || targetUserId === req.auth.userId ||
        !(await areFriends(req.auth.userId, targetUserId))) {
      return res.status(403).json({ error: { message: "Private chat history is available to accepted friends only." } });
    }
    const conversationKey = [req.auth.userId, targetUserId].sort().join(":");
    filter = { scope: "direct", conversationKey };
  }
  const [messages, total] = await Promise.all([
    ChatMessage.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("sender", "username avatar")
      .lean(),
    ChatMessage.countDocuments(filter),
  ]);
  return res.json({
    messages: messages.reverse(),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
