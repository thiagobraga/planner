# Habits

Habits are recurring practices tracked per day. The page shows a week timeline with navigation.

## Sub-features

- `habit-create` adds a habit from the `New habit…` row.
- `habit-week` shows seven day headers (`.habit-timeline-header-day`) in the Timeline view.
- `habit-nav` moves the visible week with `Next` and `Previous`.

## How to get to it (user POV)

- `Habits` in `navigation "Main navigation"` (`/habits`).

## Driving it with Playwright MCP

Preconditions: baseline; the test user has no habits.

- **Open.** Click `link "Habits"`. Heading and toolbar load with `Timeline view` control.
- **Create.** Click `button "New habit…"`; it turns into `textbox "New habit…"`. Type `Verify stretch`, press `Enter`. The name appears in the timeline.
- **Check storage.** SQL: `SELECT h.name FROM habits h JOIN users u ON u.id=h.user_id WHERE u.email='<test user email>'` returns `Verify stretch`.
- **Week and navigation.** Seven `.habit-timeline-header-day` elements are visible. Read the range in `.date-nav-trigger`, click `Next` (aria-label), and the range text changes.
- **Proof.** Screenshots at 1280 and 390 (`habits-1280.png`, `habits-390.png`).

## Gotchas

- Each day of a habit is a `checkbox "<name> <yyyy-mm-dd>"`; future days are disabled buttons.
- On 390px the toolbar is `data-testid="page-toolbar-mobile"`, not `header .page-toolbar`.
- `main` must not scroll horizontally at 390px.
