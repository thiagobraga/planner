import type { z } from "zod";
import { AppError } from "./AppError.js";
import type { ValidationError } from "../types/validation.js";

function validationFailed(details: ValidationError[]): AppError {
  return new AppError({ code: "VALIDATION_ERROR", message: "Validation failed", statusCode: 400, details });
}

export function validate(errors: ValidationError[]): void {
  if (errors.length > 0) throw validationFailed(errors);
}

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  throw validationFailed(result.error.issues.map(({ path, message }) => ({ field: path.join("."), message })));
}
