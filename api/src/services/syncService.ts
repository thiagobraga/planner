import type { Server as HTTPServer } from "http";
import { Server as IOServer, type Socket } from "socket.io";
import pool from "../db/pool.js";
import { redisPubClient, redisSubClient } from "../db/redis.js";
import { CORS_ORIGIN } from "../config.js";
import { validateSession, buildCookieName, needsTouch, touchSession } from "./sessionService.js";
import { currentActor, currentSourceId } from "../middleware/requestContext.js";
import { LATEST_VERSION } from "../utils/buildInfo.js";
import type { SocketData } from "../types/sync.js";
import type { SyncEvent } from "../contracts/sync.js";

const SYNC_CHANNEL = "sync";
// Older deploy colors must not forward events addressed to current members.
const COLLECTION_MEMBERS_CHANNEL = "sync:collection-members";
const VERSION_CHANNEL = "version";
const SESSION_REVALIDATION_INTERVAL_MS = 60_000;

export type { SyncEntityType, SyncEvent, SyncEventType } from "../contracts/sync.js";

function userRoom(userId: string): string {
  return `user:${userId}`;
}

function collectionRoom(collectionId: string): string {
  return `collection:${collectionId}`;
}

async function isSessionValid(socket: Socket): Promise<boolean> {
  const rawToken = (socket.data as SocketData).rawToken;
  if (!rawToken) {
    socket.disconnect();
    return false;
  }
  try {
    if (await validateSession(rawToken)) return true;
  } catch (err) {
    // The session may still be good, so drop the event but keep the socket.
    console.error("[sync] session lookup failed:", err);
    return false;
  }
  socket.disconnect();
  return false;
}

async function revalidateSessions(io: IOServer): Promise<void> {
  try {
    const sockets = await io.fetchSockets();
    for (const socket of sockets) {
      const rawToken = (socket.data as SocketData).rawToken;
      if (!rawToken) {
        socket.disconnect();
        continue;
      }
      const session = await validateSession(rawToken);
      if (!session) {
        socket.disconnect();
        continue;
      }
      // A tab that is open and connected is a tab in use, so this sweep
      // doubles as the keep-alive for it. Without this, a session only ever
      // slid on REST traffic, and a tab left sitting on a view that issues
      // none (the version poll is public and unauthenticated) idled out from
      // under itself - the sweep would then be what noticed, disconnect the
      // socket, and the reconnect would come back UNAUTHORIZED and log the
      // user out with no interaction of theirs involved.
      if (needsTouch(session)) {
        touchSession(session.sessionId).catch(() => {});
      }
    }
  } catch {
    // swallow — don't crash the interval on transient failures
  }
}

function startSessionRevalidation(io: IOServer): NodeJS.Timeout {
  return setInterval(() => void revalidateSessions(io), SESSION_REVALIDATION_INTERVAL_MS);
}

let ioInstance: IOServer | null = null;

export function getIO(): IOServer | null {
  return ioInstance;
}

export async function publishEvent(event: SyncEvent): Promise<void> {
  try {
    const channel = event.audience === "current-collection-members" ? COLLECTION_MEMBERS_CHANNEL : SYNC_CHANNEL;
    await redisPubClient.publish(channel, JSON.stringify(event));
  } catch (err) {
    console.error("[sync] publishEvent failed:", err);
    throw err;
  }
}

// A version announcement has no userId/entityType, so it doesn't fit
// SyncEvent - kept as its own publish helper rather than shoehorned in.
export async function publishVersionAnnouncement(version: string): Promise<void> {
  await redisPubClient.publish(VERSION_CHANNEL, JSON.stringify({ version }));
}

export function buildEvent(input: Omit<SyncEvent, "id" | "emittedAt"> & { id?: string }): SyncEvent {
  return {
    id: input.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    emittedAt: new Date().toISOString(),
    // Read from the request being handled rather than passed in: every service
    // that emits would otherwise have to carry an id it never looks at.
    sourceId: currentSourceId(),
    actor: publicActor(),
    ...input,
  };
}

// The token id stays server-side: every collaborator's tab receives this event.
function publicActor(): SyncEvent["actor"] {
  const actor = currentActor();
  return actor ? { type: actor.type, label: actor.label } : undefined;
}

async function loadUserCollectionIds(userId: string): Promise<string[]> {
  const result = await pool.query(
    `SELECT id AS collection_id FROM collections WHERE user_id = $1
     UNION
     SELECT collection_id FROM collaborators WHERE user_id = $1`,
    [userId],
  );
  return result.rows.map((r: { collection_id: string }) => r.collection_id);
}

