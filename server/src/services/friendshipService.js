import { Friendship } from "../models/Friendship.js";

export function areFriends(userId, otherUserId) {
  return Friendship.exists({
    status: "accepted",
    $or: [
      { sender: userId, receiver: otherUserId },
      { sender: otherUserId, receiver: userId },
    ],
  });
}
