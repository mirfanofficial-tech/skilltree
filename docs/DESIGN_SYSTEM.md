# skillTree Design System

**Editorial Forest** — the single reference for colour, type, motion, components
and accessibility. Everything here maps to code that already exists; it
describes the shipped system rather than introducing a second one.

---

## 1. Principles

1. **Proof over promises.** Every section shows a concrete outcome (a project,
   a number, a trainer, a review) instead of generic marketing copy.
2. **Finishing, not collecting.** Layouts favour one clear next action per
   screen, not a wall of options.
3. **Calm motion.** Motion explains hierarchy. Nothing loops, bounces or
   competes with reading.
4. **Legible by default.** Buttons, badges and body copy must pass contrast in
   both themes before a screen ships.

---

## 2. Colour

Source of truth: `tailwind.config.js`. The visual direction is a warm bone
canvas, deep forest greens, a lime highlight used sparingly, and warm ink
neutrals. Avoid purple/indigo — the old ramp is gone.

### Canvas and ink

| Token | Hex | Use |
| --- | --- | --- |
| `canvas` | `#f6f4ec` | Light-mode page background |
| `canvas-soft` | `#fbfaf5` | Floating nav, cards on tinted sections |
| `ink-50` → `ink-200` | `#f5f7f6` → `#ccd9d3` | Borders, subtle fills |
| `ink-300` → `ink-500` | `#a4b8ae` → `#567366` | Muted copy, eyebrow numerals |
| `ink-600` → `ink-800` | `#40594e` → `#25352e` | Secondary copy, icons |
| `ink-900` | `#15211c` | Primary copy on light |
| `ink-950` | `#08120e` | Dark canvas, dark cards, dark CTAs |

> Legacy `slate-*` utilities are aliased to the **ink** ramp, so older screens
> and dashboards inherit the warm neutrals without a class-by-class rewrite.
> New code should use `ink-*`.

### Brand ramp (`brand-*`)

| Token | Hex | Use |
| --- | --- | --- |
| `brand-50` | `#eefbf3` | Tinted fills, badge backgrounds |
| `brand-100` | `#d5f5e2` | Icon chips on light |
| `brand-200` | `#aee9c9` | Borders, subtle accents |
| `brand-300` | `#78d6a9` | Dark-mode accent text |
| `brand-400` | `#41bd85` | Dark-mode accent hover |
| `brand-500` | `#1ea36c` | Focus rings |
| `brand-600` | `#12855a` | Hover surfaces |
| `brand-700` | `#0f6b4b` | Primary button, link/heading accent |
| `brand-800` | `#10553d` | Primary hover |
| `brand-900` | `#0f4633` | Logo mark, dark feature panels |
| `brand-950` | `#052a1e` | Darkest forest panels |

### Accent (`accent-*`)

| Token | Hex | Use |
| --- | --- | --- |
| `accent-100` / `200` | `#efffc0` / `#e0ff85` | Lime hover fills |
| `accent-300` | `#d4ff4f` | Highlight text on dark, secondary buttons |
| `accent-400` | `#c2f11f` | Small decorative dots, underline |

Lime is **emphasis only** — never body copy on light backgrounds.

### Status and contrast rules

- Status: emerald (success), amber (warning), rose (danger), sky (info) —
  `*-700` label with `*-50` fill in light mode; `*-300` with `*-950` in dark.
- Primary buttons: `bg-brand-700 text-white`.
- Secondary buttons: `bg-accent-300 text-ink-950`.
- Outline/ghost buttons use `ink` text on `canvas`/white — never white on white.
- On dark panels use `ink-300` or lighter for small copy; on light backgrounds
  the lightest small copy is `ink-500`.
- Body copy meets 4.5:1; large text and UI borders meet 3:1.

---

## 3. Typography

- **Families:** Inter (body, 400–700) + Bricolage Grotesque (display, 400–800),
  imported in `src/index.css`.
