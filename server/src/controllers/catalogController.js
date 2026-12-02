import { Character } from "../models/Character.js";
import { Weapon } from "../models/Weapon.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

export const listCharacters = asyncHandler(async (req, res) => {
  const characters = await Character.find().sort({ price: 1, name: 1 }).lean();
  return res.json({ characters });
});

export const getCharacter = asyncHandler(async (req, res) => {
  const character = await Character.findById(req.params.id).lean();
  if (!character) return res.status(404).json({ error: { message: "Character not found." } });
  return res.json({ character });
});

export const listWeapons = asyncHandler(async (req, res) => {
  const weapons = await Weapon.find().sort({ price: 1, name: 1 }).lean();
  return res.json({ weapons });
});

export const getWeapon = asyncHandler(async (req, res) => {
  const weapon = await Weapon.findById(req.params.id).lean();
  if (!weapon) return res.status(404).json({ error: { message: "Weapon not found." } });
  return res.json({ weapon });
});
