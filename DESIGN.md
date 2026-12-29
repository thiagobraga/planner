---
name: Planner
description: Editorial planner that reads like a paper journal.
colors:
  cream: '#f5f0e8'
  sidebar-bg: '#ebe6de'
  ink: '#44443d'
  ink-light: '#6f665a'
  dot: '#e5e1d8'
  border: '#e5e1d8'
  border-subtle: '#d8d3cb'
  ink-lighter: '#a59b8d'
  accent: '#c9483b'
  accent-light: '#e76052'
  priority-2: '#754b1e'
  priority-3: '#45688e'
  moss: '#8ca46a'
typography:
  display:
    fontFamily: 'Lora, Georgia, serif'
    fontSize: '18px'
    fontWeight: 600
    lineHeight: '24px'
  headline:
    fontFamily: 'Lora, Georgia, serif'
    fontSize: '16px'
    fontWeight: 600
    lineHeight: '24px'
  numeric:
    fontFamily: 'Lora, Georgia, serif'
    fontSize: '56px'
    fontWeight: 600
    lineHeight: '56px'
    letterSpacing: '-0.02em'
  body:
    fontFamily: 'Lora, Georgia, serif'
    fontSize: '14px'
    fontWeight: 400
    lineHeight: '24px'
  caption:
    fontFamily: 'Lora, Georgia, serif'
    fontSize: '12px'
    fontWeight: 400
    lineHeight: '24px'
  label:
    fontFamily: 'Lora, Georgia, serif'
    fontSize: '11px'
    fontWeight: 500
    lineHeight: '24px'
    letterSpacing: '0.1em'
  mono:
    fontFamily: 'ui-monospace, SFMono-Regular, monospace'
    fontSize: '11px'
    fontWeight: 400
    lineHeight: '16px'
rounded:
  xs: '4px'
  sm: '6px'
  md: '8px'
  lg: '12px'
  xl: '16px'
  pill: '8px'
  full: '50%'
shadow:
  subtle: '0 1px 2px rgba(68,68,61,0.06), 0 1px 3px rgba(68,68,61,0.08)'
  medium: '0 4px 12px rgba(68,68,61,0.10)'
  overlay: '0 8px 32px rgba(44,44,44,0.15)'
motion:
  fast: '150ms'
  default: '200ms'
  smooth: '300ms'
spacing:
  xs: '4px'
  sm: '8px'
  md: '12px'
  lg: '16px'
  xl: '24px'
  xxl: '32px'
components:
  button-primary:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.cream}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '4px 16px'
  nav-link:
    backgroundColor: '{colors.sidebar-bg}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '0 12px'
    height: '32px'
  nav-link-active:
    backgroundColor: '{colors.cream}'
    textColor: '{colors.ink}'
    rounded: '{rounded.sm}'
  task-row:
    backgroundColor: '{colors.cream}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    height: '24px'
  chip-label:
    backgroundColor: '{colors.border-subtle}'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.sm}'
    padding: '0 8px'
  input-text:
    backgroundColor: '{colors.cream}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '4px 8px'
  overlay-panel:
    backgroundColor: '{colors.cream}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    padding: '24px 32px'
  habit-dot:
    backgroundColor: '{colors.ink-lighter}'
    width: '8px'
    height: '8px'
---

# Design System: Planner

## 1. Overview

**Creative North Star: "The Paper Journal"**

Planner is a Moleskine page that happens to compute. The surface is warm cream stock printed with a 24-pixel dotted grid; everything that lives on the page should look like ink laid onto paper, not pixels rendered on glass. Lora serif, the default, carries every word, headings to checkboxes, because a single typographic voice is what makes a paper journal feel like one object. A single brick-red accent stands in for the red felt-tip; it appears only when the page wants the reader's eye to stop.

The system explicitly rejects the visual idioms of its category: Todoist's saturated red field, Things' iOS-default sans, Notion's neutral grey, Linear's terminal density, and the SaaS-cream-with-rounded-cards template that most planning apps default to. Density is moderate but not cramped; rhythm is set by the 24-pixel baseline grid, the same grid the body dot pattern is printed on. Depth is conveyed through tint and stroke; shadows belong to overlays.

**Key Characteristics:**

- Cream paper surface (`#f5f0e8`) with a printed dot grid (`--color-dot`, 24px spacing) as the page texture
- One typeface at a time (Lora by default); no display/body pairing
- Tinted-warm neutrals only; the single brick-red accent appears on ≤10% of any screen
- Flat by default; depth from tint, stroke, and the dot grid itself
- 24px vertical rhythm; row heights, line heights, and label heights all snap to it

## 2. Colors

A short palette of warm, slightly aged neutrals with one brick-red anchor; everything tilts toward yellow-red hue. No greys, no blue-grey, no pure black or white.

### Primary

- **Warm Brick Red** (`#c9483b`): The single accent. Reserved for state that needs the eye to stop: overdue indicators, P1 priority bullets and card tints, error glyphs, the active caret. Decorative use is forbidden.
- **Felt-Tip Red** (`#e76052`): A lifted variant of the brick red. Available for hover or emphasis on the primary, but currently appears as the P2-adjacent option; treat as situational, not free-to-use.

### Neutral

