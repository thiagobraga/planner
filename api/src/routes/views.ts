import { Router, type Request, type Response, type NextFunction } from "express";

import { getInboxView, getCollectionView } from "../services/viewService.js";
import { parseColumnRequest } from "../services/columnViews.js";

const router: ReturnType<typeof Router> = Router();

const viewOptions = (req: Request) => ({
  includeCompleted: req.query.include_completed === "true",
  columns: parseColumnRequest(req.query, ["status", "section", "priority"]),
});

router.get("/inbox", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const view = await getInboxView(req.userId!, new Date(), viewOptions(req));
    res.json(view);
  } catch (err) {
    next(err);
  }
});

router.get("/collection/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const view = await getCollectionView(req.userId!, req.params.id as string, new Date(), viewOptions(req));
    res.json(view);
  } catch (err) {
    next(err);
  }
});

export default router;
