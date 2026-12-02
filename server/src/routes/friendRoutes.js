import { Router } from "express";
import {
  listFriends,
  removeFriendship,
  respondToFriendRequest,
  searchPlayers,
  sendFriendRequest,
} from "../controllers/friendController.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import {
  friendshipIdParamsSchema,
  friendSearchQuerySchema,
  userIdParamsSchema,
} from "../validation/schemas.js";
import { z } from "zod";

const router = Router();
const responseSchema = z.object({ action: z.enum(["accept", "decline"]) }).strict();

router.use(authenticate);
router.get("/", listFriends);
router.get("/search", validate({ query: friendSearchQuerySchema }), searchPlayers);
router.post("/:userId", validate({ params: userIdParamsSchema }), sendFriendRequest);
router.patch(
  "/requests/:friendshipId",
  validate({ params: friendshipIdParamsSchema, body: responseSchema }),
  respondToFriendRequest,
);
router.delete(
  "/:friendshipId",
  validate({ params: friendshipIdParamsSchema }),
  removeFriendship,
);

export default router;
