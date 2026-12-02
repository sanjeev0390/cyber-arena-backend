import mongoose from "mongoose";

const weaponSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    name: { type: String, required: true, unique: true, trim: true },
    type: { type: String, required: true, maxlength: 40 },
    damage: { type: Number, required: true, min: 1, max: 1000 },
    fireRate: { type: Number, required: true, min: 0.1, max: 30 },
    reloadSpeed: { type: Number, required: true, min: 0.1, max: 30 },
    magazineCapacity: { type: Number, required: true, min: 1, max: 200 },
    bulletSpeed: { type: Number, required: true, min: 1, max: 10000 },
    projectilesPerShot: { type: Number, required: true, min: 1, max: 20, default: 1 },
    spreadDegrees: { type: Number, required: true, min: 0, max: 60, default: 0 },
    hue: { type: String, required: true, maxlength: 24 },
    price: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

export const Weapon = mongoose.model("Weapon", weaponSchema);
