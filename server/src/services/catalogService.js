import { Character } from "../models/Character.js";
import { Weapon } from "../models/Weapon.js";
import { characterDefaults, weaponDefaults } from "../../../shared/catalogDefaults.js";

export async function seedCatalog() {
  const legacyCharacterNames = new Map([
    ["cyber-ninja", "VIPER"],
    ["shadow", "SHADOW"],
    ["phantom", "PHANTOM"],
    ["titan", "TITAN"],
  ]);
  const legacyWeaponNames = new Map([
    ["assault-rifle", "SPECTRE-9"],
    ["sniper-rifle", "ION BREAKER"],
    ["shotgun", "GHOSTLINE"],
  ]);

  for (const [model, entries, legacyNames] of [
    [Character, characterDefaults, legacyCharacterNames],
    [Weapon, weaponDefaults, legacyWeaponNames],
  ]) {
    for (const entry of entries) {
      const existing = await model.findOne({
        $or: [{ key: entry.key }, { name: legacyNames.get(entry.key) ?? entry.name }],
      }).select("_id key");
      if (existing) {
        if (!existing.key) {
          await model.updateOne({ _id: existing._id }, { $set: entry }, { runValidators: true });
        }
      } else {
        await model.create(entry);
      }
    }
  }
}
