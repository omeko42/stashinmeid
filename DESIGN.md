# StashinMe — Design System (`DESIGN.md`)

> Single source of truth for StashinMe's visual language, inspired by Google Labs `stitch-skills` (`design-md` methodology).

## 1. Visual Theme & Atmosphere
- **Mood**: *Calm Editorial Fintech* — quiet precision, generous whitespace, humane micro-copy, and effortless scannability across every screen size (360px phone, 768px tablet, 1024px compact/zoomed laptop, 1440px+ desktop).
- **Philosophy**: High signal-to-noise ratio. Every card earns its pixels through tonal elevation rather than noisy borders or walls of verbose text. When horizontal space tightens, long labels gracefully step down to crisp icons + concise text or tooltips — **never** ugly mid-word truncation (`BRI...`) or wrapped table headers.

## 2. Color Palette & Functional Roles

### Dark Theme — *Obsidian Slate* (`[data-theme="dark"]`)
| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg` | `#090d11` | App backdrop with subtle breathing depth |
| Surface 1 | `--surface-1` | `#10161d` | Primary elevated cards, sidebar, modals |
| Surface 2 | `--surface-2` | `#161e27` | Recessed inputs, segmented tracks, table headers |
| Surface 3 | `--surface-3` | `#1e2833` | Active hover fills, progress tracks |
| Hairline | `--line` | `#232f3b` | Subtle card & row dividers |
| Strong Border | `--line-strong` | `#334353` | Hover borders, active popovers |
| Primary Ink | `--text` | `#eef3f6` | Headlines, currency figures |
| Muted Ink | `--text-muted` | `#8c9da9` | Secondary descriptions, table labels |
| Faint Ink | `--text-faint` | `#627380` | Metadata, timestamps, placeholders |
| Brand / Inflow | `--brand` | `#22c58b` | Primary CTA, positive cashflow, active indicators |
| Outflow / Danger | `--out` | `#f26670` | Expenses, destructive actions, urgent dues |
| Due / Cash Accent | `--due` | `#eda63b` | Debt balances, cash icon, due badges |
| Info / Non-Cash | `--info` | `#5e92f3` | Bank/e-wallet/crypto accent, payoff simulator |

### Light Theme — *Porcelain Mint* (`[data-theme="light"]`)
| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg` | `#f4f7f5` | Soft cool-paper canvas (never harsh `#fff` glare) |
| Surface 1 | `--surface-1` | `#ffffff` | Crisp elevated cards & sidebar |
| Surface 2 | `--surface-2` | `#edf2ef` | Inputs, segmented tracks, table headers |
| Surface 3 | `--surface-3` | `#e1eae5` | Active hover fills |
| Hairline | `--line` | `#dde5e1` | Subtle dividers |
| Strong Border | `--line-strong` | `#c1cfc8` | Hover & popover outlines |
| Primary Ink | `--text` | `#0f1714` | Primary headings & figures |
| Muted Ink | `--text-muted` | `#56655f` | Secondary copy |
| Faint Ink | `--text-faint` | `#83938d` | Metadata & placeholders |
| Brand / Inflow | `--brand` | `#0d9668` | Primary CTA & positive cashflow |
| Outflow / Danger | `--out` | `#dc3f4d` | Expenses & destructive actions |
| Due / Cash Accent | `--due` | `#c2780a` | Debt balances & cash badge |
| Info / Non-Cash | `--info` | `#2563eb` | Non-cash & simulator accent |

## 3. Typography & Numeric Precision
- **UI Copy**: `Geist Sans` (`--font-geist-sans`) with tight tracking (`-0.015em`) on headings.
- **Financial Figures**: `Geist Mono` (`--font-geist-mono`) via `.tnum` (`font-variant-numeric: tabular-nums`) so rupiah columns align vertically and never jitter on update.
- **Fluid Hero Balance**: `clamp(1.85rem, 4.6vw, 3.15rem)` prevents large numbers from overflowing or wrapping awkwardly on 360px phones or 150% zoomed desktops.

## 4. Adaptive Layout & Icon-First Ergonomics
1. **Consistent Height Rhythm**: All toolbar inputs, segmented controls, filter buttons, and action buttons share `h-9` (`36px`) on compact toolbars and `h-10` (`40px`) in forms.
2. **Card Radii**: `rounded-2xl` (`16px`) for primary hero/section surfaces, `rounded-xl` (`12px`) for nested panels/cards, `rounded-lg` (`8px`) for buttons/inputs/chips.
3. **Progressive Disclosure Across Gadgets**:
   - **Mobile (`< 640px`)**: Single-row compact controls; icon-only secondary actions with `aria-label` + `title`; bento 2-col KPI splits instead of giant vertical stacks; stable 5-slot BottomNav; horizontal scrollable pill sub-tabs below page headers.
   - **Tablet & Compact/Zoomed Laptop (`640px–1279px`)**: Hide low-priority secondary table columns (e.g. `Tenor`) until `xl:` (`1280px+`) so primary titles & amounts always stay readable; wrap dense tablists cleanly instead of clipping horizontally; switch 2+1 analytics grids at `xl:` so charts never get crushed.
   - **Desktop (`1280px+`)**: Full multi-column ledger tables, collapsible sidebar rail (`w-60` / `w-[4.5rem]`), full labels alongside icons.
4. **Motion Discipline**: Zero `AnimatePresence mode="wait"` on live numeric KPIs (prevents blank/blinking numbers during scope or filter switches); disable Recharts path morphing (`isAnimationActive={false}`) to eliminate ghost spikes on empty/filtered datasets; reserve smooth springs for tactile indicators (`layoutId` pills, modals, drawers).
