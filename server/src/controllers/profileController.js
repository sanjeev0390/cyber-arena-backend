import { User } from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const publicProfileFields =
  "username avatar level xp totalMatches wins losses kills deaths selectedCharacter selectedWeapon createdAt";

export const getMyProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth.userId)
    .select("-passwordHash")
    .populate([
      { path: "selectedCharacter", select: "name description image" },
      { path: "selectedWeapon", select: "name damage fireRate reloadSpeed" },
    ]);
  if (!user) return res.status(404).json({ error: { message: "Player not found." } });
  return res.json({ user });
});

export const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId)
    .select(publicProfileFields)
    .populate([
      { path: "selectedCharacter", select: "name image" },
      { path: "selectedWeapon", select: "name" },
    ]);
  if (!user) return res.status(404).json({ error: { message: "Player not found." } });
  return res.json({ user });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const updates = req.validated.body;
  if (updates.email) {
    const emailInUse = await User.exists({
      email: updates.email,
      _id: { $ne: req.auth.userId },
    });
    if (emailInUse) {
      return res.status(409).json({ error: { message: "That email is already in use." } });
    }
  }
  if (updates.username) {
    const usernameInUse = await User.exists({
      usernameNormalized: updates.username.toLowerCase(),
      _id: { $ne: req.auth.userId },
    });
    if (usernameInUse) {
      return res.status(409).json({ error: { message: "That username is already in use." } });
    }
    if (updates.username) updates.usernameNormalized = updates.username.toLowerCase();
  }
  const user = await User.findByIdAndUpdate(
    req.auth.userId,
    { $set: updates },
    { returnDocument: "after", runValidators: true, select: "-passwordHash" },
  );
  if (!user) return res.status(404).json({ error: { message: "Player not found." } });
  return res.json({ user });
});
