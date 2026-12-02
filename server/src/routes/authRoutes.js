import { Router } from "express";
import rateLimit from "express-rate-limit";
import { login, register } from "../controllers/authController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { User } from "../models/User.js";
import { loginSchema, registerSchema } from "../validation/schemas.js";

const router = Router();
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { message: "Too many authentication attempts. Try again later." } },
});

router.post("/register", authRateLimit, validate({ body: registerSchema }), register);
router.post("/login", authRateLimit, validate({ body: loginSchema }), login);
router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.auth.userId).select(
      "-passwordHash -xp -coins -totalMatches -wins -losses -kills -deaths -email",
    );
    if (!user) return res.status(404).json({ error: { message: "Player not found." } });
    return res.json({ user });
  }),
);

export default router;
