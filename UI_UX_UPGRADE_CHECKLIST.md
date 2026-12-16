# CyberShield AI — UI/UX Pro Max Upgrade Checklist

Tracked against the cloned [`ui-ux-pro-max-skill`](agent/ui-ux-pro-max-skill/) repository and persisted design system ([`design-system/cybershield-ai/MASTER.md`](design-system/cybershield-ai/MASTER.md) & [`tokens.css`](design-system/cybershield-ai/tokens.css)).

**Legend**
- `[x]` — Changed / upgraded and verified in this pass
- `[ ]` — Not changed (intentionally preserved, already upgraded earlier, or pending manual run)

---

## 1. Design System & Foundation

- [x] Generate & persist `ui-ux-pro-max` Design System (`design-system/cybershield-ai/MASTER.md`, `tokens.json`, `tokens.css`) for Enterprise Security Operations SaaS (Density `8/10`, Motion `3/10`, Flat/Crisp Light App Shell)
- [x] Upgrade global CSS design tokens in `frontend/src/app/globals.css` (`#F8FAFC` page canvas, `#FFFFFF` card surfaces, `#475569` AA-compliant muted text, `--accent`, `--ring`, `--muted-surface`, spacing scale `--space-xs`..`--space-3xl`, layered `--shadow-xs`..`--shadow-xl` elevation scale)
- [x] Add WCAG 2.2 accessibility baselines in `frontend/src/app/globals.css` (`scroll-padding-top: 4.5rem` for Focus Not Obscured, 2px `:focus-visible` outline, `cursor: pointer` on enabled interactive controls, `@media (prefers-reduced-motion: reduce)`)
- [ ] Switch primary webfont from `Inter` + `JetBrains Mono` to `Plus Jakarta Sans` in `frontend/src/app/layout.tsx` *(Not changed — kept `Inter` + `JetBrains Mono` for crisp tabular telemetry alignment and existing Next.js font config)*
- [ ] Install GSAP animation library (`gsap` / `ScrollTrigger`) *(Not changed — subtle 3/10 motion achieved via pure CSS transitions and spotlight hover with zero extra bundle bloat)*
- [ ] Implement dark mode toggle *(Not changed — aligned with Design System guidance "Avoid: Dark mode by default" and crisp light Enterprise SaaS preference)*

---

## 2. Application Shell & Navigation

- [x] Upgrade `frontend/src/components/layout/AppShell.tsx` (keyboard "Skip to main content" link, `id="main-content"` with `scroll-pt-16` and `bg-background`, accessible mobile drawer with `role="dialog"`, `aria-modal="true"`, `aria-label="Navigation menu"`, backdrop blur, and `aria-hidden="true"` on decorative icons)
- [x] Upgrade `frontend/src/components/layout/Sidebar.tsx` (AA-compliant section label contrast, crisp `border-border` brand header with Security Console subtitle, active left accent indicator bar, `aria-hidden="true"` on decorative icons)
- [x] Upgrade `frontend/src/components/layout/Topbar.tsx` (route-aware dynamic section breadcrumb & page title via `usePathname()`, added missing `aria-label="Sign out"` on sign-out button, user initials avatar badge with `aria-label`, `aria-hidden="true"` on decorative icons)
- [ ] Modify Sidebar navigation routes / links *(Not changed — preserved existing workspace information architecture)*
- [ ] Modify `frontend/src/app/(dashboard)/layout.tsx` auth wrapper *(Not changed — non-blocking session guard already optimized)*
- [ ] Modify `frontend/src/app/page.tsx` root redirect *(Not changed — minimal redirect to `/overview`)*

---

## 3. Authentication Experience

- [x] Upgrade `frontend/src/app/(auth)/layout.tsx` (semantic `<h1>`, `#F8FAFC` canvas, crisp card elevation with top gradient accent bar, `aria-hidden="true"` on emblem icon)
- [x] Upgrade `frontend/src/app/(auth)/login/page.tsx` (WCAG 2.2 Accessible Authentication password show/hide toggle preserving paste & password managers, `role="alert" aria-live="assertive"` error banner with vector icon, replaced dead `href="#"` link with admin reset note, consistent focus rings & loading spinner)
- [x] Upgrade `frontend/src/app/(auth)/register/page.tsx` (password show/hide toggle with `aria-pressed`, `autoComplete="name"` / `email` / `new-password`, `role="alert" aria-live="assertive"` error banner with vector icon, consistent focus rings & loading spinner)

---

## 4. Shared UI Components

- [x] Upgrade `frontend/src/components/ui/DataTable.tsx` (`scope="col"` headers, `whitespace-nowrap` headings, keyboard row activation via `tabIndex` + `Enter`/`Space` when clickable, configurable `emptyMessage`)
- [x] Upgrade `frontend/src/components/ui/SeverityBadge.tsx` (non-color-only dot + uppercase text label pairing, `whitespace-nowrap`, AA-contrast pill colors)
- [x] Upgrade `frontend/src/components/ui/StatCard.tsx` (`tabular-nums`, AA-compliant muted text & icon contrast, `aria-hidden="true"` on decorative icon, clean hover lift)
- [x] Upgrade `frontend/src/components/ui/RiskScoreCard.tsx` (`tabular-nums`, semantic status pill label `"Low Risk"` / `"Moderate Risk"` / `"Elevated Risk"` / `"Critical Risk"` so color is not the only indicator)
- [ ] Modify `frontend/src/components/ui/HoverCard.tsx` *(Not changed — already provides standardized cursor-tracking spotlight hover & accent palettes)*
- [ ] Modify `frontend/src/components/AuditObservations.tsx` *(Not changed — already upgraded with pagination & self-contained spotlight hover; all unit tests intact)*
- [ ] Modify `frontend/src/components/PipelineChecks.tsx` *(Not changed — already upgraded with pagination & self-contained spotlight hover; all unit tests intact)*
- [ ] Modify `frontend/src/components/MarkdownReport.tsx` *(Not changed — already hardened and unit-tested)*
- [ ] Modify `frontend/src/components/SiteLens.tsx` *(Not changed — already includes spotlight hover)*
- [ ] Modify `frontend/src/components/TrafficSimulator.tsx` *(Not changed — interactive attack simulator preserved as-is)*

