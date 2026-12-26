import express, { type Express } from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import { createServer, type Server as HTTPServer } from "http";
import routes from "./routes/index.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { connectRedis } from "./db/redis.js";
import { attachSyncServer, publishVersionAnnouncement } from "./services/syncService.js";
import { PORT, CORS_ORIGIN, DISABLE_RATE_LIMITS_IN_DEV, IS_PRODUCTION, MCP_RATE_LIMIT_PER_MINUTE } from "./config.js";
import { csrfProtection } from "./middleware/csrf.js";
import { requestContext } from "./middleware/requestContext.js";
import { originCheck } from "./middleware/origin.js";
import { authMiddleware } from "./middleware/auth.js";
import { enforceTokenScope } from "./middleware/requireScope.js";
import { oauthRouter } from "./oauth/router.js";
import { deleteExpiredSessions } from "./services/sessionService.js";
import { deleteExpiredPersonalTokens } from "./services/apiTokenService.js";
import { deleteExpiredOAuthRows } from "./services/oauthService.js";
import { startCalendarWorker } from "./services/googleCalendar/worker.js";
import authRoutes from "./routes/auth.js";
import { googleCalendarCallback } from "./routes/calendar.js";
import { BUILD_VERSION, LATEST_VERSION } from "./utils/buildInfo.js";

const app: Express = express();
app.set("trust proxy", IS_PRODUCTION ? 2 : 0);

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https://fonts.googleapis.com", "'unsafe-inline'"],
      connectSrc: ["'self'", "ws:", "wss:"],
      imgSrc: ["'self'", "data:"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"],
      reportUri: "/api/v1/csp-violation",
    },
  },
  crossOriginOpenerPolicy: { policy: "same-origin" },
  crossOriginEmbedderPolicy: { policy: "require-corp" },
}));

// Permissions-Policy (Helmet v7 removed built-in support)
app.use((_req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  next();
});
app.use(cookieParser());

// Request ID on every response
app.use((req, res, next) => {
  res.setHeader("X-Request-Id", crypto.randomUUID());
  next();
});

// Agents share an IP (one office, or a hosted client), so /mcp is metered per
// credential in its router; only a high per-IP ceiling applies here.
const MCP_PATH = /^\/api\/v1\/mcp\/?$/i;

if (!DISABLE_RATE_LIMITS_IN_DEV) {
  const window = { windowMs: 60 * 1000, standardHeaders: true, legacyHeaders: false };
  app.use(rateLimit({ ...window, max: 100, skip: (req) => MCP_PATH.test(req.path) }));
  app.use(rateLimit({ ...window, max: MCP_RATE_LIMIT_PER_MINUTE * 10, skip: (req) => !MCP_PATH.test(req.path) }));
}

// Task documents carry up to 256 KB of editor JSON; every other body stays small.
const DOCUMENT_PATH = /^\/api\/v1\/tasks\/[^/]+\/document\/?$/;
const jsonBody = express.json({ limit: "100kb" });
const documentBody = express.json({ limit: "320kb" });
// Imports carry whole spec files (plan.md and task.md, up to 200k characters each).
const IMPORT_PATH = /^\/api\/v1\/imports\/markdown(\/preview)?\/?$/;
const importBody = express.json({ limit: "1mb" });
app.use((req, res, next) => {
  // /mcp parses its own, larger body after the token has been checked.
  if (MCP_PATH.test(req.path)) {
    next();
    return;
  }
  const parser = DOCUMENT_PATH.test(req.path) ? documentBody : IMPORT_PATH.test(req.path) ? importBody : jsonBody;
  parser(req, res, next);
});

// OAuth for hosted MCP clients. Ahead of the app's CORS and /api/v1 chain: these
// endpoints take form posts from other origins and set their own CORS policy.
app.use(oauthRouter());

// Reject non-JSON Content-Type on unsafe methods - prevents CSRF form-encoded bypass
app.use("/api/v1", (req, res, next) => {
  if (req.path.startsWith("/auth")) {
    next();
    return;
  }
  if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
    const ct = req.headers["content-type"] ?? "";
    if (!ct.startsWith("application/json")) {
      res.status(415).json({
        error: {
          code: "UNSUPPORTED_MEDIA_TYPE",
          message: "Only application/json is accepted on this endpoint",
        },
      });
      return;
    }
  }
  next();
});

