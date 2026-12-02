import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { DEFAULT_AVATAR } from "../services/avatar.js";

const achievementSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    unlockedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      match: /^[a-zA-Z0-9_]+$/,
    },
    usernameNormalized: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatar: { type: String, default: DEFAULT_AVATAR, maxlength: 2048 },
    level: { type: Number, default: 1, min: 1 },
    xp: { type: Number, default: 0, min: 0 },
    coins: { type: Number, default: 250, min: 0 },
    totalMatches: { type: Number, default: 0, min: 0 },
    wins: { type: Number, default: 0, min: 0 },
    losses: { type: Number, default: 0, min: 0 },
    kills: { type: Number, default: 0, min: 0 },
    deaths: { type: Number, default: 0, min: 0 },
    achievements: { type: [achievementSchema], default: [] },
    appliedRewardRefs: { type: [String], default: [], select: false },
    selectedCharacter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Character",
      default: null,
    },
    selectedWeapon: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Weapon",
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: true } },
);

userSchema.index({ wins: -1, kills: -1, xp: -1, _id: 1 });
userSchema.index({ xp: -1, wins: -1, kills: -1, _id: 1 });

userSchema.methods.verifyPassword = function verifyPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.pre("validate", function normalizeUsername() {
  if (this.username) this.usernameNormalized = this.username.toLowerCase();
});

export const User = mongoose.model("User", userSchema);