---

## 5. Dashboard Pages

### Full UI/UX Pro Max Upgrades
- [x] Upgrade `frontend/src/app/(dashboard)/alerts/page.tsx` (removed structural emojis `🚨`/`🛡️` in favor of Lucide `ShieldAlert`/`ShieldCheck` icons, added 4-tile KPI strip with `HoverTileOverlay`, added search + severity/status filter toolbar with `aria-pressed`, wrapped alert stream in `HoverCard`, added loading skeleton, `aria-live="polite"`, and `tabular-nums`)
- [x] Upgrade `frontend/src/app/(dashboard)/reports/page.tsx` (added search filter bar & archived count badge, skeleton loader, structured empty state card, `HoverCard` report cards with per-item downloading spinner & `tabular-nums`)
- [x] Upgrade `frontend/src/app/(dashboard)/resources/page.tsx` (added loading skeleton, error + retry state, empty state, 4-tile KPI strip with `HoverTileOverlay`, search + compliance filters, `HoverCard` responsive `overflow-x-auto` table with `scope="col"` and `tabular-nums`)
- [x] Upgrade `frontend/src/app/(dashboard)/cspm/page.tsx` (added loading skeleton & error retry state, upgraded Posture Score, 4 Severity Cards & Findings panel to `HoverCard` with colorful hover animations, added search + status filter, replaced non-interactive AWS button with semantic environment badge, `tabular-nums`)

### Targeted Accessibility & UX Polish
- [x] Polish `frontend/src/app/(dashboard)/monitoring/page.tsx` (added Pause / Resume live stream toggle button with `aria-pressed` per real-time chart accessibility guidance, aligned live status badge `"Live · 8s Stream"` with the actual 8s poll interval, added `tabular-nums` & `aria-hidden="true"` on decorative icons)
- [x] Polish `frontend/src/app/(dashboard)/audit-logs/page.tsx` (added missing `aria-label="Clear search"` on clear button, added `tabular-nums` on KPI counts and timestamps, added `aria-hidden="true"` on clear icon)
- [x] Polish `frontend/src/app/(dashboard)/assistant/page.tsx` (removed structural `⚠️` emoji from backend communication error message)
- [x] Polish `frontend/src/app/(dashboard)/settings/page.tsx` (added `aria-pressed` on token scope toggle chips and replaced raw `"✓ "`/`"+ "` text glyphs with Lucide `Check`/`Plus` vector icons)

### Preserved Dashboard Pages (Not Modified in This Pass)
- [ ] Modify `frontend/src/app/(dashboard)/overview/page.tsx` *(Not changed — already redesigned to crisp light Enterprise SaaS with colorful `HoverCard` animations in prior pass; inherits global tokens, focus styles, reduced-motion, and upgraded shell automatically)*
- [ ] Modify `frontend/src/app/(dashboard)/devsecops/page.tsx` *(Not changed — already upgraded with workspace tabs, pagination, and `HoverCard` animations in prior pass; inherits global tokens and upgraded shell automatically)*
- [ ] Modify `frontend/src/app/(dashboard)/threats/page.tsx` *(Not changed — already has spotlight hover cards, inline triage, and ML telemetry panels; inherits global tokens and upgraded shell automatically)*
- [ ] Modify `frontend/src/app/(dashboard)/analytics/page.tsx` *(Not changed — already has spotlight hover cards, charts, and observation filters; inherits global tokens and upgraded shell automatically)*

---

## 6. UI/UX Pro Max Pre-Delivery Verification

- [x] Zero emojis used as structural UI icons across all `.tsx` / `.css` files in `frontend/src` (`TOTAL_EMOJIS: 0`)
- [x] Zero code comments across all `.tsx` / `.css` files in `frontend/src` (`TOTAL_COMMENTS: 0`)
- [x] `cursor: pointer` applied globally to enabled buttons, selects, summaries, and `[role="button"]`
- [x] Hover states use smooth 150–300ms transitions with colorful spotlight accents
- [x] Light mode body & muted text meets >= 4.5:1 WCAG AA contrast (`--muted: #475569` on `#FFFFFF` / `#F8FAFC`)
- [x] Visible keyboard `:focus-visible` outlines (2px) & `scroll-padding-top: 4.5rem` (Focus Not Obscured)
- [x] `@media (prefers-reduced-motion: reduce)` respected globally
- [x] Responsive table & layout protections (`overflow-x-auto`, `min-w-0`, `flex-wrap`, `whitespace-nowrap`)
- [x] Frontend unit tests (`node --test tests/*.cjs`): **22/22 passed**
- [x] TypeScript type check (`npx tsc --noEmit`): **0 errors**
- [x] ESLint (`npx eslint src`): **0 errors / 0 warnings**
- [ ] Production build (`npm run build`) *(Not completed in offline sandbox because Next.js `next/font/google` requires network access to fetch `Inter` & `JetBrains Mono`; run `cd frontend && npm run build` locally with network access to verify the production bundle)*
