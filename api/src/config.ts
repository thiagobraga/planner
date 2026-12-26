import { readFileSync } from "node:fs";

const TEST_FALLBACK_URL = `postgres://${process.env.POSTGRES_USER ?? "planner"}:${process.env.POSTGRES_PASSWORD ?? "planner"}@localhost:5432/planner_test`;

function readSecret(name: string, fallback?: string): string {
  const filePath = process.env[`${name}_FILE`];
  if (filePath) {
    try {
      return readFileSync(filePath, "utf8").replace(/\n$/, "");
    } catch (err) {
      throw new Error(
        `Cannot read secret file ${filePath} for ${name}: ${(err as Error).message}`,
        { cause: err },
      );
    }
  }

  const val = process.env[name];
  if (val) return val;

  if (fallback !== undefined) {
    return fallback;
  }

  throw new Error(
    `Missing required environment variable: ${name} (or ${name}_FILE)`,
  );
}

function requireNonPlaceholder(value: string, name: string): void {
  const placeholders = ["change-me", "changeme", "placeholder"];
  const lower = value.toLowerCase();
  for (const p of placeholders) {
    if (lower.includes(p)) {
      throw new Error(
        `Rejected placeholder-like value for ${name}: value contains "${p}"`,
      );
    }
  }
}

function validateProductionMode(): void {
  const nodeEnv = process.env.NODE_ENV || "development";
  if (!["production", "development", "test"].includes(nodeEnv)) {
    throw new Error(
      `NODE_ENV must be one of: production, development, test (got: ${nodeEnv})`,
    );
  }
}

validateProductionMode();

export const NODE_ENV = process.env.NODE_ENV || "development";
export const IS_PRODUCTION = NODE_ENV === "production";

export const DATABASE_URL = (() => {
  const fallback = NODE_ENV === "test" ? TEST_FALLBACK_URL : undefined;
  const url = readSecret("DATABASE_URL", fallback);
  if (IS_PRODUCTION) {
    requireNonPlaceholder(url, "DATABASE_URL");
    if (!url.startsWith("postgres://") && !url.startsWith("postgresql://")) {
      throw new Error("DATABASE_URL must start with postgres:// or postgresql://");
    }
  }
  return url;
})();

export const REDIS_URL = (() => {
  const url = readSecret("REDIS_URL", "redis://localhost:6379");
  if (IS_PRODUCTION) {
    requireNonPlaceholder(url, "REDIS_URL");
    if (!url.startsWith("redis://") && !url.startsWith("rediss://")) {
      throw new Error("REDIS_URL must start with redis:// or rediss://");
    }
  }
  return url;
})();

export const CSRF_SECRET = (() => {
  const fallback = IS_PRODUCTION ? undefined : "a".repeat(32);
  const secret = readSecret("CSRF_SECRET", fallback);
  if (IS_PRODUCTION) {
    requireNonPlaceholder(secret, "CSRF_SECRET");
    if (secret.length < 32) {
      throw new Error("CSRF_SECRET must be at least 32 characters long");
    }
  }
  return secret;
})();

export const CORS_ORIGIN = (() => {
  const origin = readSecret("CORS_ORIGIN", "http://localhost:5173");
  if (IS_PRODUCTION) {
    requireNonPlaceholder(origin, "CORS_ORIGIN");
    try {
      new URL(origin);
    } catch {
      throw new Error(`CORS_ORIGIN is not a valid URL: ${origin}`);
    }
  }
  return origin;
})();

/**
 * Where users and MCP clients reach Planner: the OAuth issuer and the base of
 * the MCP resource URL. The app origin already serves /api, so it is the default.
 */
export const PUBLIC_BASE_URL = new URL(process.env.PUBLIC_BASE_URL || CORS_ORIGIN).origin;

export const MCP_RESOURCE_URL = `${PUBLIC_BASE_URL}/api/v1/mcp`;

export const PORT = process.env.PORT || "4000";

