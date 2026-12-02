import { Match } from "../models/Match.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

export const getMatchHistory = asyncHandler(async (req, res) => {
  const { page, limit } = req.validated.query;
  const filter = { "players.userId": req.auth.userId };
  const [matches, total] = await Promise.all([
    Match.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("winner", "username avatar")
      .populate("players.userId", "username avatar")
      .lean(),
    Match.countDocuments(filter),
  ]);
  return res.json({
    matches,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

export const recordMatch = async (result) => {
  const match = await Match.create(result);
  return match;
};
