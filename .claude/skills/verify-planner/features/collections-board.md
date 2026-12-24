# Collections board

A collection is a project. Its page shows tasks as a list or as a board of status columns with cards; Quick Add inside a collection files the task there.

## Sub-features

- `collection-open` opens `/collection/<id>` with the `View` control.
- `collection-board` switches to Columns and Cards (`data-testid="board-view"`).
- `collection-quickadd` creates a task in the open collection with `q`.

## How to get to it (user POV)

- `Collections` in `navigation "Main navigation"`, then choose a collection (`/collection/<id>`).
- `Add collection` in the collections sidebar.

## Driving it with Playwright MCP

Preconditions: baseline; collection created by API: `planner verify api POST /collections '{"name":"verify-board","color":"#adb9c1"}'` (note the `id`). Columns view creates the default statuses itself.

- **Open.** `browser_navigate` `<base>/collection/<id>`. wait for `heading "verify-board"`; until then `main` shows `Loading…` and `View` does not exist.
- **Board.** Click `View`, in the `menu` click `menuitemradio` matching `Columns`, then `radio "Cards"`, press `Escape`. Element `[data-testid="board-view"]` is visible.
- **Quick add.** Click an empty spot of `main`, press `q`. `dialog "Quick add task"` opens. Type `Verify board card` in `Task title`, click `Add Task`. A card (`[data-card-id]`, heading `h3` `Verify board card`) appears.
- **Check storage.** SQL: `SELECT t.title, c.name FROM tasks t JOIN collections c ON c.id=t.collection_id JOIN users u ON u.id=t.user_id WHERE u.email='<test user email>'` returns `Verify board card|verify-board`.
- **Proof.** Reload, then screenshots at 1280 and 390 (`collections-board-1280.png`, `collections-board-390.png`).

## Gotchas

- Known bug (seen 2026-12-23): a task added with `q` on the board is stored but its card can stay missing until reload. Report it; do not count the reload as a pass for live update.
- The 390px layout hides the desktop toolbar; use `getByTestId('page-toolbar-mobile')` there.
