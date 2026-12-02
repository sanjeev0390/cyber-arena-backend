import mongoose from "mongoose";

const characterSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, required: true, maxlength: 500 },
    health: { type: Number, required: true, min: 1, max: 1000 },
    speed: { type: Number, required: true, min: 1, max: 1000 },
    specialAbility: {
      key: { type: String, enum: ["speed_boost", "shield", "invisibility", "health_recovery", "energy_blast"], required: true },
      name: { type: String, required: true, maxlength: 80 },
      description: { type: String, required: true, maxlength: 240 },
      cooldownSeconds: { type: Number, required: true, min: 1, max: 120 },
      durationSeconds: { type: Number, required: true, min: 0, max: 30 },
      power: { type: Number, required: true, min: 0, max: 1000 },
      radius: { type: Number, required: true, min: 0, max: 1000 },
    },
    appearance: {
      hue: { type: String, required: true, maxlength: 24 },
      primary: { type: String, required: true, match: /^#[\da-f]{6}$/i },
      accent: { type: String, required: true, match: /^#[\da-f]{6}$/i },
      style: { type: String, required: true, maxlength: 24 },
    },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, required: true, maxlength: 2048 },
  },
  { timestamps: true },
);

export const Character = mongoose.model("Character", characterSchema);
