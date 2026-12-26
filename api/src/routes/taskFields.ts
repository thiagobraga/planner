import { Router, type NextFunction, type Request, type Response } from "express";
import { validateFieldValue, validateValueId } from "../services/customField/validate.js";
import { changeTaskFieldValue, setTaskFields } from "../services/customField/values.js";
import { AppError } from "../utils/AppError.js";

interface FieldCall {
  userId: string;
  params: Record<string, string>;
  body: Record<string, unknown>;
}

const answer = (status: number, change: (call: FieldCall) => Promise<unknown>) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) throw new AppError({ code: "UNAUTHORIZED", message: "Not signed in", statusCode: 401 });
      const params = req.params as Record<string, string>;
      const body = (req.body ?? {}) as Record<string, unknown>;
      res.status(status).json(await change({ userId: req.userId, params, body }));
    } catch (err) {
      next(err);
    }
  };

const router: ReturnType<typeof Router> = Router({ mergeParams: true });

router.post("/", answer(201, ({ userId, params, body }) => {
  const value = { id: validateValueId(body.id), ...validateFieldValue(body) };
  const fieldId = typeof body.fieldId === "string" ? body.fieldId : "";
  return setTaskFields(params.taskId, userId, [{ kind: "add", fieldId, values: [value] }]);
}));

router.patch("/values/:valueId", answer(200, ({ userId, params, body }) =>
  changeTaskFieldValue(params.taskId, userId, params.valueId, validateFieldValue(body))));

router.delete("/values/:valueId", answer(200, ({ userId, params }) =>
  changeTaskFieldValue(params.taskId, userId, params.valueId, null)));

router.put("/:fieldId", answer(200, ({ userId, params, body }) =>
  setTaskFields(params.taskId, userId, [{ kind: "replace", fieldId: params.fieldId, values: [validateFieldValue(body)], onlyIfSingle: true }])));

router.delete("/:fieldId", answer(200, ({ userId, params }) =>
  setTaskFields(params.taskId, userId, [{ kind: "replace", fieldId: params.fieldId, values: [], onlyIfSingle: true }])));

export default router;
