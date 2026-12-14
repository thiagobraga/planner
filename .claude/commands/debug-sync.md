Debug a real-time sync issue: $ARGUMENTS

Work through this checklist systematically.

## 1. Identify the mutation

Find the API endpoint that should trigger the sync event.

- Route: `api/src/routes/`
- Service: `api/src/services/`
- Check: does the service call `publishEvent()` from `api/src/services/syncService.ts`?

```bash
grep -rn "publishEvent\|emit(" api/src/services
```

## 2. Check publishEvent payload

Open `api/src/services/syncService.ts`.

- Verify `entityType` and `eventType` match what the frontend expects (`contracts/sync.ts`)
- Verify `userId` is set (for `user:{userId}` room broadcast)
- Verify `collectionId` is set if collaborators need the event (for `collection:{collectionId}` room)

## 3. Check Redis pub/sub

Ensure Redis is running and the adapter is connected:

```bash
docker compose ps redis
docker compose logs api | grep -i '\[sync\]' | tail
```

## 4. Check frontend subscriber

Open `app/src/hooks/useSync.ts`.

- Find the handler for the `entityType` from step 2
- Verify it invalidates the correct React Query cache key OR updates the correct Zustand store
- Does it run? Add a `console.log` temporarily to confirm.

## 5. Check Socket.IO room membership

The socket must be in the right room. Check `attachSyncServer` in `api/src/services/syncService.ts`:

```bash
grep -n "socket.join" api/src/services/syncService.ts
```

Verify the user joins `user:{userId}` on connect.

## 6. Check auth on the socket connection

The socket authenticates with the session cookie. No valid session means no connection. API tokens cannot open sockets. Check `app/src/utils/socket.ts` and `AuthContext.tsx`.

## 7. Reproduce

Keep the app open and logged in, then trigger the mutation as an agent with your own API token (`PLNR_TOKEN`, created in Settings > Integrations):

```bash
curl -s -X POST https://planner.local/api/v1/tasks \
  -H "Authorization: Bearer $PLNR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"sync test"}'
```

The sync event should reach the open tab. Delete the test task afterwards.

## Report format

- Root cause (which step failed)
- Fix with exact file:line
- Whether the issue is backend (publish missing or wrong) or frontend (handler missing or wrong cache key)