- **H1 / hero:** `font-display` with fluid sizing up to ~4.35rem,
  `leading-[0.98]`, `tracking-[-0.03em]`.
- **Section titles:** the `.section-title` component — `font-display`,
  `text-[2rem] sm:text-[2.5rem]`, `font-semibold`, `leading-[1.05]`.
- **Card titles:** `font-display text-base/lg font-semibold`.
- **Body:** `text-sm/text-[15px] leading-relaxed`; supporting copy uses
  `.section-lead` (`text-ink-500`, dark `text-ink-300`).
- **Eyebrow:** `.eyebrow` — pill with `text-[11px] font-semibold uppercase
  tracking-[0.18em] text-brand-700`.
- Prose stays under ~75 characters via `max-w-xl` / `max-w-2xl`.

---

## 4. Spacing and layout

- Page shell: `.container-page` (`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8`).
- Public sections: `py-20`, tinted alternating bands via `canvas-soft` /
  `ink-900/40`.
- Nav: sticky floating pill — `rounded-full`, `h-16`, `backdrop-blur-xl`,
  `shadow-nav`; mobile panel is a `rounded-[1.75rem]` sheet.
- Footer: full-width dark `ink-950` band with content constrained to
  `max-w-7xl`. Major CTAs remain large rounded dark panels
  (`rounded-[2rem]` to `rounded-[2.5rem]`).
- Radii: controls `rounded-xl`/`rounded-full`, cards `rounded-3xl`,
  feature panels `rounded-[2.5rem]`, badges/pills `rounded-full`.
- Motif: `.dot-grid` behind hero, stats, how-it-works and closing CTA.
- Hero media: local portrait at `public/images/hero-girl-laptop-money.jpg`
  (Pexels 5899215), rendered `aspect-[4/5]`, `rounded-[2rem]`, warm glow behind,
  `ink-950` bottom gradient with a caption overlay. Visible at all breakpoints.
- Elevation: `shadow-card` at rest, `shadow-lift` on hover/floating elements.

---

## 5. Motion

Source of truth: `src/config/animation.ts`. Uses Framer Motion + Lenis only.

### Rules

1. Animate `transform` and `opacity` only — never layout properties.
2. Durations stay within **0.2s–0.6s**; ambient loops use 9–15s but move only a
   few pixels and never affect reading.
3. Entrances run once (`viewport`/`useInView` with `once: true`).
4. Everything collapses to a plain fade or no motion under
   `prefers-reduced-motion`.

### Shared primitives

| Export | Purpose |
| --- | --- |
| `animation` | Duration, easing, spring and offset constants |
| `motionTransition()` | Standard tween factory |
| `fadeUpVariants` / `fadeVariants` | Opacity + short Y translation |
| `createStaggerVariants()` / `createItemVariants()` | Parent/child list reveals |
| `pageVariants` | Route transitions |
| `microInteraction`, `pressable()` | Shared hover/press treatment |

### Components

- `SectionReveal`, `Stagger` / `StaggerItem`, `Reveal`, `SlideFade`,
  `WordReveal` — sequenced entrances.
- `CountUp` — stats counters; `useCountUp` always settles on the real value
  (IntersectionObserver plus a 1200ms fallback, no stuck zeros).
- `SmoothScroll` — Lenis on public pages; dashboards keep native scrolling.
- Global reduced-motion fallbacks live at the bottom of `src/index.css`.

---

## 6. Component catalogue

All primitives live in `src/components/ui/`.

### Button (`Button.tsx`, `buttonClasses`)

- Variants: `primary` (forest), `secondary` (lime), `outline`, `ghost`, `danger`.
- Sizes: `sm`, `md`, `lg`. All are `rounded-full`.
- 200ms colour/shadow/transform transition, visible `focus-visible` ring,
  disabled opacity, `motion-reduce:transform-none`.
- Use `buttonClasses(...)` for `<a>` and `<Link>`.

### Card (`Card.tsx`)

