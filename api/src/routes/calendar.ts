import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { PUBLIC_BASE_URL } from "../config.js";
import type { CalendarConnectResult } from "../contracts/calendar.js";
import { getItemCounts, recreateCalendar, retryNow, startSync, updateChoices } from "../services/googleCalendar/choices.js";
import { beginConnect, completeConnect } from "../services/googleCalendar/connect.js";
import { disconnect, getCalendarState } from "../services/googleCalendar/connection.js";
import { buildCookieName, validateSession } from "../services/sessionService.js";
import type { SessionContext } from "../types/auth.js";
import { parseBody } from "../utils/validate.js";

const SETTINGS_PATH = "/settings/integrations";

const disconnectSchema = z.object({ deleteCalendar: z.boolean().default(false) });

const router: ReturnType<typeof Router> = Router();

type Session = Pick<SessionContext, "userId" | "sessionId">;

/** Sends what the handler returns as JSON, and any error to the error handler. */
function reply(work: (session: Session, body: unknown) => Promise<unknown>) {
  return async ({ userId, sessionId, body }: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!userId || !sessionId) throw new Error("Calendar routes must be mounted behind requireSession");
      res.json(await work({ userId, sessionId }, body ?? {}));
    } catch (err) {
      next(err);
    }
  };
}

router.get("/", reply(({ userId }) => getCalendarState(userId)));
router.patch("/", reply(({ userId }, body) => updateChoices(userId, body)));
router.get("/counts", reply(({ userId }) => getItemCounts(userId)));
router.post("/connect", reply(async ({ sessionId }) => ({ url: await beginConnect(sessionId) })));
router.post("/start", reply(({ userId }, body) => startSync(userId, body)));
router.post("/recreate", reply(({ userId }) => recreateCalendar(userId)));
router.post("/retry", reply(({ userId }) => retryNow(userId)));
router.post("/disconnect", reply(({ userId }, body) => disconnect(userId, parseBody(disconnectSchema, body).deleteCalendar)));

/**
 * Where Google sends the browser back. Mounted ahead of authMiddleware, which
 * would answer an expired session with JSON instead of the login page.
 */
export async function googleCalendarCallback(req: Request, res: Response): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");

  const cookie = (req.cookies as Record<string, string | undefined>)[buildCookieName()];
  const session = cookie ? await validateSession(cookie) : null;
  if (!session) {
    res.redirect(`${PUBLIC_BASE_URL}/login?next=${encodeURIComponent(SETTINGS_PATH)}`);
    return;
  }

  let result: CalendarConnectResult;
  try {
    result = await completeConnect(session, new URL(req.url, PUBLIC_BASE_URL).searchParams);
  } catch (err) {
    console.error(`[google-calendar] connect failed: ${(err as Error).message}`);
    result = "failed";
  }
  res.redirect(`${PUBLIC_BASE_URL}${SETTINGS_PATH}?calendar=${result}`);
}

export default router;
