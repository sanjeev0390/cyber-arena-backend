import { Router } from "express";
import { getMatchHistory } from "../controllers/matchController.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { listQuerySchema } from "../validation/schemas.js";

const router = Router();

router.get("/", authenticate, validate({ query: listQuerySchema }), getMatchHistory);

export default router;
