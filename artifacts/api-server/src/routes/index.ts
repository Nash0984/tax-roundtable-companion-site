import { Router, type IRouter } from "express";
import assistantRouter from "./assistant";
import calendarRouter from "./calendar";
import errataRouter from "./errata";
import healthRouter from "./health";
import searchRouter from "./search";
import siteContentRouter, { createSiteSettingsRouter } from "./site-content";
import toolsRouter from "./tools";

const router: IRouter = Router();

router.use(healthRouter);
router.use(searchRouter);
router.use(errataRouter);
router.use(toolsRouter);
router.use(siteContentRouter);
router.use(createSiteSettingsRouter());
router.use(calendarRouter);
router.use(assistantRouter);

export default router;