- **Cream Paper** (`#f5f0e8`): The page itself. Body background, overlay panel surface, input field surface. Never `#fff`.
- **Surface Cream** (`#ebe6de`): A half-step deeper than Cream Paper, used for the top bar, toolbars, and tonal layering. The only secondary surface.
- **Subtle Border** (`--color-border-subtle`, `#d8d3cb`): Chip tints, tab and chip borders, tonal fills. The workhorse neutral.
- **Dot Grid** (`--color-dot`, `#e5e1d8`): The printed dot grid only.
- **Border** (`#e5e1d8`): The default hairline for card, panel, input, and divider strokes. A touch lighter/warmer than Subtle Border so 1px edges read as paper creases, not lines.
- **Ink** (`#44443d`): All primary text. The "ink" of the journal. Never `#000`.
- **Ink Light** (`#6f665a`): Secondary text, captions, italics, due-date labels, empty-state copy, kbd hints. This deeper shade keeps small text readable on both paper surfaces.

### Tertiary (priority data only)

- **Pencil Orange** (`--color-priority-2`): P2 priority bullets and selected priority controls. The original `#e39133` anchor remains warning-400; light themes select a deeper shade for contrast. The `!2` chip and the P2 board card use that original orange in every theme (`--color-priority-2-bright`); it is below text contrast on light paper, so the number always carries the meaning.
- **Annotation Blue** (`--color-priority-3`): P3 priority bullets and selected priority controls. The original `#4d8fd6` anchor remains info-500; light themes select a deeper shade for contrast.
- **Soft Moss** (`#8ca46a`): Success / "Done" status only (completed status pills, positive confirmations). Like the tertiary priority colors, it is not a free-to-use accent.

### Named Rules

**The One Voice Rule.** The brick-red accent (`#c9483b`) appears on ≤10% of any screen. Its rarity is the point: when it shows up, something needs the eye. Using it as a decorative trim, a hover state on something benign, or a hero color is forbidden.

**The No-Pure Rule.** No `#fff`, no `#000`, in any theme. In Beige and Dark every neutral is tinted toward the warm hue (yellow-red, around hue 60–70 in OKLCH). The body background is Cream Paper, not white. Text is Ink, not black. White uses an off-white page barely warmer than white, Nord Light a barely cool one, and Nord themes use cool neutrals.

**The Tertiary Restraint Rule.** Pencil Orange and Annotation Blue identify priority bullets, priority chips, selected priority controls and the checkbox and faint tint of a prioritized board card. They are not free-to-use accent colors for unrelated text, borders, or backgrounds.

### Dark Theme (Night Journal)

The same journal read by lamplight: warm coffee paper, cream ink, a lighter brick accent. It is selected in Settings > Appearance > Theme (`Dark`, or `Automatic` to follow the OS `prefers-color-scheme`) and applies only inside the logged-in app; login, register and password reset stay on Cream Paper.

Tokens are redefined under `:root[data-theme="dark"]` in `app/src/styles/theme.css`; components keep using the same utilities (`bg-cream`, `text-ink`, `border-border-subtle`), so inverted pairs like `bg-ink text-cream` flip on their own.

The browser chrome `theme-color` follows the top bar (`--color-sidebar-bg`) on Beige and Dark, and the page surface on Nord.

### Nord Themes

Nord Light and Nord Dark are optional fixed themes for the logged-in app. They are exceptions to the warm-neutral palette and brick-red interaction accent: Nord Light uses an off-white page with pale Snow Storm bars, cards and hairlines and Polar Night text, while Nord Dark uses Polar Night surfaces with Snow Storm text. Frost blue identifies interactions, and Aurora red identifies errors, destructive actions, and overdue tasks. User-assigned collection and label colors remain unchanged. Automatic continues to select Beige or Dark according to the system appearance.

Both Nord themes stay quiet: hairlines, dots and switched-off toggles are decorative and sit close to their surface, so Frost and text carry the contrast. Because Nord Light and White have almost the same page, the Nord previews in the theme pickers carry a Frost corner.

Collection and label colors are user data and stay unchanged.

### Numbered Theme Scales

