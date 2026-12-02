import { Friendship } from "../models/Friendship.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { isUserOnline } from "../services/presenceService.js";
import { getSocketServer } from "../socket/socketServer.js";
import { SOCKET_EVENTS } from "../socket/events.js";

const userSummary = "username avatar level";

export const listFriends = asyncHandler(async (req, res) => {
  const friendships = await Friendship.find({
    $or: [{ sender: req.auth.userId }, { receiver: req.auth.userId }],
  })
    .sort({ updatedAt: -1 })
    .populate("sender", userSummary)
    .populate("receiver", userSummary)
    .lean();
  return res.json({
    friends: friendships
      .filter((friendship) => friendship.status === "accepted")
      .map((friendship) => ({
        friendshipId: friendship._id,
        user: {
          ...(friendship.sender._id.toString() === req.auth.userId
          ? friendship.receiver
          : friendship.sender),
          online: isUserOnline(friendship.sender._id.toString() === req.auth.userId
            ? friendship.receiver._id
            : friendship.sender._id),
        },
        createdAt: friendship.createdAt,
      })),
    incomingRequests: friendships
      .filter((friendship) =>
        friendship.status === "pending" &&
        friendship.receiver._id.toString() === req.auth.userId,
      )
      .map((friendship) => ({
        friendshipId: friendship._id,
        user: friendship.sender,
        createdAt: friendship.createdAt,
      })),
    outgoingRequests: friendships
      .filter((friendship) =>
        friendship.status === "pending" &&
        friendship.sender._id.toString() === req.auth.userId,
      )
      .map((friendship) => ({
        friendshipId: friendship._id,
        user: friendship.receiver,
        createdAt: friendship.createdAt,
      })),
  });
});

export const searchPlayers = asyncHandler(async (req, res) => {
  const query = req.validated.query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const users = await User.find({
    _id: { $ne: req.auth.userId },
    username: { $regex: query, $options: "i" },
  }).select("_id username avatar level").sort({ username: 1 }).limit(10).lean();
  const friendships = await Friendship.find({
    $or: [
      { sender: req.auth.userId, receiver: { $in: users.map((user) => user._id) } },
      { sender: { $in: users.map((user) => user._id) }, receiver: req.auth.userId },
    ],
  }).select("sender receiver status").lean();
  const statusByUser = new Map();
  for (const friendship of friendships) {
    const friendId = friendship.sender.toString() === req.auth.userId
      ? friendship.receiver.toString()
      : friendship.sender.toString();
    statusByUser.set(friendId, friendship.status);
  }
  return res.json({
    players: users.map((user) => ({
      ...user,
      online: isUserOnline(user._id),
      friendshipStatus: statusByUser.get(user._id.toString()) ?? "none",
    })),
  });
});

export const sendFriendRequest = asyncHandler(async (req, res) => {
  const userId = req.validated.params.userId.toLowerCase();
  if (userId === req.auth.userId) {
    return res.status(400).json({ error: { message: "You cannot add yourself." } });
  }
  if (!(await User.exists({ _id: userId }))) {
    return res.status(404).json({ error: { message: "Player not found." } });
  }

  const existing = await Friendship.findOne({
    $or: [
      { sender: req.auth.userId, receiver: userId },
      { sender: userId, receiver: req.auth.userId },
    ],
  });
  if (existing) {
    return res.status(409).json({
      error: { message: existing.status === "accepted" ? "You are already friends." : "A friend request already exists." },
    });
  }

  let friendship;
  try {
    friendship = await Friendship.create({
      sender: req.auth.userId,
      receiver: userId,
      pairKey: [req.auth.userId, userId].sort().join(":"),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: { message: "A friend request already exists." } });
    }
    throw error;
  }
  getSocketServer()?.to(userId).emit(SOCKET_EVENTS.FRIEND_REQUEST, {
    friendshipId: friendship._id.toString(),
    userId: req.auth.userId,
    username: (await User.findById(req.auth.userId).select("username").lean())?.username ?? "Operator",
  });
  return res.status(201).json({ request: friendship });
});

export const respondToFriendRequest = asyncHandler(async (req, res) => {
  const { friendshipId } = req.validated.params;
  const { action } = req.validated.body;
  const friendship = await Friendship.findOne({
    _id: friendshipId,
    receiver: req.auth.userId,
    status: "pending",
  });
  if (!friendship) {
    return res.status(404).json({ error: { message: "Incoming friend request not found." } });
  }
  if (action === "decline") {
    await friendship.deleteOne();
    getSocketServer()?.to(friendship.sender.toString()).emit(SOCKET_EVENTS.FRIEND_UPDATE, {
      userId: req.auth.userId,
      action: "declined",
    });
    return res.json({ message: "Friend request declined." });
  }
  friendship.status = "accepted";
  await friendship.save();
  getSocketServer()?.to(friendship.sender.toString()).emit(SOCKET_EVENTS.FRIEND_UPDATE, {
    userId: req.auth.userId,
    action: "accepted",
  });
  return res.json({ request: friendship });
});

export const removeFriendship = asyncHandler(async (req, res) => {
  const friendship = await Friendship.findOneAndDelete({
    _id: req.validated.params.friendshipId,
    $or: [{ sender: req.auth.userId }, { receiver: req.auth.userId }],
  });
  if (!friendship) {
    return res.status(404).json({ error: { message: "Friendship not found." } });
  }
  const otherUserId = friendship.sender.toString() === req.auth.userId
    ? friendship.receiver.toString()
    : friendship.sender.toString();
  getSocketServer()?.to(otherUserId).emit(SOCKET_EVENTS.FRIEND_UPDATE, {
    userId: req.auth.userId,
    action: "removed",
  });
  return res.status(204).end();
});
