import { Router } from "express";
import { getLeaderboard } from "../controllers/leaderboardController.js";
import { validate } from "../middleware/validate.js";
import { leaderboardQuerySchema } from "../validation/schemas.js";

const router = Router();

router.get("/", validate({ query: leaderboardQuerySchema }), getLeaderboard);

export default router;
