import mongoose from "mongoose";

const rewardTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["match", "daily_login"], required: true },
    reference: { type: String, required: true, trim: true, maxlength: 120 },
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: "Match", default: null },
    coins: { type: Number, required: true, min: 0, default: 0 },
    xp: { type: Number, required: true, min: 0, default: 0 },
    description: { type: String, required: true, maxlength: 200 },
    status: { type: String, enum: ["pending", "credited"], default: "pending", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

rewardTransactionSchema.index({ userId: 1, reference: 1 }, { unique: true });
rewardTransactionSchema.index({ userId: 1, createdAt: -1 });

export const RewardTransaction = mongoose.model("RewardTransaction", rewardTransactionSchema);
