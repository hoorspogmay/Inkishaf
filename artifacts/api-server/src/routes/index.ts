import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import entitiesRouter from "./entities";
import casesRouter from "./cases";
import analyticsRouter from "./analytics";
import aiRouter from "./ai";
import resolutionRouter from "./resolution";
import intelligenceRouter from "./intelligence";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(entitiesRouter);
router.use(casesRouter);
router.use(analyticsRouter);
router.use(aiRouter);
router.use(resolutionRouter);
router.use(intelligenceRouter);

export default router;
