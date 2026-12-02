import { RewardTransaction } from "../models/RewardTransaction.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { claimDailyLoginReward, xpRequiredForNextLevel } from "../services/progressionService.js";

const achievementDefinitions = [
  { key: "first_blood", title: "First Blood", description: "Earn your first elimination.", target: 1, stat: "kills" },
  { key: "first_victory", title: "First Victory", description: "Win your first match.", target: 1, stat: "wins" },
  { key: "kills_10", title: "10 Kills", description: "Earn 10 career eliminations.", target: 10, stat: "kills" },
  { key: "kills_50", title: "50 Kills", description: "Earn 50 career eliminations.", target: 50, stat: "kills" },
  { key: "matches_100", title: "100 Matches", description: "Complete 100 matches.", target: 100, stat: "totalMatches" },
  { key: "unstoppable", title: "Unstoppable", description: "Win a match with 10 eliminations and no deaths.", target: 1, stat: "unstoppable" },
];

export const getProgression = asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth.userId)
    .select("username avatar level xp coins totalMatches wins losses kills deaths achievements")
    .lean();
  if (!user) return res.status(404).json({ error: { message: "Player not found." } });

  const xpForNextLevel = xpRequiredForNextLevel(user.level);
  const xpAtLevelStart = user.level <= 1 ? 0 : xpRequiredForNextLevel(user.level - 1);
  const unlocked = new Map((user.achievements ?? []).map((achievement) => [achievement.key, achievement.unlockedAt]));
  const values = {
    kills: user.kills,
    wins: user.wins,
    totalMatches: user.totalMatches,
    unstoppable: unlocked.has("unstoppable") ? 1 : 0,
  };
  return res.json({
    progression: {
      ...user,
      xpForNextLevel,
      xpRequiredThisLevel: xpForNextLevel ? xpForNextLevel - xpAtLevelStart : 0,
      xpProgress: Math.max(0, user.xp - xpAtLevelStart),
      xpToNextLevel: Math.max(0, xpForNextLevel - user.xp),
      achievements: achievementDefinitions.map((achievement) => ({
        ...achievement,
        progress: Math.min(achievement.target, values[achievement.stat]),
        unlockedAt: unlocked.get(achievement.key) ?? null,
      })),
    },
  });
});

export const listRewardTransactions = asyncHandler(async (req, res) => {
  const { page, limit } = req.validated.query;
  const filter = { userId: req.auth.userId };
  const [transactions, total] = await Promise.all([
    RewardTransaction.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("type reference coins xp description status createdAt")
      .lean(),
    RewardTransaction.countDocuments(filter),
  ]);
  return res.json({
    transactions,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

export const claimDailyReward = asyncHandler(async (req, res) => {
  const dailyReward = await claimDailyLoginReward(req.auth.userId);
  return res.json({ dailyReward });
});
