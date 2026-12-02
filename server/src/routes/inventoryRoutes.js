import { Router } from "express";
import { equipItem, getInventory, purchaseItem } from "../controllers/inventoryController.js";
import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { inventoryPurchaseSchema, inventoryUpdateSchema } from "../validation/schemas.js";

const router = Router();

router.use(authenticate);
router.get("/", getInventory);
router.patch("/equip", validate({ body: inventoryUpdateSchema }), equipItem);
router.post("/purchase", validate({ body: inventoryPurchaseSchema }), purchaseItem);

export default router;