async function emitToCurrentCollectionMembers(io: IOServer, event: SyncEvent): Promise<void> {
  const result = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM collections WHERE id = $1
     UNION
     SELECT user_id FROM collaborators WHERE collection_id = $1`,
    [event.collectionId],
  );
  const rooms = result.rows.map(({ user_id }) => userRoom(user_id));
  if (rooms.length > 0) io.to(rooms).emit("sync", event);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  return Object.fromEntries(
    cookieHeader.split(";").map((pair) => {
      const [key, ...rest] = pair.trim().split("=");
      return [key, rest.join("=")];
    }),
  );
}

function extractSessionFromSocket(socket: Socket): string | null {
  const cookieHeader = (socket.handshake.headers as Record<string, string | string[] | undefined> | undefined)?.cookie as string | undefined;
  if (cookieHeader) {
    const cookies = parseCookies(cookieHeader);
    const cookieName = buildCookieName();
    const token = cookies[cookieName];
    if (token) return token;
  }
  return null;
}

async function authenticateSocket(socket: Socket): Promise<boolean> {
  const rawToken = extractSessionFromSocket(socket);
  const session = rawToken && (await validateSession(rawToken));
  if (!session) return false;

  const data = socket.data as SocketData;
  data.userId = session.userId;
  data.sessionId = session.sessionId;
  data.rawToken = rawToken;
  return true;
}

export async function attachSyncServer(httpServer: HTTPServer): Promise<IOServer> {
  const io = new IOServer(httpServer, {
    cors: {
      origin: CORS_ORIGIN,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.use((socket: Socket, next) => {
    authenticateSocket(socket).then(
      (authenticated) => {
        if (authenticated) next();
        else next(new Error("UNAUTHORIZED"));
      },
      (err: unknown) => {
        // Not UNAUTHORIZED: the client logs the user out on that.
        console.error("[sync] handshake failed:", err);
        next(new Error("UNAVAILABLE"));
      },
    );
  });

  console.log("[sync] Socket.IO attached to HTTP server");

  io.on("connection", async (socket: Socket) => {
    const data = socket.data as SocketData;
    const userId = data.userId;
    console.log(`[sync] socket connected user=${userId} id=${socket.id}`);
    let collectionIds: string[];
    try {
      await socket.join(userRoom(userId));
      socket.emit("version", { version: LATEST_VERSION });
      collectionIds = await loadUserCollectionIds(userId);
      for (const pid of collectionIds) {
        await socket.join(collectionRoom(pid));
      }
    } catch (err) {
      console.error("[sync] socket setup failed:", err);
      socket.disconnect();
      return;
    }

    socket.on("subscribe:collection", (collectionId: string) => {
      if (typeof collectionId === "string" && collectionIds.includes(collectionId)) {
        void socket.join(collectionRoom(collectionId));
      }
    });

    socket.on("task:update", async (event: { collectionId?: string }) => {
      if (!(await isSessionValid(socket))) return;
      if (event?.collectionId && !collectionIds.includes(event.collectionId)) {
        socket.disconnect();
      }
    });

    socket.on("task:delete", async (event: { collectionId?: string }) => {
      if (!(await isSessionValid(socket))) return;
      if (event?.collectionId && !collectionIds.includes(event.collectionId)) {
        socket.disconnect();
      }
    });

    socket.on("comment:create", async () => {
      await isSessionValid(socket);
    });
  });

  await redisSubClient.subscribe(SYNC_CHANNEL, (raw: string) => {
    let event: SyncEvent;
    try {
      event = JSON.parse(raw) as SyncEvent;
    } catch {
      return;
    }

    io.to(userRoom(event.userId)).emit("sync", event);

    if (event.collectionId) {
      io.to(collectionRoom(event.collectionId)).emit("sync", event);
    }
  });

  await redisSubClient.subscribe(COLLECTION_MEMBERS_CHANNEL, (raw: string) => {
    let event: SyncEvent;
    try {
      event = JSON.parse(raw) as SyncEvent;
    } catch {
      return;
    }

    void emitToCurrentCollectionMembers(io, event).catch((err) => {
      console.error("[sync] collection dispatch failed:", err);
    });
  });

  // The only global broadcast in this file - everything else above is
  // room-scoped to user:*/collection:*. A version announcement has no
  // particular recipient, so every connected client gets it.
  await redisSubClient.subscribe(VERSION_CHANNEL, (raw: string) => {
    let payload: { version: string };
    try {
      payload = JSON.parse(raw) as { version: string };
    } catch {
      return;
    }

    io.emit("version", payload);
  });

  console.log("[sync] Redis subscription ready");

  startSessionRevalidation(io);

  ioInstance = io;
  return io;
}