`app/src/styles/palettes.css` owns six color families: neutral, accent, danger, warning, info, and success. Each family has eleven shades named `50`, `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, `900`, and `950`, following Tailwind's numbering convention. These are Planner colors, not Tailwind's preset palettes. Lower numbers are lighter; higher numbers are darker. Tokens use `--palette-<family>-<shade>`.

White, Beige, Dark, Nord Light, and Nord Dark each resolve a complete set of scales. Themes share functional colors where appropriate; warm paper and neutral white have their own neutral scales, and the two Nord themes share Polar Night and Frost scales, with lighter neutral-50 to neutral-400 shades in Nord Light and a stronger danger-200 in Nord Dark. Secondary text and priority indicators use stronger shades where their previous colors lacked contrast.

`app/src/styles/theme.css` maps numbered shades to semantic roles. Components consume semantic tokens, so a theme can change the selected shade without changing the component. The styleguide reads these same CSS definitions and displays all five palettes together, including hex values and semantic usage. Viewing a palette never changes the user's selected theme.

| Role | White | Beige | Dark | Nord Light | Nord Dark |
| --- | --- | --- | --- | --- | --- |
| Page | neutral-50 | neutral-100 | neutral-900 | neutral-50 | neutral-900 |
| Primary text | neutral-800 | neutral-800 | neutral-100 | neutral-900 | neutral-50 |
| Secondary text | neutral-600 | neutral-600 | neutral-300 | neutral-600 | neutral-200 |
| Accent fill | accent-600 | accent-600 | accent-400 | accent-700 | accent-300 |
| Accent indicator | accent-600 | accent-600 | accent-400 | accent-600 | accent-300 |
| Accent text | accent-800 | accent-800 | accent-300 | accent-800 | accent-300 |
| Danger fill / indicator | accent-600 | accent-600 | accent-400 | danger-700 | danger-400 |
| Danger text | accent-800 | accent-800 | accent-300 | danger-800 | danger-200 |

Choose shades by role and contrast:

- Use `--color-ink` for primary text and `--color-ink-light` for secondary text. `--color-ink-lighter` is reserved for decoration and disabled elements.
- Keep `--color-accent` as the theme's anchor for fills that carry text, and `--color-indicator` for accent marks without text (caret, completed-day dot, current-month corner). They differ only in Nord Light, where Frost `#5e81ac` is too light behind text. Use `--color-accent-text` for small colored text; the Beige anchor itself does not meet 4.5:1 against paper.
- Use `--color-danger-text` for destructive or overdue labels, with `--color-danger` for fills and indicators. This keeps Nord's Frost interactions distinct from Aurora errors.
- Pair filled controls with their foreground: `--color-on-accent`, `--color-on-danger`, `--color-on-warning`, or `--color-on-info`. Do not assume cream is readable on every theme's accent.
- Use `--color-warning`, `--color-info`, and `--color-success` for state text. Their numbered shades also support quiet tinted state backgrounds. Priority colors retain their separate semantic tokens; the original bright colors remain available in the scales.
- Use `--planner-page-bg`, `--planner-card-bg`, and `--planner-overlay-bg` for surfaces, and `--color-border` for decorative hairlines. Interactive outlines use `--color-focus`.
- Do not recolor stored collection, label, or status colors. Numbered palettes describe product UI, while user-selected colors remain user data.

Regression tests verify complete scales, preserved anchors, semantic usage, 4.5:1 text and filled-control contrast, 3:1 priority indicators and focus outlines, and text contrast on tinted state backgrounds. Decorative dots and hairlines are not text or interactive boundaries and do not need those ratios.

## 3. Typography

**Display Font:** Lora (with Georgia, serif fallback)
**Body Font:** Lora (with Georgia, serif fallback)
**Mono Font:** `ui-monospace, SFMono-Regular, monospace` (for keyboard shortcuts and code only)
**User options:** Playpen Sans and Hubballi replace Lora across the app (Settings > Appearance). No other fonts.

**Character:** One serif, used everywhere. Lora is a contemporary book-weight serif with calligraphic roots; it gives the interface the feel of handwritten ink without looking precious. The decision to use it on buttons, labels, and chips, places where most product UIs default to a clean sans, is what makes the system feel like a paper journal instead of a paper-themed app.

### Hierarchy

- **Numeric** (Lora 600, 56px / 56px, `letter-spacing: -0.02em`): Reserved for hero numerical readouts. Used on the Habits page for the unbroken-chain count. Do not use for body figures, prices, or stats inside a card.
- **Display** (Lora 600, 18px / 24px): Page titles. "MAY 13 WED", "Habits", "Inbox".
- **Headline** (Lora 600, 16px / 24px): Section titles inside a page; secondary headings inside overlay panels.
- **Body** (Lora 400, 14px / 24px): Task titles, prose, default text. 24px line height locks to the baseline grid.
- **Caption** (Lora 400, 12px / 24px): Due dates, italic sub-notes, empty states. Italics are part of this style.
- **Label** (Lora 500, 11px / 24px, `letter-spacing: 0.1em`, UPPERCASE): Section dividers ("OVERDUE", "TODAY", "COLLECTIONS"). The only uppercase style in the system.
- **Mono** (monospace, 11px / 16px): Keyboard shortcuts and code, such as commit hashes and cookie names. Nothing else.

### Named Rules

**The One Typeface Rule.** The selected typeface carries everything: headlines, body, buttons, labels, chips. No second display font. If a UI element needs differentiation, it gets weight, size, case, or letter-spacing, not a different family.

**The Baseline Rule.** Body line-height is 24px; row heights snap to 24px or 32px; section dividers are 24px tall. The page dot grid is printed at 24px. Every vertical measurement is a multiple of 4, and rhythm-critical ones are multiples of 24.

**The Spaced-Cap Label Rule.** Labels (11px) get `letter-spacing: 0.1em` and UPPERCASE. This is the only place the system uses uppercase. Don't apply it elsewhere; don't drop it from labels.

## 4. Elevation

Mostly flat. Depth is carried first by three quiet mechanisms: (1) tint, by stepping a surface one notch deeper than its parent (Surface Cream against Cream Paper, Subtle Border against Surface Cream); (2) hairline stroke (1px Border) between sections; (3) the printed dot grid showing through, which signals "this is the page surface, not a card." Cards never carry a shadow. Shadows are a **last resort** for overlays: popovers, menus, panels and modals that genuinely need to lift off the page.

### Shadow Vocabulary