- `Card`, `CardHeader`, `CardBody`, `CardFooter`; resting surface is
  `rounded-3xl` with an `ink` border.
- Pass `interactive` instead of hand-written hover lift classes.

### Badge (`Badge.tsx`)

- `Badge` variants: `brand`, `success`, `warning`, `danger`, `info`, `neutral`.
- Pills are `rounded-full` with a `text-[11px] font-semibold tracking-tight`
  label; `StatusBadge` maps domain statuses to these variants.

### Modal (`Modal.tsx`)

- Portal-rendered, `rounded-3xl`, animated with reduced-motion fallback.
- Focus trapped while open (`src/hooks/useFocusTrap.ts`), closes on `Escape`.
- Labelled with generated ids via `aria-labelledby` / `aria-describedby`.

### Tabs (`Tabs.tsx`)

- `role="tablist"` with roving tabindex; Left/Right cycle, Home/End jump.

### DataTable (`DataTable.tsx`)

- Column-driven table with skeleton and empty states; rows are keyboard
  operable (Enter/Space) with a visible focus ring.

### Forms (`FormField.tsx`)

- `FormField` renders a real `<label>` plus hint/error slots; controls are
  `rounded-xl` and share one focus/disabled style.
- Always pass `id` + `htmlFor`; errors use `role="alert"`.

### Logo and shell

- `Logo` renders a sprout mark on a forest tile with a lime dot; `inverted`
  variant is for dark footers, `compact` for the dashboard sidebar.
- `SiteLayout` wraps public pages with the floating nav, footer, skip link,
  page transitions and optional "Demo data" badge.

---

## 7. Accessibility checklist

Every new screen should satisfy:

- [ ] Exactly one `<h1>`; headings never skip levels.
- [ ] All interactive elements reachable and operable by keyboard.
- [ ] Visible `focus-visible` ring on every control.
- [ ] Icon-only buttons carry `aria-label`.
- [ ] Images/thumbnails have meaningful text alternatives (decorative → `aria-hidden`).
- [ ] Form controls are labelled; errors announced with `role="alert"`.
- [ ] Colour is never the only signal (status badges also carry text).
- [ ] Text meets 4.5:1 (body) / 3:1 (large text and UI borders).
- [ ] Motion respects `prefers-reduced-motion`.
- [ ] Skip link (`#main-content`) is the first focusable element on public pages.
- [ ] Dialogs trap focus, restore it on close, and close on `Escape`.

---

## 8. Page blueprint

Home page order (`src/pages/public/HomePage.tsx`):

1. Hero
2. Stats — exact display copy: `100K+ HAPPY STUDENTS`, `20Cr+ COMMUNITY EARNINGS`,
   `100+ LIVE TRAININGS`, `10+ Trainers & Courses`
3. Featured packages
4. How it works
5. Popular courses
6. Team
7. Blog
8. Why choose us
9. Student reviews
10. FAQ
11. Closing CTA

Public catalog pages use the same shell and `PageHeader`:
`/packages`, `/courses`, `/blogs`, `/about`, `/contact`.

---

## 9. File map

| Concern | File |
| --- | --- |
| Colour, fonts, shadows | `tailwind.config.js` |
| Global base, utilities, reduced motion | `src/index.css` |
| Motion tokens | `src/config/animation.ts` |
| Reveal primitives | `src/components/animation/*` |
| UI primitives | `src/components/ui/*` |
| Brand mark | `src/components/Logo.tsx` |
| Focus trap | `src/hooks/useFocusTrap.ts` |
| Reduced-motion hook | `src/hooks/useReducedMotion.ts` |
| Counter fallback | `src/hooks/useCountUp.ts` |
| Public shell | `src/components/layout/SiteLayout.tsx` |
| Nav / footer | `src/components/layout/Navbar.tsx`, `Footer.tsx` |
| Home sections | `src/components/home/*` |
| Dashboard shell | `src/components/layout/DashboardLayout.tsx` |
