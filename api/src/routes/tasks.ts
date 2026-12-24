import { Router, type Request, type Response, type NextFunction } from "express";
import { createTask, updateTask, completeTask, reopenTask, reorderTask, moveTask, deleteTask, reorganizeTasks } from "../services/taskService.js";
import { getTaskDetail } from "../services/task/detail.js";
import { postponeRecurringTask, previewPostponeDate } from "../services/task/postpone.js";
import { UUID_RE } from "../services/document/schema.js";
import { AppError } from "../utils/AppError.js";
import { validateCreateTask, validateUpdateTask, validateReorderPosition } from "../utils/taskValidation.js";
import type { ReorganizeMove } from "../types/task.js";

const router: ReturnType<typeof Router> = Router();

router.post("/reorganize", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const moves: ReorganizeMove[] = req.body.moves || [];
    const result = await reorganizeTasks(req.userId!, moves);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    validateCreateTask(req.body);
    const task = await createTask(req.userId!, req.body);
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    if (!UUID_RE.test(id)) throw new AppError({ code: "NOT_FOUND", message: "Task not found", statusCode: 404 });
    res.json(await getTaskDetail(id, req.userId!));
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    validateUpdateTask(req.body);
    const task = await updateTask(req.params.id as string, req.userId!, req.body);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/complete", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await completeTask(req.params.id as string, req.userId!);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/reopen", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = await reopenTask(req.params.id as string, req.userId!);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

router.get("/:id/postpone", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    if (!UUID_RE.test(id)) throw new AppError({ code: "NOT_FOUND", message: "Task not found", statusCode: 404 });
    res.json({ dueDate: await previewPostponeDate(id, req.userId!) });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/postpone", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    if (!UUID_RE.test(id)) throw new AppError({ code: "NOT_FOUND", message: "Task not found", statusCode: 404 });
    const dueDate: unknown = req.body?.dueDate;
    if (typeof dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      throw new AppError({ code: "VALIDATION_ERROR", message: "Expected a due date (YYYY-MM-DD)", statusCode: 400 });
    }
    res.json(await postponeRecurringTask(id, req.userId!, dueDate));
  } catch (err) {
    next(err);
  }
});

router.patch("/:id/reorder", async (req: Request, res: Response, next: NextFunction) => {
  try {
    validateReorderPosition(req.body.position);
    const task = await reorderTask(req.params.id as string, req.userId!, req.body.position);
    res.json(task);
  } catch (err) {
    next(err);
  }
});

// Structural move: tree position, list membership and surrounding order, in one
// transaction. `/reorder` above stays for older clients but only shifts a task
// within its existing sibling list.
router.patch("/:id/move", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await moveTask(req.params.id as string, req.userId!, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await deleteTask(req.params.id as string, req.userId!);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