- **Subtle** (`0 1px 2px rgba(68,68,61,0.06), 0 1px 3px rgba(68,68,61,0.08)`): The lightest lift. For grouped panels and raised controls, never cards. Pair with a 1px Border, never replace it.
- **Medium** (`0 4px 12px rgba(68,68,61,0.10)`): For popovers and menus that float above sibling content.
- **Overlay drop** (`0 8px 32px rgba(44,44,44,0.15)`): For modal overlays (search, keyboard-shortcuts dialog) floating over a dimmed page. Large, soft, warm-tinted; reads like a sheet of paper resting on the journal, not a glassmorphic chip.

### Named Rules

**The Quiet-Shadow Rule.** Shadows stay soft, warm-tinted, and low-alpha - Subtle, Medium, or Overlay only, no custom values. Tint and 1px Border remain the primary depth signals; a shadow supplements them, it does not replace the border. No hard, cool, or high-contrast drop shadows; no glassmorphism.

**The Page-Shows-Through Rule.** Cards, containers, and panels that sit on the body background must NOT cover the dot grid with an opaque fill except when explicitly elevated (overlays). The grid showing through is the system's primary signal that the surface is "the page."

## 5. Components

### Buttons

- **Shape:** Large is 40px tall with a 6px radius (`rounded.sm`). Medium (32px), small (24px, 13px text) and extra small (20px, 11px text) use 4px (`rounded.xs`). A left icon sits 8px before the label.
- **Primary:** Ink fill (`#44443d`), Cream Paper text, Lora 14px. Reserved for the main confirming action; one per view.
- **Secondary:** Transparent fill, 1px Border, Ink text. The default medium-emphasis action.
- **Tertiary (ghost):** No fill, no border; Ink text, hover reveals a Subtle Border tint. For low-emphasis inline actions.
- **Destructive:** Transparent fill, 1px Warm Brick Red border, Brick Red text (and icon). For delete / clear-data actions.
- **Disabled:** Subtle Border tint fill, Ink at ~40% opacity, `cursor: not-allowed`. Applies to any variant.
- **Hover / Focus:** No transform. State conveyed through a 150ms opacity or background-tint change; a Subtle shadow is permitted on raised primary buttons but is not required.

### Task Row (signature)

- **Layout:** One dot-grid cell (24px) min-height, growing with wrapped titles. Drag handle (hidden until row-hover), 24px mark column, serif title (14px), date and label chips.
- **Mark:** Bullet Journal notation by default: a dot for a task (colored by priority), `×` when done, `-` for a note, `○` for an event. Settings > Appearance > Show checkboxes instead of dots swaps the dot for a 12px square with 3px radius and a 24px hit area (done = Ink fill with Cream check). The mark only completes; it never opens details. Board card titles and the detail panel always use the square checkbox.
- **Selected state:** `--planner-task-selection-bg` background.
- **Hover:** `--planner-task-hover-bg` background.
- **Completed state:** Title gets `line-through` and opacity 0.35.

### Navigation Link

- **Shape (desktop):** A folder tab sitting on the bar's bottom edge: 36px tall for text and icon-left, 52px for icon-above; square sides, 6px top corners, no bottom edge. Narrow rows reduce horizontal padding.
- **Default:** Transparent border on Surface Cream, Ink text.
- **Hover:** Neutral 300 in light themes; a darker tint in dark themes. No transforms.
- **Active (desktop):** 1px subtle border on left, top and right, filled with the page color and overlapping the bar border by 1px so the tab opens into the page. `font-weight: 500`. No shadow, no stripe, no red.
- **Shape (phone):** Mirrored folder tab on the bottom bar's top edge: square top, 6px bottom corners, no top edge.
- **Active (phone):** Same as desktop, mirrored: 1px subtle border on left, bottom and right, filled with the page color, overlapping the bar border by 1px.

### Chips (labels)

- **Style:** Subtle Border at 40% alpha, Ink text, 6px radius, padding `0 8px`, 11px font, 20px line height.
- **Metadata chips** (dates, tags, collections in rows and cards): 4px radius, Subtle Border tint at 30% with a 1px border at 50%, optionally split into two halves.
- **Task metadata:** Use a short recurrence label and keep the full rule in the tooltip. Task dates default to numbers, with the year shown only outside the current year. The Daily heading format is an independent setting.
- **Custom fields:** One chip in two halves: a 12px icon and the field name on the tint, the value in Ink on the plain half. A field may have a color, picked with the collections' color picker: it replaces the first half's tint at 24%, the highest that keeps Ink text above 4.5:1 with any color in every theme. The border of both halves takes the same color. An underlined value is a link; the whole chip opens it in a new tab and never opens or drags the task. Long values truncate, with the full text in the tooltip. A field with several values shows one chip per value, side by side in the order they were added. Chips use the same order and style in rows, board cards and the detail panel.

### Recognised words (natural input)

Every field where a task is typed (`NaturalInputField`) shows what it understood while the user writes.

