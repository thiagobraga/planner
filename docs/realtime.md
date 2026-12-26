# Real-time sync

Flow: service writes to PostgreSQL, `publishEvent()` publishes to Redis Pub/Sub, the API's subscriber emits the Socket.IO `"sync"` event, `useSync` on the client invalidates React Query or patches a Zustand store.

All of the server side is in `api/src/services/syncService.ts`.

## Connection

The socket authenticates with the session cookie (`withCredentials`, client in `app/src/utils/socket.ts`). API and OAuth tokens cannot open sockets. A handshake refused with `UNAUTHORIZED` logs the user out; `UNAVAILABLE` (the session lookup failed) makes the client retry. Sessions are revalidated every 60s and an invalid one is disconnected. `contexts/AuthContext.tsx` connects and disconnects it.

## Rooms

- `user:{userId}`: all of a user's sessions
- `collection:{collectionId}`: collaborators, joined on connect or through `subscribe:collection`
- `audience: 'current-collection-members'`: membership is resolved at dispatch and the event goes to each member's user room

## Payload

The wire type is `SyncEvent` in `contracts/sync.ts`. `api/src/contracts` and `app/src/contracts` must stay byte-identical (`infra/scripts/ci/check-contracts.sh`), types only.

```typescript
{
  id: string;
  entityType: 'task' | 'collection' | 'section' | 'status' | 'label' | 'comment'
    | 'reminder' | 'preferences' | 'habit' | 'habit_completion' | 'habit_group'
    | 'custom_field' | 'calendar_connection';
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

Check in order: the event is published after the commit, its shape matches `contracts/sync.ts`, the room names are exact, `useSync` handles the `entityType`, and the session cookie is valid. `docker compose ps redis` checks Redis.

| Symptom | Likely cause |
| --- | --- |
| No update on the same device | `publishEvent` not called or wrong event type |
| No update on other devices | socket not in `user:{userId}` |
| No update for collaborators | socket not in `collection:{collectionId}` |
| Intermittent | event published before the DB commit |
| Works, then stops | session expired; check reconnect in `utils/socket.ts` |
| Never worked | Redis down, wrong `REDIS_URL`, wrong room names |

## Adding an entity

1. Add the literal to `SyncEntityType` in `contracts/sync.ts` of both `api` and `app`, then run `bash infra/scripts/ci/check-contracts.sh`.
2. Publish after every mutation of the entity, including delete (`tx.emit()` or `publishEvent()`).
3. Handle it in `useSync`, with the handler wrapped in `useCallback`.

A `custom_field` event reaches the field's owner, or the members of its collection. A change or delete also reaches the members of every other collection whose tasks show the field, without a payload. It carries no tasks, so clients refetch the views that show its chips. Setting or clearing a value is a `task` `updated` event with the full task.

A `calendar_connection` event is always `updated`, and its payload is the whole `CalendarState` (`contracts/calendar.ts`), so clients need no refetch. After a disconnect its `connection` is null.

A collection-scoped entity must set `collectionId`, or collaborators never receive the event.
