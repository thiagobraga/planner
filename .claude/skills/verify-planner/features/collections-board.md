# Collections board

A collection is a project. Its page shows tasks as a list or as a board of status columns with cards; Quick Add inside a collection files the task there.

## Sub-features

- `collection-open` opens `/collection/<id>` with the `View` control.
- `collection-board` switches to Columns and Cards (`data-testid="board-view"`).
- `collection-quickadd` creates a task in the open collection with `q`.

## How to get to it (user POV)

- `Collections` in `navigation "Main navigation"`, then choose a collection (`/collection/<id>`).
- `New collection` in the collections sidebar.

## Driving it with Playwright MCP

Preconditions: baseline; collection created by API: `planner verify api POST /collections '{"name":"verify-board","color":"#adb9c1"}'` (note the `id`); statuses seeded in the UI when the board asks for them.

- **Open.** `browser_navigate` `<base>/collection/<id>`. `button "View"` in the page header row is visible.
- **Board.** Click `View`, in the `menu` click `menuitemradio` matching `Columns`, then `radio "Cards"`, press `Escape`. Element `[data-testid="board-view"]` is visible.
- **Quick add.** Click an empty spot of `main`, press `q`. `dialog "Quick add task"` opens. Type `Verify board card` in `Task title`, click `Add Task`. A card (`[data-card-id]`, heading `h3` `Verify board card`) appears.
- **Check storage.** SQL: `SELECT t.title, c.name FROM tasks t JOIN collections c ON c.id=t.collection_id JOIN users u ON u.id=t.user_id WHERE u.email='<test user email>'` returns `Verify board card|verify-board`.
- **Proof.** Screenshots at 1280 and 390 (`collections-board-1280.png`, `collections-board-390.png`).

## Gotchas

- Not run during proof of this skill; handles come from `app/e2e/quickAddCollection.spec.ts` and `app/e2e/specs/board/helpers.ts`. If a handle fails, fix it here.
- The 390px layout hides the desktop toolbar; use `getByTestId('page-toolbar-mobile')` there.
