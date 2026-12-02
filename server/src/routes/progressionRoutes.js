import { Router } from "express";
import {
  claimDailyReward,
  getProgression,
  listRewardTransactions,
} from "../controllers/progressionController.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { listQuerySchema } from "../validation/schemas.js";

const router = Router();

router.use(authenticate);
router.get("/", getProgression);
router.get("/transactions", validate({ query: listQuerySchema }), listRewardTransactions);
router.post("/daily-login", claimDailyReward);

export default router;
