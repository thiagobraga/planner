---
name: new-page
description: Use when scaffolding a new React page in app/src/pages/. Triggers: adding a new route view with task list, data fetching, or CRUD handlers for any entity.
---

# New Page

## Overview

Do not copy a template from here; pages change. Read the closest existing page first: `app/src/pages/InboxPage.tsx` (task list with drag and keyboard navigation) and its `hooks/useInbox*.ts`.

## Steps

1. Write the failing test in `app/src/pages/__tests__/` using `app/src/test/render.tsx`.
2. Create `app/src/pages/<Name>Page.tsx`. Keep it under the line limit: data and handlers go in hooks under `app/src/hooks/`, types in `app/src/types/`.
3. Register the route in `app/src/App.tsx` inside the `AppShell` block, lazy-loaded like its neighbors.
4. Server data: React Query with `app/src/api/client.ts`. Optimistic changes: `stores/optimistic.ts`. Real-time: `useSync`.
5. Check the design rules in `CLAUDE.md` and `DESIGN.md`, then desktop and 390px views.
