# Design system

Calm, warm, data-first workspace. One orange accent; everything else is quiet.

## Tokens (app/globals.css, Tailwind v4)
```css
@theme {
  --color-canvas: #F6F5EE;      /* page background */
  --color-surface: #FFFDFC;     /* sidebar, cards, tables */
  --color-muted-surface: #F2ECE4; /* segmented control, chips */
  --color-line: #EDE9E1;        /* 1px borders */
  --color-field: #8A857B;       /* input borders, 3:1 or better */
  --color-ink: #130F07;         /* text */
  --color-ink-muted: #6E6B65;   /* secondary text */
  --color-accent: #F2471A;      /* logo, icons, progress; never text */
  --color-accent-strong: #C2350E; /* button fill, accent text */
  --color-accent-soft: #FBECE5; /* active nav */
  --color-dark: #281304;        /* page's main action */
  --color-success: #17735A;
  --color-warning: #8A5A00;
  --color-warning-soft: #FBF0D5;
  --color-danger: #B42318;
  --color-info: #1F5AA6;
  --color-info-soft: #E6EEF9;
  --radius-control: 10px;
  --radius-card: 14px;
}
```

Text needs 4.5:1 contrast and control borders 3:1 (WCAG AA). Check any new colour pair.
In shadcn components, `accent` means a grey hover fill. Here it is the brand orange, so use
`muted-surface` for hover.

## Type
Inter via next/font. Sentence case; uppercase only for table headers (11px, tracking .04em).
Page title 28/34 bold. Stat value 22 bold. Body 14. Secondary 12-13. Numbers use tabular-nums.

## Layout
- Fixed sidebar 212px: logo, "New proposal" button, nav, then settings and user at the bottom.
- Top bar 70px: page name, centred search, actions.
- Content padding 32px (16px on mobile). Spacing steps of 4px.
- Page order: title + one-line description with actions on the right, row of 4 stat cards,
  segmented filter + search, then the table card.
- Mobile: sidebar becomes a drawer, stats 2 per row, table rows become stacked cards.

## Components
- Button: 40px high. primary (accent-strong), dark (one per page), secondary (surface + line), ghost.
- Nav item: 36px; active = accent-soft fill, accent-strong text.
- Stat card: label 12 muted, value, caption 11 muted. Border, no shadow.
- Segmented filter: muted-surface track, selected item on surface, count beside label.
- Table: surface card, row height 52px, two-line first column (name 14 medium, detail 12 muted),
  40px rounded initial avatar, right-aligned values, no zebra stripes.
- Chip: muted-surface, 11px medium, 6px radius.
- Action list (Overview): one row per proposal with its name, a chip that says why it waits, and one secondary
  button named after the next step. The button opens the proposal; nothing is changed or sent from the list.
- Chart: plain elements and tokens, no library. Bars up to 16px wide with a 2px gap and 4px rounded tops,
  1px line gridlines, one axis. Two series use info then accent, a pair that passes colour-blind checks
  (accent with success does not). Always with a legend, values on hover and a "Show as a table" view.
- Shadows only on menus, modals and chart tooltips.

## Proposal mapping
- Stats: Total, Pending approval, Sent, Accepted.
- Columns: Proposal (company, client), Status, Owner, Updated, Price.
- Status chips (always with text): Draft neutral; Pending approval amber #8A5A00 on #FBF0D5;
  Changes requested accent-strong on accent-soft; Approved and Sent blue #1F5AA6 on #E6EEF9; Accepted success;
  Declined and Send failed danger.
- Client proposal page: no sidebar, single column up to 720px.
