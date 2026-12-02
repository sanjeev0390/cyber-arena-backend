import { Router } from "express";
import {
  getCharacter,
  getWeapon,
  listCharacters,
  listWeapons,
} from "../controllers/catalogController.js";
import { validate } from "../middleware/validate.js";
import { catalogIdParamsSchema } from "../validation/schemas.js";

const router = Router();

router.get("/characters", listCharacters);
router.get("/characters/:id", validate({ params: catalogIdParamsSchema }), getCharacter);
router.get("/weapons", listWeapons);
router.get("/weapons/:id", validate({ params: catalogIdParamsSchema }), getWeapon);

export default router;
