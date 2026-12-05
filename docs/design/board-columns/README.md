# Board columns (US-20)

US-20 replaces "create and edit phases" (Sprint 4, decided on 1 Dec 2026). The project owner can rename, reorder, add and delete the board's columns. The design follows the rule for the whole app: subtle, obvious, simple. The interface shows no rule text. It shows a clear error only when someone tries something the rules do not allow.

Built on the branch `feat/board-columns`: the web app (`apps/web/src/features/board/BoardColumnsEditor.jsx`, `BoardColumns.jsx`, `BoardPage.jsx`) and the API (`apps/api/src/columns/`). Run the web app and open `/demo?tour=off`, then the Board: each column's "⋯" menu and the Edit columns button change the columns (on sample data, until reload). The screenshots below are from the earlier prototype; the Edit columns window now keeps To Do first like Done, holds up to 5 columns, and asks before deleting a column.

## Rules

| Rule | Detail |
| --- | --- |
| Who | Only the project owner. Members see the same columns and no column menu. The API enforces this (403 for everyone else). |
| Fixed columns | To Do is always first and Done always last. Both can be renamed. They cannot be moved or deleted, so their menu shows only Rename (and Add column after this one, for To Do). |
| Backlog | Stays in its panel under the board. It can be renamed and nothing else. |
| Column count | At most 5 columns on the board, Backlog not counted. The board always fits the screen with no sideways scrolling on desktop. |
| Moving | In Progress, Ready for Review and added columns move left or right, only between To Do and Done. A move that is not possible is not shown in the menu. |
| Deleting | Only an empty column can be deleted, after a short confirmation. Tasks are never moved or lost by a column change. |
| Names | 1 to 20 characters after trimming. No two columns (Backlog included) share a name, ignoring case. |
| Icon and colour | Added columns have one of 12 icons and one of 6 colours. If the owner does not choose, the column takes the first icon and colour not used on the board. Built-in columns keep their shape-coded status icons and colours. |
| Other screens | Progress, Overview and reports count tasks in added columns as in progress. Only Done counts as finished. New tasks and CSV imports go to To Do. |

## Errors (shown only when a rule is broken)

| When | Message |
| --- | --- |
| Delete a column that has tasks | Title "Testing still has 2 tasks". Body "Move them to another column first, then delete Testing." Button OK. |
| Add a sixth column | Title "This board has 5 columns". Body "Delete an empty column first, then add the new one." Button OK. |
| Save an empty name | "Enter a name." under the field. |
| Save a name that is taken | "A column already has this name." under the field. |

## Screens

Desktop is 1440 x 900, phone is 390 x 844 (both at 2x).

| File | What it shows |
| --- | --- |
| `01-desktop-board.png` | The board with one added column, Testing. Each header has a quiet "⋯" button for the owner. |
| `02-desktop-column-menu.png` | Column menu: Rename, Move left, Move right, Add column after this one, Delete column. |
| `03-desktop-menu-fixed-column.png` | To Do's menu: only Rename and Add column after this one. |
| `04-desktop-rename.png` | Rename in place. The heading becomes a field of the same height, with the count, a tick and a cross inside it. Cards do not move. |
| `05-desktop-rename-error.png` | A taken name. The field turns red and the message floats under it without pushing the cards. |
| `06-desktop-icon-picker.png` | Icon and colour panel, opened from the icon at the start of the field. |
| `07-desktop-add-column.png` | A new column appears after the chosen one, empty, with its name field focused and an icon picked for it. |
| `08-desktop-error-column-has-tasks.png` | Error when deleting a column that has tasks. |
| `09-desktop-error-five-columns.png` | Error when adding a sixth column. |
| `10-desktop-delete-empty-column.png` | Confirmation before deleting an empty column. |
| `11-phone-column-menu.png` | Phone: the "⋯" button at the end of the chip row acts on the column in view. |
| `12-phone-new-column.png` | Phone: adding or renaming opens a short window with the name, icons and colours. |

## Behaviour details

- Rename: Enter or the tick saves, Esc or the cross cancels. Cancelling a column that was just added removes it.
- The focused field has the green focus ring; errors use the red ring and `role="alert"`.
- Keyboard (WCAG 2.1.1, 2.5.7): every change is a menu item, so no drag is needed. The menu uses the existing `Menu` component (arrow keys, Esc, focus returns to the button). Arrow keys move inside the icon grid. Icon and colour buttons use `aria-pressed` and have names ("Beaker", "Blue").
- Targets are at least 24 x 24 px on desktop (2.5.8) and 44 x 44 px on phone, as in the rest of the app.
- Colour is never the only signal: every icon sits next to the column name.
- After a column is added, moved, renamed or deleted, the project log records it (`kind=project`).

## Data and API

Built on 5 Dec 2026 as proposed below: `apps/api/src/columns/`, migration `20261205120000_add_board_columns`. The full contract is in `docs/api-contract.md` (Board columns contract). The web app still runs on sample data and is not connected to these routes yet.

- A `BoardColumn` table: `id`, `projectId`, `name`, `kind` (`TODO`, `IN_PROGRESS`, `READY_FOR_REVIEW`, `DONE` or `CUSTOM`), `icon` and `colour` (CUSTOM only), `position`. Every project gets the four built-in rows. Backlog's name is a project field.
- A task in an added column needs a link to that column. The simplest form keeps `status` as it is and adds a nullable `columnId` used only when the task sits in a CUSTOM column (its status is then `IN_PROGRESS` for progress and reports).
- Routes: `GET /api/projects/:projectId/columns`, `POST` (add after a column), `PATCH /api/columns/:columnId` (name, icon, colour, position), `DELETE /api/columns/:columnId` (409 `COLUMN_NOT_EMPTY` when it has tasks, 409 `COLUMN_LIMIT` on a sixth column, 403 for fixed columns).
- Every write answers all the columns, left to right, because positions shift. Backlog is renamed with `PATCH /api/projects/:projectId { backlogName }`.
- `docs/api-contract.md` and `docs/data-model.md` now describe board columns; phases are marked as replaced.
