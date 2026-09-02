import { Router } from "express";
import { listHandler, getHandler } from "../controllers/vendor.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const vendorRouter = Router();
vendorRouter.use(authenticate);
vendorRouter.get("/", listHandler);
vendorRouter.get("/:id", getHandler);
