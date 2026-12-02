import mongoose from "mongoose";
import { Match } from "../models/Match.js";
import { RewardTransaction } from "../models/RewardTransaction.js";
import { User } from "../models/User.js";

const MATCH_REWARDS = Object.freeze({
  participationXp: 50,
  killXp: 20,
  winBonusXp: 75,
  participationCoins: 25,
  killCoins: 2,
  winBonusCoins: 50,
});
const DAILY_LOGIN_COINS = 100;
const MAX_LEVEL = 100;

export function xpRequiredForNextLevel(level) {
  return level >= MAX_LEVEL ? 0 : level ** 2 * 100;
}

function levelForXp(xp) {
  return Math.min(MAX_LEVEL, Math.floor(Math.sqrt(xp / 100)) + 1);
}

function achievementKeys({ wins, kills, totalMatches, matchKills, matchDeaths, won }) {
  const keys = [];
  if (kills >= 1) keys.push("first_blood");
  if (wins >= 1) keys.push("first_victory");
  if (kills >= 10) keys.push("kills_10");
  if (kills >= 50) keys.push("kills_50");
  if (totalMatches >= 100) keys.push("matches_100");
  if (won && matchKills >= 10 && matchDeaths === 0) keys.push("unstoppable");
  return keys;
}

function matchPlayerPayout(player, match) {
  const won = match.mode === "tdm"
    ? Boolean(match.winningTeam && player.team === match.winningTeam)
    : player.userId.toString() === match.winner?.toString();
  return {
    userId: player.userId,
    kills: player.kills,
    deaths: player.deaths,
    score: player.score,
    team: player.team,
    won,
    xpAwarded: player.xpAwarded ?? MATCH_REWARDS.participationXp +
      player.kills * MATCH_REWARDS.killXp + (won ? MATCH_REWARDS.winBonusXp : 0),
    coinsAwarded: player.coinsAwarded ?? MATCH_REWARDS.participationCoins +
      player.kills * MATCH_REWARDS.killCoins + (won ? MATCH_REWARDS.winBonusCoins : 0),
  };
}

async function applyMatchProgression(match) {
  if (match.progressionApplied) return;
  const reference = `match:${match.roomId}`;
  const rewardedPlayers = match.players.map((player) => matchPlayerPayout(player, match));
  for (const player of rewardedPlayers) {
    try {
      await RewardTransaction.create({
        userId: player.userId,
        type: "match",
        reference,
        matchId: match._id,
        coins: player.coinsAwarded,
        xp: player.xpAwarded,
        description: `Match rewards · ${match.mode.toUpperCase()}${player.won ? " · Victory" : ""}`,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    const updatedResult = await User.findOneAndUpdate(
      { _id: player.userId, appliedRewardRefs: { $ne: reference } },
      {
        $inc: {
          totalMatches: 1,
          kills: player.kills,
          deaths: player.deaths,
          xp: player.xpAwarded,
          coins: player.coinsAwarded,
          ...(player.won ? { wins: 1 } : { losses: 1 }),
        },
        $addToSet: { appliedRewardRefs: reference },
      },
      { returnDocument: "after", projection: "xp wins kills totalMatches achievements" },
    ).lean();
    const updated = updatedResult ?? await User.findById(player.userId)
      .select("+appliedRewardRefs xp wins kills totalMatches achievements")
      .lean();
    if (!updated) throw new Error(`Could not apply match rewards: player ${player.userId} no longer exists.`);
    await User.updateOne({ _id: player.userId }, { $max: { level: levelForXp(updated.xp) } });

    const earned = achievementKeys({
      wins: updated.wins,
      kills: updated.kills,
      totalMatches: updated.totalMatches,
      matchKills: player.kills,
      matchDeaths: player.deaths,
      won: player.won,
    });
    for (const key of earned) {
      await User.updateOne(
        { _id: player.userId, "achievements.key": { $ne: key } },
        { $push: { achievements: { key, unlockedAt: match.createdAt } } },
      );
    }
    await RewardTransaction.updateOne(
      { userId: player.userId, reference },
      { $set: { status: "credited" } },
    );
  }
  await Match.updateOne({ _id: match._id }, { $set: { progressionApplied: true } });
}

export async function awardMatchProgression({ roomId, mode, players, winner, winningTeam, matchDuration, totalKills, endReason }) {
  let match = await Match.findOne({ rewardKey: roomId });
  let duplicate = Boolean(match);
  if (!match) {
    const rewardedPlayers = players.map((player) => matchPlayerPayout(player, {
      mode, winner, winningTeam,
    }));
    try {
      [match] = await Match.create([{
        roomId,
        rewardKey: roomId,
        mode,
        players: rewardedPlayers.map(({ userId, kills, deaths, score, team, xpAwarded, coinsAwarded }) =>
          ({ userId, kills, deaths, score, team, xpAwarded, coinsAwarded })),
        winner,
        winningTeam,
        matchDuration,
        totalKills,
        endReason,
        progressionApplied: false,
      }]);
    } catch (error) {
      if (error?.code !== 11000) throw error;
      match = await Match.findOne({ rewardKey: roomId });
      if (!match) throw error;
      duplicate = true;
    }
  }
  await applyMatchProgression(match);
  return { duplicate, match: await Match.findById(match._id).lean() };
}

export async function recoverPendingMatchProgression() {
  const failures = [];
  const pending = Match.find({
    rewardKey: { $exists: true },
    progressionApplied: { $ne: true },
  }).cursor();
  for await (const match of pending) {
    try {
      await applyMatchProgression(match);
    } catch (error) {
      failures.push({ roomId: match.roomId, error });
    }
  }
  return failures;
}

export async function claimDailyLoginReward(userId) {
  const today = new Date().toISOString().slice(0, 10);
  const reference = `daily-login:${today}`;
  const normalizedUserId = new mongoose.Types.ObjectId(userId);
  try {
    await RewardTransaction.create({
      userId: normalizedUserId,
      type: "daily_login",
      reference,
      coins: DAILY_LOGIN_COINS,
      xp: 0,
      description: `Daily login reward · ${today}`,
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }

  const user = await User.findOneAndUpdate(
    { _id: normalizedUserId, appliedRewardRefs: { $ne: reference } },
    { $inc: { coins: DAILY_LOGIN_COINS }, $addToSet: { appliedRewardRefs: reference } },
    { returnDocument: "after", projection: "coins" },
  ).lean();
  if (user) {
    await RewardTransaction.updateOne(
      { userId: normalizedUserId, reference },
      { $set: { status: "credited" } },
    );
    return { claimed: true, coinsAwarded: DAILY_LOGIN_COINS, balance: user.coins, date: today };
  }
  const existingUser = await User.findById(userId).select("coins").lean();
  if (!existingUser) throw new Error("Could not apply daily login reward: player no longer exists.");
  await RewardTransaction.updateOne(
    { userId: normalizedUserId, reference },
    { $set: { status: "credited" } },
  );
  return { claimed: false, coinsAwarded: 0, balance: existingUser.coins, date: today };
}
