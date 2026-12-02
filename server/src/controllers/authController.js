import { Inventory } from "../models/Inventory.js";
import { User } from "../models/User.js";
import { Character } from "../models/Character.js";
import { Weapon } from "../models/Weapon.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { createAccessToken, hashPassword } from "../services/authService.js";
import { claimDailyLoginReward } from "../services/progressionService.js";

const publicUserFields =
  "username email avatar level xp coins totalMatches wins losses kills deaths selectedCharacter selectedWeapon createdAt";

export const register = asyncHandler(async (req, res) => {
  const { username, email, password } = req.validated.body;
  const [existingEmail, existingUsername] = await Promise.all([
    User.exists({ email }),
    User.exists({ usernameNormalized: username.toLowerCase() }),
  ]);
  if (existingEmail || existingUsername) {
    return res.status(409).json({
      error: { message: "An account with that username or email already exists." },
    });
  }

  const [character, weapon] = await Promise.all([
    Character.findOne({ key: "soldier" }),
    Weapon.findOne({ key: "assault-rifle" }),
  ]);
  if (!character || !weapon) {
    throw new Error("Starter catalog is unavailable.");
  }

  const user = await User.create({
    username,
    email,
    passwordHash: await hashPassword(password),
    selectedCharacter: character._id,
    selectedWeapon: weapon._id,
  });
  try {
    await Inventory.create({
      userId: user._id,
      unlockedCharacters: [character._id],
      unlockedWeapons: [weapon._id],
      equippedItems: { character: character._id, weapon: weapon._id },
    });
  } catch (error) {
    await User.deleteOne({ _id: user._id });
    throw error;
  }

  const safeUser = user.toObject();
  delete safeUser.passwordHash;
  delete safeUser.usernameNormalized;
  return res.status(201).json({
    token: createAccessToken(user._id),
    user: safeUser,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await user.verifyPassword(password))) {
    return res.status(401).json({ error: { message: "Invalid email or password." } });
  }

  const dailyReward = await claimDailyLoginReward(user._id);
  return res.json({
    token: createAccessToken(user._id),
    user: await User.findById(user._id).select(publicUserFields).populate([
      { path: "selectedCharacter", select: "name image" },
      { path: "selectedWeapon", select: "name damage" },
    ]),
    dailyReward,
  });
});
