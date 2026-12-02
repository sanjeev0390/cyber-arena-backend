import { Router } from "express";
import { getChatHistory } from "../controllers/chatController.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { chatHistoryQuerySchema } from "../validation/schemas.js";

const router = Router();

router.use(authenticate);
router.get("/messages", validate({ query: chatHistoryQuerySchema }), getChatHistory);

export default router;