- **Keys:** `#` introduces a tag, spelled as the task row shows it. `@` introduces a collection, which has no symbol on screen. A number alone (`#630`) stays in the title, and so does the name of an archived collection.
- **New names:** A `#name` or `@name` that does not exist yet is recognised too, as one word, and saving the task creates it. A collection that exists wins over a new one.
- **Tint:** Recognised words get Subtle Border at 70% alpha behind them, 3px radius. The text colour does not change, and neighbouring parts stay separate. The tint never moves the text or the caret.
- **Slots:** A row of eight below the text, always in this order: date, time, duration, deadline, collection, tag, priority, repeat. Icons: `Calendar`, `Clock`, `Hourglass`, `AlarmClock`, `Folder`, `Tag`, `Flag`, `Repeat`. The row wraps when it does not fit.
- **Empty slot:** The 12px icon alone, Ink Light at 45%.
- **Lit slot:** A 20px Subtle Border pill, 8px radius, no border: icon, value in 11px Ink, x button. The value reads as it will on the task row, except priority, which reads `P1` to `P3`. Each typed tag has its own pill.
- **New mark:** A pill whose tag or collection does not exist yet has a 10px `Plus` icon right before the value. Its tooltip and accessible name read "New tag" or "New collection". Nothing else announces it.
- **The x:** Undoes that recognition, so the words go back into the title. On a new name it is how the user refuses: nothing is created. Focus stays in the text.
- **Editing a title:** Only words typed during this edit are recognised. What the title already said stays plain text.
- **When it shows:** Always in the Quick Add dialog. Elsewhere only while the field has focus and something is recognised.

Kinds differ by icon only, because the palette forbids a colour per kind.

### Inputs / Fields

- **Style:** 1px Border, 8px radius, Cream Paper background, Lora 13–14px, Ink text, 40px tall. A leading icon (e.g. search `⌕`) sits 8px before the value.
- **Focus:** Border darkens to Ink. No glow, no ring.
- **Error:** Border to Warm Brick Red, plus Brick Red help text below. No background tint, no icon.
- **Help text:** Ink Light caption below the field; swaps to Brick Red in the error state.
- **Select:** Same shell as a text input with a trailing chevron. A styled native `<select>`, not a bespoke popup.
- **Caret animation:** The active task-input gets a 1.2s caret-blink keyframe (`caret-color` transitions Ink → transparent), reinforcing "you're writing in this journal."

### Checkbox, Radio, Toggle

- **Checkbox:** A real 16px box, 4px radius, 1px Border. Checked = Ink fill with a Cream check glyph. Used for multi-select settings and task-list options ("Show completed"). Task completion uses the mark defined under Task Row.
- **Radio:** A 16px circle, 1px Border. Selected = Ink ring with a small Ink center dot.
- **Toggle:** A pill switch (`role="switch"`). Off = Subtle Border track, Cream knob; On = Ink track, Cream knob. 150ms ease. For binary on/off preferences.
- These wrap a real underlying `<input>` for accessibility; they are the sanctioned custom controls (the "no custom controls for flavor" rule still bars one-off inventions beyond this set).

### Status Pills

- **Style:** Pill (8px radius), Lora 11–12px, tinted background + matching text. One per status.
- **Values:** Open (Subtle Border tint), In progress (Annotation Blue tint), Done (Soft Moss tint), Blocked (Warm Brick Red tint). Distinct from priority bullets and label chips.

### Overlay Panel (modals)

- **Surface:** Cream Paper, 8px radius, 1px Subtle Border, padding `24px 32px`.
- **Backdrop:** `rgba(44,44,44,0.3)` with a 2px backdrop-blur. The blur is intentional and minimal; not glassmorphism.
- **Shadow:** The single overlay drop (see Elevation).
- **Dismissal:** Click backdrop or Escape. No close X by default; if needed, it's a serif "Close" button, not an icon.

### Habit Day Dot (signature)

One 24×24px cell holds one 8px dot. The same dot renders in both habit views — the
month timeline and the calendar grid — so a habit reads identically in each.

- **Empty:** 1px subtle border, transparent fill.
- **Half:** bottom half filled with Ink Lighter, 1px subtle border. Reserved for a
  parent habit whose sub-habits are only partly done that day. A habit without
  sub-habits is never half.
- **Full:** Ink Lighter fill, no border.
- **The Chain Rule:** Consecutive days with any progress — full **or** half — are
  joined by a 2px Ink Lighter connector drawn from cell edge to cell edge, reading
  as one unbroken stroke. The connector IS the chain visualization; no flame icons,
  no streak counters overlaid. Only an empty day breaks the chain: partial credit
  still keeps the run alive.
- **Future:** Renders as empty grid space, no cell drawn, not clickable.

Implemented once in `HabitDot` and `HabitMonthGrid`; the styleguide specimen drives
those same components rather than copying them.

## 6. Do's and Don'ts

### Do:

- **Do** lay every vertical measurement onto the 24px (or 4px sub-step) grid. Row heights, line heights, label heights, paddings.
- **Do** use the selected typeface for every text element, including buttons and labels.
- **Do** let the dot grid show through. If a section sits on the body background, do not opaque-fill it.
- **Do** convey depth with tint (Cream → Surface Cream → Subtle Border) and 1px Subtle Border hairlines, not shadow.
- **Do** reserve Warm Brick Red for state that requires the eye to stop: overdue, P1, error, active caret. Keep it under 10% of screen surface.
- **Do** render counters and metrics in the Numeric style (Lora 600, 56px, tight letter-spacing) when they earn the weight.
- **Do** use the Chain Rule to join consecutive completed habit days into a single unbroken stroke. The connected run is the chain.
- **Do** style labels as UPPERCASE with `letter-spacing: 0.1em` at 11px. That treatment belongs to labels and nothing else.

### Don't:

