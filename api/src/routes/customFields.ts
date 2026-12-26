import { Router, type Request, type Response, type NextFunction } from "express";

import {
  createCustomField,
  deleteCustomField,
  listCustomFields,
  updateCustomField,
} from "../services/customFieldService.js";

const router: ReturnType<typeof Router> = Router();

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

export default router;
