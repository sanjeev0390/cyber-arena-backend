import { Character } from "../models/Character.js";
import { Inventory } from "../models/Inventory.js";
import { Weapon } from "../models/Weapon.js";
import { User } from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

export const getInventory = asyncHandler(async (req, res) => {
  const [inventory, user] = await Promise.all([
    Inventory.findOne({ userId: req.auth.userId })
      .populate("unlockedCharacters")
      .populate("unlockedWeapons")
      .populate("equippedItems.character")
      .populate("equippedItems.weapon"),
    User.findById(req.auth.userId).select("coins").lean(),
  ]);
  if (!inventory || !user) return res.status(404).json({ error: { message: "Player inventory not found." } });
  return res.json({ inventory, coins: user.coins });
});

export const equipItem = asyncHandler(async (req, res) => {
  const { characterId, weaponId } = req.validated.body;
  const inventory = await Inventory.findOne({ userId: req.auth.userId });
  if (!inventory) return res.status(404).json({ error: { message: "Inventory not found." } });

  const updates = {};
  if (characterId) {
    const unlocked = inventory.unlockedCharacters.some((id) => id.toString() === characterId);
    if (!unlocked || !(await Character.exists({ _id: characterId }))) {
      return res.status(403).json({ error: { message: "That character is not unlocked." } });
    }
    updates["equippedItems.character"] = characterId;
  }
  if (weaponId) {
    const unlocked = inventory.unlockedWeapons.some((id) => id.toString() === weaponId);
    if (!unlocked || !(await Weapon.exists({ _id: weaponId }))) {
      return res.status(403).json({ error: { message: "That weapon is not unlocked." } });
    }
    updates["equippedItems.weapon"] = weaponId;
  }

  const userUpdates = {};
  if (characterId) userUpdates.selectedCharacter = characterId;
  if (weaponId) userUpdates.selectedWeapon = weaponId;
  const [updatedInventory] = await Promise.all([
    Inventory.findOneAndUpdate(
      { userId: req.auth.userId },
      { $set: updates },
      { returnDocument: "after", runValidators: true },
    ).populate("equippedItems.character", "name image")
      .populate("equippedItems.weapon", "name damage"),
    User.findByIdAndUpdate(req.auth.userId, { $set: userUpdates }),
  ]);
  return res.json({ inventory: updatedInventory });
});

export const purchaseItem = asyncHandler(async (req, res) => {
  const { type, itemId } = req.validated.body;
  const itemModel = type === "character" ? Character : Weapon;
  const ownershipField = type === "character" ? "unlockedCharacters" : "unlockedWeapons";
  const item = await itemModel.findById(itemId).select("price");
  if (!item) return res.status(404).json({ error: { message: `${type} not found.` } });

  const alreadyOwned = await Inventory.exists({
    userId: req.auth.userId,
    [ownershipField]: item._id,
  });
  if (alreadyOwned) {
    return res.status(409).json({ error: { message: "That item is already unlocked." } });
  }

  const user = await User.findOneAndUpdate(
    { _id: req.auth.userId, coins: { $gte: item.price } },
    { $inc: { coins: -item.price } },
    { returnDocument: "after", projection: { coins: 1 } },
  );
  if (!user) {
    const accountExists = await User.exists({ _id: req.auth.userId });
    if (!accountExists) return res.status(404).json({ error: { message: "Player not found." } });
    return res.status(400).json({ error: { message: "Not enough coins to unlock this item." } });
  }

  try {
    const updated = await Inventory.updateOne(
      { userId: req.auth.userId, [ownershipField]: { $ne: item._id } },
      { $addToSet: { [ownershipField]: item._id } },
    );
    if (updated.modifiedCount !== 1) {
      await User.updateOne({ _id: req.auth.userId }, { $inc: { coins: item.price } });
      return res.status(409).json({ error: { message: "That item is already unlocked." } });
    }
  } catch (error) {
    await User.updateOne({ _id: req.auth.userId }, { $inc: { coins: item.price } });
    throw error;
  }

  const [inventory] = await Promise.all([
    Inventory.findOne({ userId: req.auth.userId })
      .populate("unlockedCharacters")
      .populate("unlockedWeapons")
      .populate("equippedItems.character")
      .populate("equippedItems.weapon"),
  ]);
  return res.status(201).json({ inventory, coins: user.coins });
});
