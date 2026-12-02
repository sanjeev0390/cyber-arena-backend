import mongoose from "mongoose";

const inventorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    unlockedCharacters: [{ type: mongoose.Schema.Types.ObjectId, ref: "Character" }],
    unlockedWeapons: [{ type: mongoose.Schema.Types.ObjectId, ref: "Weapon" }],
    equippedItems: {
      character: { type: mongoose.Schema.Types.ObjectId, ref: "Character", default: null },
      weapon: { type: mongoose.Schema.Types.ObjectId, ref: "Weapon", default: null },
    },
  },
  { timestamps: true },
);

export const Inventory = mongoose.model("Inventory", inventorySchema);
