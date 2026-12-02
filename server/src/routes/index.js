import { Router } from "express";
import authRoutes from "./authRoutes.js";
import catalogRoutes from "./catalogRoutes.js";
import chatRoutes from "./chatRoutes.js";
import friendRoutes from "./friendRoutes.js";
import healthRoutes from "./healthRoutes.js";
import inventoryRoutes from "./inventoryRoutes.js";
import leaderboardRoutes from "./leaderboardRoutes.js";
import matchRoutes from "./matchRoutes.js";
import profileRoutes from "./profileRoutes.js";
import progressionRoutes from "./progressionRoutes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/profile", profileRoutes);
router.use(catalogRoutes);
router.use("/inventory", inventoryRoutes);
router.use("/matches", matchRoutes);
router.use("/leaderboard", leaderboardRoutes);
router.use("/friends", friendRoutes);
router.use("/chat", chatRoutes);
router.use("/progression", progressionRoutes);

export default router;
