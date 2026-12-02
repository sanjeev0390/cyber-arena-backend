import mongoose from "mongoose";

const matchPlayerSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    kills: { type: Number, required: true, min: 0, default: 0 },
    deaths: { type: Number, required: true, min: 0, default: 0 },
    score: { type: Number, required: true, min: 0, default: 0 },
    team: { type: String, maxlength: 24 },
    xpAwarded: { type: Number, min: 0, default: 0 },
    coinsAwarded: { type: Number, min: 0, default: 0 },
  },
  { _id: false },
);

const matchSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, trim: true, maxlength: 64, index: true },
    rewardKey: { type: String, trim: true, maxlength: 64 },
    mode: { type: String, enum: ["ffa", "tdm"], required: true },
    players: { type: [matchPlayerSchema], required: true, validate: [(players) => players.length > 0, "A match must have players."] },
    winner: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    winningTeam: { type: String, enum: ["blue", "red", null], default: null },
    matchDuration: { type: Number, required: true, min: 0 },
    totalKills: { type: Number, required: true, min: 0, default: 0 },
    endReason: { type: String, enum: ["score", "time", "disconnect"], required: true },
    progressionApplied: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

matchSchema.index({ "players.userId": 1, createdAt: -1 });
matchSchema.index({ rewardKey: 1 }, { unique: true, sparse: true });

export const Match = mongoose.model("Match", matchSchema);
