import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Must be a valid ID.");
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const registerSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(72).refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password must not exceed 72 UTF-8 bytes.",
  ),
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(72).refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password must not exceed 72 UTF-8 bytes.",
  ),
}).strict();

export const profileUpdateSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/).optional(),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
  avatar: z.string().trim().max(2048).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "At least one profile field is required.",
});

export const userIdParamsSchema = z.object({ userId: objectId });
export const friendshipIdParamsSchema = z.object({ friendshipId: objectId });
export const catalogIdParamsSchema = z.object({ id: objectId });
export const listQuerySchema = pageQuery;
export const leaderboardQuerySchema = pageQuery.extend({
  period: z.enum(["global", "weekly", "monthly"]).default("global"),
});
export const chatHistoryQuerySchema = pageQuery.extend({
  scope: z.enum(["global", "direct"]).default("global"),
  targetUserId: objectId.optional(),
});
export const friendSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(24),
});
export const inventoryUpdateSchema = z.object({
  characterId: objectId.optional(),
  weaponId: objectId.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: "Select a character or weapon to equip.",
});
export const inventoryPurchaseSchema = z.object({
  type: z.enum(["character", "weapon"]),
  itemId: objectId,
}).strict();
