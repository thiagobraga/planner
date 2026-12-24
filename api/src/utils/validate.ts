import { AppError } from "./AppError.js";
import type { ValidationError } from "../types/validation.js";

export function validate(errors: ValidationError[]): void {
  if (errors.length > 0) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      statusCode: 400,
      details: errors,
    });
  }
}
