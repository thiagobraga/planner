import { Router, type Request, type Response, type NextFunction } from "express";

import {
  createCustomField,
  deleteCustomField,
  listCustomFields,
  updateCustomField,
} from "../services/customFieldService.js";
import { validateFieldValue } from "../services/customField/validate.js";
import { setTaskFields } from "../services/customField/values.js";

const router: ReturnType<typeof Router> = Router();

export const taskFieldRouter: ReturnType<typeof Router> = Router({ mergeParams: true });

router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { collectionId } = req.query;
    res.json(await listCustomFields(req.userId!, collectionId === undefined ? undefined : String(collectionId)));
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.status(201).json(await createCustomField(req.userId!, req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await updateCustomField(req.params.id as string, req.userId!, req.body ?? {}));
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await deleteCustomField(req.params.id as string, req.userId!));
  } catch (err) {
    next(err);
  }
});

taskFieldRouter.put("/:fieldId", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskId, fieldId } = req.params as { taskId: string; fieldId: string };
    res.json(await setTaskFields(taskId, req.userId!, [validateFieldValue(fieldId, req.body ?? {})]));
  } catch (err) {
    next(err);
  }
});

taskFieldRouter.delete("/:fieldId", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskId, fieldId } = req.params as { taskId: string; fieldId: string };
    res.json(await setTaskFields(taskId, req.userId!, [{ fieldId, value: null, url: null }]));
  } catch (err) {
    next(err);
  }
});

export default router;
