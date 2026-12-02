import { Router } from "express";
import {
  getMyProfile,
  getPublicProfile,
  updateProfile,
} from "../controllers/profileController.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { profileUpdateSchema, userIdParamsSchema } from "../validation/schemas.js";

const router = Router();

router.get("/me", authenticate, getMyProfile);
router.patch("/me", authenticate, validate({ body: profileUpdateSchema }), updateProfile);
router.get("/:userId", validate({ params: userIdParamsSchema }), getPublicProfile);

export default router;
