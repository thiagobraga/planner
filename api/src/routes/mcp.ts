import express, { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildMcpServer } from "../mcp/server.js";
import { currentActor } from "../middleware/requestContext.js";
import { DISABLE_RATE_LIMITS_IN_DEV, MCP_RATE_LIMIT_PER_MINUTE } from "../config.js";

const router: ReturnType<typeof Router> = Router();

function requireAgent(req: Request, res: Response, next: NextFunction) {
  // Agents only. Keeping browsers off this route means it never has to reason
  // about CSRF, which token requests skip.
  if (req.authMethod !== "token" && req.authMethod !== "oauth") {
    res.status(403).json({
      error: { code: "TOKEN_REQUIRED", message: "The MCP endpoint requires an API token or an OAuth access token" },
    });
    return;
  }
  next();
}

const perCredential = rateLimit({
  windowMs: 60 * 1000,
  max: MCP_RATE_LIMIT_PER_MINUTE,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => DISABLE_RATE_LIMITS_IN_DEV,
  keyGenerator: () => currentActor()!.credentialId,
  message: { error: { code: "RATE_LIMITED", message: "Too many MCP requests. Retry after the time in the Retry-After header." } },
});

// Two spec files of 200k characters each, with room for JSON escaping.
const body = express.json({ limit: "2mb" });

router.post("/", requireAgent, perCredential, body, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const server = buildMcpServer({
      userId: req.userId!,
      scopes: req.tokenScopes ?? [],
      now: () => new Date(),
      actor: currentActor(),
    });
    // Stateless: no MCP sessions and no server-initiated stream, so each POST
    // is answered as a plain JSON response and nothing outlives the request.
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    next(err);
  }
});

router.all("/", (_req: Request, res: Response) => {
  res.setHeader("Allow", "POST");
  res.status(405).json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use POST for MCP requests" } });
});

export default router;
