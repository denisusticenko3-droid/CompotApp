import { Router, type IRouter } from "express";
import healthRouter from "./health";
import chatRouter from "./chat";
import profileRouter from "./profile";
import friendsRouter from "./friends";

const router: IRouter = Router();

router.use(healthRouter);
router.use(chatRouter);
router.use(profileRouter);
router.use(friendsRouter);

export default router;
