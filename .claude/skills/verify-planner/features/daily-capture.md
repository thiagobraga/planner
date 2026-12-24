# Daily capture

Daily shows a seven-day week of task lists. A user captures a task with natural-language dates, sees it on the right day, and completes or reopens it.

## Sub-features

- `daily-quickadd` opens Quick Add with `q`, parses the date words, creates the task.
- `daily-inline-add` adds a task from the `New task…` textbox of one day.
- `daily-complete` completes and reopens a task from its checkbox button.

## How to get to it (user POV)

- Sign in; the app lands on `/daily/list`.
- Choose `Daily` in `navigation "Main navigation"`.
- Press `q` on any page for Quick Add.
- Type in a `New task…` textbox under a day heading.

## Driving it with Playwright MCP

Preconditions: baseline; page is `/daily/list`; no task titled `Verify daily capture` exists for the test user.

- **Open Quick Add.** `browser_press_key` `q`. `dialog "Quick add task"` appears with focus in `textbox "Task title"`; `button "Add Task"` is disabled.
- **Create.** `browser_type` into `Task title` the text `Verify daily capture today` with `submit: true`. The dialog closes and `list "Task list"` under today's heading gains `button "Verify daily capture"` containing `button "Complete: Verify daily capture"`. The word `today` is consumed as the date.
- **Check storage.** `planner verify sql "SELECT t.title, t.due_date FROM tasks t JOIN users u ON u.id=t.user_id WHERE u.email='<test user email>'"` returns `Verify daily capture|<today in the test user's timezone>`.
- **Complete.** `browser_click` `button "Complete: Verify daily capture"`. It becomes `button "Reopen: Verify daily capture"` with `[pressed]`. SQL: `SELECT t.is_completed, t.completed_at IS NOT NULL ...` returns `t|t`.
- **Reopen (optional).** Click `Reopen: Verify daily capture`; the button returns to `Complete:` and `is_completed` is `f`.
- **Proof.** `browser_take_screenshot` to `app/dist/screenshots/<yyyy-mm-dd>-<slug>/daily-capture-completed-1280.png`, then `browser_resize` 390x844 and `daily-capture-completed-390.png`.

## Gotchas

- Date words are parsed in the browser's timezone, the header `Today` uses the user's saved timezone. `planner verify register` sets the user zone to the host zone; if you override `PLANNER_TZ`, the task can land on the previous or next day column.
- The seven columns start on the Sunday of the current week; today is not the first column.
- The first column of the snapshot is not today. Match the column by its heading (`DEC 21 MON · Today`).
- With the browser in pt-BR the names are Portuguese (`Entrar`, `Senha`). Set `planner_locale` to `en` first.