- **Don't** use `#fff` or `#000`. See the No-Pure Rule.
- **Don't** add fonts beyond Lora, Playpen Sans and Hubballi. No Inter, no system-ui stack, no SF Pro.
- **Don't** use Warm Brick Red as a decorative trim, a hover background on a benign control, or a hero band. It is a state color, not a brand color.
- **Don't** invent custom shadow values or use hard/cool drop shadows. Shadows are limited to the Subtle, Medium, and Overlay tokens, kept soft and warm, and always supplement (never replace) tint and the 1px Border.
- **Don't** use Pencil Orange or Annotation Blue beyond priority data (see the Tertiary Restraint Rule) and the In progress status pill. They are not free accent colors.
- **Don't** cover the dot grid with opaque card fills on the body surface. The page must read through.
- **Don't** apply `border-left` or `border-right` greater than 1px as a colored stripe on rows, cards, or callouts. Side-stripe borders are forbidden.
- **Don't** use `background-clip: text` with a gradient on any heading or numeric readout. The Numeric style is solid Ink.
- **Don't** reach for a modal first. Inline progressive disclosure (task detail panel, quick-add inline) is the default; modals are for search, shortcuts, and confirmations only.
- **Don't** invent custom form controls "for flavor" beyond the sanctioned set (Button, Input, Select, Checkbox, Radio, Toggle, Chip, Status Pill). The system already departs from category convention through type and surface; controls should be quiet.
- **Don't** add bounce, elastic, or spring motion. Transitions are 120–200ms, ease-out, no overshoot.
- **Don't** swap the dotted-paper body background for a flat fill. The grid is the page; without it, the metaphor breaks.

## 7. Screens

Only the behaviour a screen's code does not make obvious. Visual rules are in sections 2 to 5.

### Layout and navigation

- **Page column:** Every page sits in one centered column, `--container-page` (720px), fluid below that. Boards scroll sideways inside it. No page sets its own max width. Planner menu > Full width (`v f`) sets `--container-page: 100%` on the shell, widening the column and moving the top bar tabs and actions with it.
- **Board card width:** Daily, Inbox and Collections share 264px columns (11 dot-grid cells, 24px apart) in every board presentation, including full-width pages. Columns shrink only when the containing pane is narrower; additional columns scroll inside the board instead of stretching cards.
- **Column paging:** A board column shows 10 top-level cards, each with its subtasks. A small secondary Load more button below the last card adds 10 and disappears when nothing is held back. Header counts always show the column's full total. A card added or dragged into a column lands after the shown cards and stays visible. The limit resets on reload and when the collection, grouping or date range changes. List and calendar views show everything.
- **Card subtasks:** A card starts closed: title, a two-line description, the progress bar, then a footer with the priority chip, then the list rows' date/time chip, `#tag` chips and custom field chips. A caret at the end of the progress row, the list rows' chevron with a 24px hit area (44px on touch), shows and hides the subtask rows. Open cards stay open through drags and sync until a reload.
- **Inbox focus:** Opening Inbox does not focus the new-task field. Clicking the field or the page background still starts typing.
- **Date chips:** Visible task dates carry a small calendar icon so numeric dates cannot be mistaken for subtask progress. Time-only chips omit it.
- **Card priority:** P1, P2 and P3 cards color their own checkbox's 1px border (softened to 75%, no fill) red, orange or blue and tint the card 8% with the same color, plus the `!N` chip. A completed card keeps the ink checkbox. P4 cards stay neutral. Nothing moves or resizes.
- **Card surface:** 3px radius, card tint, 1px hairline in a slightly darker shade of the fill (of the priority color on prioritized cards). The card whose details are open gets a 7% ink tint and a soft ink hairline, mixed over the priority tint when it has one.
- **Card dates:** Due and completion dates use the user's numeric or text date preference. They use the task list's meta chips, filled with the page's paper color on cards; a calendar marks due dates and a check marks completion dates.
- **Top-level:** One top bar with Daily, Inbox and Habits, plus Collections on phones. Desktop reaches collections from the sidebar. The bar background and border span the window; the `BulletPlanner` wordmark sits above the sidebar, 24px from the window edge, and takes the expanded sidebar's 240px. The tabs start on the page column's left edge, and version, search and the Planner icon end on its right edge.
- **Collections tab (phones):** The fourth tab opens the collections drawer over the current screen instead of navigating. It shows as active on the landing and inside a collection.
- **Planner menu:** The Planner icon opens the only menu: app name and version, account name and email, Show (completed tasks, completed tasks last, notes), Theme swatches, Settings, Help, keyboard shortcuts (desktop), admin destinations (admins), the update notice when a new version is ready, and Logout. The icon shows the active tint on Settings, Help, Admin and Styleguide.
- **Active state:** See Navigation Link.
- **Style:** Account preference offers Text only, Text right (icon left, default) or Text below (icon above). Settings > General and the bar's context menu change the same preference.
- **Desktop:** 48px bar for text and icon-left, 64px for icon-above. The version shows only while the row has 720px or more, the wordmark included.
- **Mobile:** At 640px and below the bar moves to the bottom as one 64px row: four primary destinations and the Planner icon. The bar mirrors the desktop top bar: folder tabs hang from the bar's top edge, square top, 6px bottom corners, the active tab filled with the page color and overlapping the bar border so it opens upward into the page. Icons sit above labels; tab icons share one line through CSS subgrid rows, each icon + label group is centered vertically, and the 36px Planner button is centered on those groups. Search joins the Planner menu; the wordmark hides.
- **Page toolbar:** Always on the title row, 24px after the title; the title truncates first. Order: navigation (Today, previous, range picker, next on Daily; `Group: X` on Collections and Inbox when showing Columns), a 1px divider, then `View ▾`. Every toolbar control, including `View ▾` and `Group: X ▾`, is the same small secondary button as Today (20px high, 11px text, 1px border); range labels use regular weight. On touch screens each button keeps a 44px hit area without growing. Menus show each shortcut on the right in ink-light (`v l`). View holds Layout (List, Columns; Table and Calendar in phase 2), Style (segmented Notebook | Cards with icons), Range (named presets on List, `DAYS 1-6`, `WEEKS 1-3`, `MONTH` pills on Columns, the active pill filled with ink, unavailable ones disabled) and Actions. When the row tightens it sheds, in order: compact date (`13-15/11`), then the Today button (moves into the picker). Overlay drop-shadow only on the open panel.
- **Phone toolbar:** At 640px and below the toolbar leaves the title row for a 48px bar between the page and the bottom navbar; View opens a bottom sheet with the same sections and no shortcut hints. Full width is desktop only, since phones already use the whole width.
- **Icons:** Daily is a plain square with a filled top band and the bold day number. Inbox is the inbox tray.
- **Rhythm:** Navigation dimensions use the 4px sub-grid. Page spacing retains the 24px baseline.

