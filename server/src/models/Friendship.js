import mongoose from "mongoose";

const friendshipSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    receiver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    pairKey: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["pending", "accepted"],
      default: "pending",
      required: true,
    },
  },
  { timestamps: true },
);

export const Friendship = mongoose.model("Friendship", friendshipSchema);
