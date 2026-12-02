import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    scope: { type: String, enum: ["global", "direct"], required: true },
    conversationKey: { type: String, required: true, maxlength: 64 },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

chatMessageSchema.index({ conversationKey: 1, createdAt: -1 });
chatMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);