export const SESSION_IDLE_TTL_MINUTES = (() => {
  const raw = process.env.SESSION_IDLE_TTL_MINUTES || "43200";
  const val = parseInt(raw, 10);
  if (isNaN(val) || val < 1) {
    throw new Error("SESSION_IDLE_TTL_MINUTES must be a positive integer");
  }
  return val;
})();

export const SESSION_ABSOLUTE_TTL_HOURS = (() => {
  const raw = process.env.SESSION_ABSOLUTE_TTL_HOURS || "8760";
  const val = parseInt(raw, 10);
  if (isNaN(val) || val < 1) {
    throw new Error("SESSION_ABSOLUTE_TTL_HOURS must be a positive integer");
  }
  return val;
})();

// How stale a session's last_seen_at has to be before a request is worth an
// UPDATE. Every authenticated request slides the idle window; writing on each
// one would mean a write per API call, so the slide is batched to this cadence.
// Must stay far below SESSION_IDLE_TTL_MINUTES or sessions expire between
// slides.
export const SESSION_TOUCH_INTERVAL_SECONDS = (() => {
  const raw = process.env.SESSION_TOUCH_INTERVAL_SECONDS || "300";
  const val = parseInt(raw, 10);
  if (isNaN(val) || val < 1) {
    throw new Error("SESSION_TOUCH_INTERVAL_SECONDS must be a positive integer");
  }
  if (val >= SESSION_IDLE_TTL_MINUTES * 60) {
    throw new Error(
      "SESSION_TOUCH_INTERVAL_SECONDS must be shorter than SESSION_IDLE_TTL_MINUTES",
    );
  }
  return val;
})();

export const DISABLE_RATE_LIMITS_IN_DEV = !process.env.NODE_ENV || process.env.NODE_ENV === "development";

/** MCP calls one API token or OAuth grant may make per minute. */
export const MCP_RATE_LIMIT_PER_MINUTE = Number(process.env.MCP_RATE_LIMIT_PER_MINUTE) || 600;

// Empty means "no provider configured": emailService falls back to logging
// reset links to the console so the flow is testable without credentials.
export const RESEND_API_KEY = readSecret("RESEND_API_KEY", "");

// Must stay on the Resend-verified sending domain (mail.planner.thiagobraga.dev,
// not the bare planner.thiagobraga.dev) or every send is rejected.
export const EMAIL_FROM = readSecret("EMAIL_FROM", "noreply@mail.planner.thiagobraga.dev");

if (IS_PRODUCTION && !RESEND_API_KEY) {
  console.warn(
    "⚠️  RESEND_API_KEY is not set - password reset emails will not be delivered",
  );
}

/**
 * Shared by every Google feature. Both empty turns them off. One alone is a
 * deploy mistake, so it stops startup instead of quietly hiding the feature.
 */
export const GOOGLE_CLIENT = (() => {
  const id = readSecret("GOOGLE_CLIENT_ID", "").trim();
  const secret = readSecret("GOOGLE_CLIENT_SECRET", "").trim();
  if (!id && !secret) return null;
  if (!id || !secret) {
    throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together");
  }
  return { id, secret };
})();

/**
 * Encrypts Google refresh tokens: 32 random bytes in base64. Unlike the client
 * settings, a bad key only turns calendar sync off and never stops the API.
 */
export const GOOGLE_TOKEN_KEY = (() => {
  let problem = "it must be 32 bytes in base64 (openssl rand -base64 32)";
  try {
    const raw = readSecret("GOOGLE_TOKEN_ENCRYPTION_KEY", "").trim();
    if (/^[A-Za-z0-9+/]{43}=$/.test(raw)) return Buffer.from(raw, "base64");
  } catch (err) {
    problem = (err as Error).message;
  }
  if (GOOGLE_CLIENT) {
    console.error(`[google-calendar] sync is off, GOOGLE_TOKEN_ENCRYPTION_KEY is missing or invalid: ${problem}`);
  }
  return null;
})();