### Daily

- **URL:** `/daily/:view` holds the layout (List or Columns). `/daily` reopens the last one used in that browser.
- **Overdue:** A List range that includes today starts at today; earlier days with open tasks appear as overdue, each under its own day.
- **Month:** The Month range on List is a month log, not a longer list.

### Habits

Timeline (default) or Calendar, saved per browser. Timeline steps by week, Calendar by month. Habit days follow Habit Day Dot.

### Settings

One route per section: `/settings/general` (navigation style, language, time zone, date formats, account data), `/settings/appearance` and `/settings/integrations` (connected apps, API tokens). An unknown section falls back to General.

### Collections sidebar

On desktop the sidebar is always there, on every signed-in screen, expanded or collapsed. It never floats over content. On phones it is a drawer.

- **Desktop (641px and up):** A panel on the window's left edge, below the top bar, in the page color with no border and no shadow: the 24px space before the content separates them. It starts expanded, and the browser remembers the state. Both widths are whole dot-grid cells, so the content stays on the dots. The page column stays centered in the window while there is room, and otherwise starts 24px to the right of the sidebar. In Full width it takes all the space that is left. The top bar does not move when the sidebar collapses, so its tabs line up with the content of the expanded state.
- **Expanded (240px):** The folder, the Collections title, the add button and the tree. The folder icon starts on the wordmark's left edge, 24px from the window, and the top-level color dots are centered on the folder. The title and the names start 48px from the window.
- **Collapsed (48px):** The folder and one color dot per collection, in tree order and without indentation. A collection with children has the same chevron as in the expanded sidebar, in the same place, and both states share which branches are open. The name is in the tooltip. Clicking a dot opens the collection, and the open one has the active tint, 32px wide and centered on the dot. A long list scrolls without a scrollbar.
- **Toggle:** The folder next to the title, open when expanded and closed when collapsed, or `g c`. The folder stays in the same place in both states and keeps focus. Nothing else changes the state: not a pick, a click outside, Esc or a route change. The sidebar never takes focus on its own.
- **Phone (640px and below):** The Collections tab or `g c` opens a modal drawer over a scrim. It is closed on arrival, 280px wide (85vw at most) with a 1px border on its edge, and also covers the bottom bar. Focus moves inside and stays there, and the close button is 44px. Picking a collection (the current one too), Split, a tap on the scrim, Esc or any route change closes it. Collapse, color, rename, add and delete keep it open. A name being typed is saved when it closes, and focus returns to the tab on Esc or the close button.
- **Esc:** Closes one layer at a time: menu, dialog or name field, then the drawer on phones, then task details.
- **Rows:** The selected link is semibold with the active tint, which starts 8px before the folder icon's left edge. A collection with children has a chevron 24px to the left of its color dot (right when collapsed, down when expanded). It appears when hovering that collection or its children, on keyboard focus, and always on touch screens. Collapsed collections are remembered per browser. Clicking a color dot opens the color picker.
- **Scrollbar:** Only the list scrolls. Its thumb stays hidden until the pointer is over the list or keyboard focus is inside it, and a stable gutter keeps rows from shifting.

### Collections split view

The open collection fills the page column (720px, or 100% with Full width), like every other screen. The tree lives in the collections sidebar.

- **Split panes:** At 768px and wider, right-clicking a collection offers Split vertically and Split horizontally. Each pane scrolls on its own and has a close button. In a narrow pane the header controls drop to a second 24px row, so the title keeps its room. The close button stays at the pane's right edge. Other screens do not offer them. On the landing, both open the collection.
- **Title menu:** Clicking the active collection title lists its child collections and Add sub-collection.
- **Landing:** `/collections` shows the page title, "Select a collection" and a New collection button, which shows the tree with the name field ready. Phones also have Open collections.

### Detail panel

One panel opens any task, note or event from Daily, Inbox, Collections and board cards (plain click on a noninteractive part of the row or card, the `o` key on a focused row or card, or Open details in its menu). The URL carries it as `?task=<id>`.

