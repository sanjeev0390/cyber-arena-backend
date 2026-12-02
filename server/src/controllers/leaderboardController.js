import { Match } from "../models/Match.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const PAGE_SIZE_MAX = 100;

export const getLeaderboard = asyncHandler(async (req, res) => {
  const { page, limit, period } = req.validated.query;
  const safeLimit = Math.min(limit, PAGE_SIZE_MAX);
  let entries;
  let total;

  if (period === "global") {
    [entries, total] = await Promise.all([
      User.find()
        .select("username avatar level xp wins kills deaths totalMatches")
        .sort({ wins: -1, kills: -1, xp: -1, _id: 1 })
        .skip((page - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      User.countDocuments(),
    ]);
  } else {
    const days = period === "weekly" ? 7 : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const pipeline = [
      { $match: { createdAt: { $gte: since } } },
      { $unwind: "$players" },
      {
        $group: {
          _id: "$players.userId",
          periodKills: { $sum: "$players.kills" },
          matches: { $sum: 1 },
          periodWins: {
            $sum: {
              $cond: [{
                $or: [
                  { $eq: ["$winner", "$players.userId"] },
                  {
                    $and: [
                      { $ne: ["$winningTeam", null] },
                      { $eq: ["$players.team", "$winningTeam"] },
                    ],
                  },
                ],
              }, 1, 0],
            },
          },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
          pipeline: [{ $project: { username: 1, avatar: 1, level: 1, xp: 1, wins: 1, kills: 1, totalMatches: 1 } }],
        },
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          username: "$user.username",
          avatar: "$user.avatar",
          level: "$user.level",
          xp: "$user.xp",
          wins: "$periodWins",
          kills: "$periodKills",
          matches: 1,
          totalWins: "$user.wins",
          totalKills: "$user.kills",
          totalMatches: "$user.totalMatches",
        },
      },
      { $sort: { wins: -1, kills: -1, matches: -1, userId: 1 } },
    ];
    const [pageRows, countRows] = await Promise.all([
      Match.aggregate([
        ...pipeline,
        { $skip: (page - 1) * safeLimit },
        { $limit: safeLimit },
      ]),
      Match.aggregate([...pipeline, { $count: "total" }]),
    ]);
    entries = pageRows;
    total = countRows[0]?.total ?? 0;
  }

  return res.json({
    period,
    entries: entries.map((entry, index) => ({
      ...entry,
      totalWins: entry.totalWins ?? entry.wins,
      totalKills: entry.totalKills ?? entry.kills,
      matches: entry.totalMatches ?? entry.matches,
      rank: (page - 1) * safeLimit + index + 1,
      rating: period === "global" ? entry.xp : entry.wins * 1000 + entry.kills * 10,
    })),
    pagination: { page, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) },
  });
});
