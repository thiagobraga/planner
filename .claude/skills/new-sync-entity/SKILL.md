---
name: new-sync-entity
description: Use when adding a new entity type to the real-time sync pipeline. Triggers: "add sync for X", extending SyncEntityType, wiring a useSync handler for a new entity.
---

# New Sync Entity

## Overview

Every new entity that needs real-time updates touches these places in order. Missing one breaks sync silently.

## Touch List

1. `api/src/contracts/sync.ts` and `app/src/contracts/sync.ts`: add the literal to `SyncEntityType` in both. The files are byte-identical, type-only, with no imports.
2. `api/src/services/<name>Service.ts`: publish after each mutation.
3. The page or component showing the entity: handle it in `useSync`.
4. Run `bash scripts/check-contracts.sh`.

## Publish

Inside `runMutation`, queue with `tx.emit()`. Otherwise, after every INSERT, UPDATE or DELETE:

```ts
import { publishEvent, buildEvent } from './syncService.js';

await publishEvent(
  buildEvent({
    entityType: 'yourEntity',
    eventType: 'created', // 'updated' | 'deleted' | 'completed' | 'uncompleted'
    entityId: row.id,
    userId,
    collectionId: row.collection_id ?? null, // null for user-owned entities
    payload: formattedRow,
  }),
);
```

## Handle

```ts
useSync(
  useCallback(
    (event) => {
      if (event.entityType !== 'yourEntity') return;
      qc.invalidateQueries({ queryKey: ['yourKey'] });
    },
    [qc],
  ),
);
```

## Common Mistakes

| Mistake                                          | Effect                                    |
| ------------------------------------------------ | ----------------------------------------- |
| Omit `collectionId` on collection-scoped entity  | Collaborators never receive the event     |
| Contracts differ between `api` and `app`         | `check-contracts.sh` fails                |
| Handler not wrapped in `useCallback`             | New subscription on every render          |
| Skip publish on one mutation (for example delete) | Other tabs stay stale                    |
