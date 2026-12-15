# Real-time sync

Flow: service writes to PostgreSQL, `publishEvent()` publishes to Redis Pub/Sub, the API's subscriber emits the Socket.IO `"sync"` event, `useSync` on the client invalidates React Query or patches a Zustand store.

All of the server side is in `api/src/services/syncService.ts`.

## Connection

The socket authenticates with the session cookie (`withCredentials`, client in `app/src/utils/socket.ts`). API and OAuth tokens cannot open sockets. Sessions are revalidated every 60s and an invalid one is disconnected. `contexts/AuthContext.tsx` connects and disconnects it.

## Rooms

- `user:{userId}`: all of a user's sessions
- `collection:{collectionId}`: collaborators, joined on connect or through `subscribe:collection`
- `audience: 'current-collection-members'`: membership is resolved at dispatch and the event goes to each member's user room

## Payload

The wire type is `SyncEvent` in `contracts/sync.ts`. `api/src/contracts` and `app/src/contracts` must stay byte-identical (`scripts/check-contracts.sh`), types only.

```typescript
{
  id: string;
  entityType: 'task' | 'collection' | 'section' | 'status' | 'label' | 'comment'
    | 'reminder' | 'preferences' | 'habit' | 'habit_completion' | 'habit_group';
  eventType: 'created' | 'updated' | 'deleted' | 'completed' | 'uncompleted';
  entityId: string;
  userId: string;
  collectionId?: string | null;
  payload?: unknown;
  audience?: 'current-collection-members';
  emittedAt: string;   // ISO 8601
  sourceId?: string;   // socket that caused it, so a tab can skip its own echo
  actor?: { type: 'token' | 'oauth'; label: string };
}
```

## Publishing

Build events with `buildEvent()` (it fills `id`, `emittedAt`, `sourceId`, `actor`). Inside `runMutation`, queue with `tx.emit()`; events publish only after COMMIT and a publish failure is logged while the write stands. Elsewhere call `publishEvent(buildEvent(...))` after the write.

## Debugging

`/debug-sync` walks the chain step by step. `docker compose ps redis` checks Redis.