// CORS
app.use((_req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", CORS_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-XSRF-TOKEN,X-Socket-Id");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  if (_req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// Binds the calling socket to the request so events can name their origin
app.use("/api/v1", requestContext);

// Liveness probe - must stay ahead of authMiddleware so container healthchecks
// and the host reverse proxy can reach it without credentials
app.get("/api/v1/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Public so the frontend's new-version check works even for a logged-out
// tab (login screen) and doesn't itself trigger a 401.
app.get("/api/v1/version", (_req, res) => {
  res.json({ current: BUILD_VERSION, latest: LATEST_VERSION });
});

// Auth routes (mounted before CSRF - login/register don't need tokens)
// Each auth route handles its own IP + account-based rate limiting via rateLimitService
app.use("/api/v1/auth", authRoutes);

app.get("/api/v1/calendar/google/callback", googleCalendarCallback);

// Origin check for unsafe requests
app.use("/api/v1", originCheck);

// Auth session validation (before CSRF so req.sessionId is available)
app.use("/api/v1", async (req, res, next) => {
  if (req.path.startsWith("/auth")) {
    next();
    return;
  }
  await authMiddleware(req, res, next);
});

// Read-only API tokens cannot write, whatever the route
app.use("/api/v1", enforceTokenScope);

// Global CSRF protection - safe methods set the cookie, unsafe methods validate
app.use("/api/v1", csrfProtection);

// Cache-Control for all API responses
app.use("/api/v1", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// All other API routes
app.use("/api/v1", routes);

// 404 handler
app.use(notFound);

// Error handler
app.use(errorHandler);

const httpServer = createServer(app);

let stopCalendarWorker: () => Promise<void> = () => Promise.resolve();

export function createShutdownHandler(
  server: HTTPServer,
  stopWorker = () => stopCalendarWorker(),
): (signal: "SIGTERM" | "SIGINT") => void {
  let draining = false;

  return (signal) => {
    if (draining) return;
    draining = true;
    console.log(`[shutdown] ${signal}: draining connections`);

    const timeout = setTimeout(() => {
      console.error("[shutdown] drain timed out after 10 seconds");
      process.exit(1);
    }, 10_000);
    timeout.unref();

    const workerStopped = stopWorker();
    server.close((error) => {
      void workerStopped.then(() => {
        clearTimeout(timeout);
        if (error) console.error("[shutdown] server close failed:", error);
        process.exit(error ? 1 : 0);
      });
    });
    server.closeIdleConnections();
  };
}

// Expired and revoked rows are dead weight - validateSession already refuses
// them, so nothing reads them again. Sweeping hourly keeps the table from
// growing without bound now that sessions live for months.
const SESSION_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

function startSessionCleanup(): void {
  const timer = setInterval(() => {
    deleteExpiredSessions().catch((err) => {
      console.error("[sessions] cleanup failed:", err);
    });
    deleteExpiredPersonalTokens().catch((err) => {
      console.error("[api-tokens] cleanup failed:", err);
    });
    deleteExpiredOAuthRows().catch((err) => {
      console.error("[oauth] cleanup failed:", err);
    });
  }, SESSION_CLEANUP_INTERVAL_MS);
  timer.unref();
}

export async function start(): Promise<void> {
  try {
    await connectRedis();
    await attachSyncServer(httpServer);
    await publishVersionAnnouncement(LATEST_VERSION);
  } catch (err) {
    if (IS_PRODUCTION) throw err;
    console.error("⚠️  SYNC DISABLED: Redis/Socket.IO startup failed. Real-time updates will not work.", err);
  }

  startSessionCleanup();
  stopCalendarWorker = startCalendarWorker();

  httpServer.listen(PORT, () => {
    console.log(`Backend listening on port ${PORT}`);
  });
}

if (process.env.NODE_ENV !== "test") {
  const shutdown = createShutdownHandler(httpServer);
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  void start().catch((err) => {
    console.error("[startup] Redis/Socket.IO initialization failed:", err);
    process.exit(1);
  });
}

export default app;
export { httpServer };