- **Layout:** non-modal overlay at the right edge above 640px, 320px to 460px wide, with a 1px left border, page background and overlay shadow. Opening it never changes the underlying page width, position or board scroll. At 640px and below it is a modal bottom sheet: 56px top gap, 12px top radius, overlay shadow, 40x4 grab handle, `--planner-backdrop` scrim, focus kept inside.
- **Header (sticky, bottom border):** parent breadcrumb in 12px ink-light (a Back link on phones), italic save state (Saved, Saving..., Unsaved changes, Not saved, Updated elsewhere), then three 24px icon buttons (44px on phones): the share split button, Open full page and close. Then the square checkbox (12px, 3px radius, same as task rows) centered on the first line of the 20px/600/1.35 title, which edits inline. Then the Full content / Only tasks segmented radiogroup (11px, 20px tall, active = ink fill with cream text; full-width 2 columns, 36px tall on phones).
- **Full content:** properties as a 96px-label definition list with 24px rows, phones included: Status pill, Collection chip with its section, Progress as the board card's thin moss bar with an "N of M" label (or "No subtasks"), then Type, Date (with time or duration), Repeat, Deadline (with time), Priority and Tags (each prefixed with # in the tag's color) in the task list's chips, a short friendly placeholder per field when empty ("Someday", "Just once", "No rush", "When you can", "No status yet", "No tags yet"). Every value except Progress and Claim, empty ones included, is a button that looks like its chip: a tint on hover, the focus ring on focus, and on phones a tap area at least 44px wide that stays inside its 24px row. It opens its picker in a popover beside it: an option list for Status, Collection, Type and Priority, the date picker for Date, Repeat and Deadline (the last two on their own screen), and the tag picker. Escape closes the picker and gives focus back to the value. Fields comes last: each custom field chip with a pencil beside it, then an "Add field" text button. Both open the same popover. Then the description (14px, line height 1.6, headings 15px/600), subtasks not embedded in it under an uppercase 12px "Other subtasks" label, and Activity with comments.
- **Only tasks:** "N of M done" with a 96x4px moss bar next to the toggle, and the whole descendant tree indented 24px per level.
- **Task rows in the panel:** 28px min height (44px on phones), 8px gap, 12px square checkbox with 3px radius and an invisible 24px (44px touch) hit area; done = ink fill, cream check, line-through ink-light title. The checkbox only completes; the title opens that subtask.
- **Editor:** formatting through a bubble menu on selection (overlay surface) plus markdown input rules and keyboard shortcuts. Conflicts and failed saves show a bordered notice with explicit choices; nothing is lost silently.

### Task menu

Right click, or More options on a card, opens the same menu on Daily, Inbox, Collections and boards.

- **Order:** Open details, Open full page, Complete or Reopen and the next stage; Copy link, Copy ID; Status, Collection, Type, Set date, Priority, Tags, Custom fields; Add above, Add below, Indent, Unindent; Delete. Notes and events leave out Complete and the next stage.
- **Properties:** Status, Collection, Type and Priority open submenus with a check on the current value. Set date, Tags and Custom fields open a panel beside the menu, with the same forms as the detail panel.
- **Tag picker:** a search field over the user's tags. Each one turns on or off at once and the picker stays open. A name no tag has can be created from the last row, which also adds it to the task. Enter turns the tag with that exact name on or off, goes to the first match of a partial name, or creates the tag when nothing matches.
- **Priority options:** P1, P2 and P3 in the priority colors, then None.
- **Failed edits:** the value goes back to what it was and the app notice says which property could not be changed.

### Task page

The same item on a page of its own at `/task/<id>`, for long descriptions and shared links. It opens from the panel's Open full page button and from Open full page in the item's menu. Back returns to the screen it came from. Unsaved description text moves along. The panel stays the default.

- **Layout:** a 960px column (Full width still spans the window). Properties, edited as in the panel, and description on the left, subtasks and Activity on the right, 3 to 2 with a 48px gap. The right side drops below the left one when both do not fit, so phones get one column.
- **Header (sticky):** breadcrumb in 12px ink-light (collections from the outermost one, section, parent tasks; everything but the section is a link), save state and share split button. The checkbox and title sit below it as in the panel. No Full content / Only tasks toggle, since both are on screen.
- **Subtasks** and parent links open their own task page, not the panel.
- **Share split button:** the link icon copies the page link at once. The arrow beside it opens a menu with Copy link and Copy ID, also in the item's menu. The app notice confirms with "Link copied" or "ID copied", or says "Could not copy".
- A signed-out visitor to a shared link signs in first and then lands on the task.

### Pull to Refresh

- **What:** on touch screens, pulling down at the top of a signed-in page reloads its data. The page itself never moves; only the indicator does.
- **Indicator:** a small round disc on `--planner-overlay-bg` with a 1px Border and no shadow, centered under the top bar, above the sticky page header. Its icon turns with the finger, in Ink Light until letting go would refresh and in Ink from then on, never the accent. It spins until the data is on screen.
- **Failure:** a short text replaces the icon for a moment. The data already on screen stays.
- **Motion:** 120-200ms ease-out, no bounce. With reduced motion the icon does not spin and the disc does not slide.
- **Gesture limits:** a sideways swipe, a hold (which picks up a task), a scrolled pane, a focused text field and offline never start a pull.
