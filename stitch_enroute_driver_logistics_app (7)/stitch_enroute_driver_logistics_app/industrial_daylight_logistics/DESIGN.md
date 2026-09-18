---
name: Industrial Daylight Logistics
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#5a4138'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#8e7166'
  outline-variant: '#e2bfb2'
  surface-tint: '#a73a00'
  primary: '#a33900'
  on-primary: '#ffffff'
  primary-container: '#cc4900'
  on-primary-container: '#fffbff'
  inverse-primary: '#ffb599'
  secondary: '#0051d5'
  on-secondary: '#ffffff'
  secondary-container: '#316bf3'
  on-secondary-container: '#fefcff'
  tertiary: '#006b2c'
  on-tertiary: '#ffffff'
  tertiary-container: '#00873a'
  on-tertiary-container: '#f7fff2'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdbce'
  primary-fixed-dim: '#ffb599'
  on-primary-fixed: '#370e00'
  on-primary-fixed-variant: '#7f2b00'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#003ea8'
  tertiary-fixed: '#7ffc97'
  tertiary-fixed-dim: '#62df7d'
  on-tertiary-fixed: '#002109'
  on-tertiary-fixed-variant: '#005320'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  display:
    fontFamily: Barlow Condensed
    fontSize: 3rem
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: 0.02em
  headline-lg:
    fontFamily: Barlow Condensed
    fontSize: 2rem
    fontWeight: '700'
    lineHeight: '1.15'
    letterSpacing: 0.02em
  headline-lg-mobile:
    fontFamily: Barlow Condensed
    fontSize: 1.5rem
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: 0.02em
  headline-md:
    fontFamily: Barlow Condensed
    fontSize: 1.5rem
    fontWeight: '600'
    lineHeight: '1.25'
    letterSpacing: 0.015em
  headline-sm:
    fontFamily: Barlow Condensed
    fontSize: 1.25rem
    fontWeight: '600'
    lineHeight: '1.3'
    letterSpacing: 0.01em
  body-lg:
    fontFamily: IBM Plex Sans
    fontSize: 1rem
    fontWeight: '500'
    lineHeight: '1.5'
    letterSpacing: 0em
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 0.875rem
    fontWeight: '400'
    lineHeight: '1.45'
    letterSpacing: 0em
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 0.75rem
    fontWeight: '400'
    lineHeight: '1.4'
    letterSpacing: 0.01em
  label-lg:
    fontFamily: Barlow Condensed
    fontSize: 0.9375rem
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: 0.06em
  label-md:
    fontFamily: Barlow Condensed
    fontSize: 0.8125rem
    fontWeight: '600'
    lineHeight: '1.15'
    letterSpacing: 0.05em
  label-sm:
    fontFamily: Barlow Condensed
    fontSize: 0.6875rem
    fontWeight: '600'
    lineHeight: '1.1'
    letterSpacing: 0.08em
  code-telemetry:
    fontFamily: IBM Plex Sans
    fontSize: 0.8125rem
    fontWeight: '600'
    lineHeight: '1.25'
    letterSpacing: -0.01em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 0.75rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system is engineered for mission-critical, high-throughput logistics dispatch and highway freight fleet control. It addresses operating environments prone to direct sunlight, high ambient glare, rugged cab-mounted displays, and multi-monitor dispatch terminals.

The visual direction marries **Industrial Functionalism** with **High-Contrast Utility**. It eschews superficial ornament, decorative blur, and ambient low-contrast gradients in favor of immediate legibility, strict structural gridlines, and rapid cognitive parsing. 

Key attributes:
- **Glare-Resistant Contrast:** Deliberately calculated luminance deltas ensure all operational metrics, status alerts, and telemetry strings remain visible in daylight.
- **Instrument Precision:** Information architecture mimics heavy machinery instrument clusters—dense, tabular, segmented, and unambiguous.
- **Urgent Visual Hierarchy:** Color is reserved strictly for operational status (in transit, delayed, inspection hold, critical breakdown). Neutral chrome recedes so anomalies declare themselves instantly.

## Colors

The palette is tuned for daylight visibility, field operations, and immediate error detection.

### Core Roles
- **Primary (`#EA580C` - Safety Amber/Orange):** Action triggers, active focus highlights, primary fleet dispatches, and caution states.
- **Secondary (`#2563EB` - Technical Indigo):** Route waypoints, telematics data tags, digital log indicators, and active navigation filters.
- **Tertiary (`#16A34A` - Emerald Clear):** Verified cargo status, on-time milestones, healthy engine diagnostics, and cleared weigh-stations.
- **Critical / Emergency (`#DC2626` - Crimson Alert):** Hours-of-service violations, critical equipment failures, route collision alerts, and emergency dispatch aborts.
- **Neutral Primary (`#0F172A` - Deep Charcoal):** Primary text and structural indicators. Ensures minimum 10:1 contrast ratios against bright surfaces.

### Surfaces & Grays
- **Base Canvas (`#F1F5F9` - Slate 100):** Outer application container to prevent eye fatigue from full-spectrum white screen glare.
- **Card & Module Surfaces (`#FFFFFF` - Crisp White):** Raised instrument panels, data cards, and active table rows.
- **Surface Alt (`#F8FAFC` - Slate 50):** Alternating row stripes, header strips, and inset telemetry bays.
- **Structural Outlines (`#CBD5E1` - Slate 300 / `#E2E8F0` - Slate 200):** Precision boundaries separating high-density data regions without visual clutter.

## Typography

Typography prioritizes spatial efficiency, high character distinction, and fast numerical scanning.

- **Barlow Condensed** is selected for all headlines, module labels, structural tags, and key values. Its mechanical, condensed profile allows long shipment identifiers (e.g., `BOL-9028-TX`), equipment codes, and license plates to be rendered at larger point sizes without horizontal line overflow.
- **IBM Plex Sans** is utilized for body text, tabular listings, driver notes, and routing directives. Its engineered, neutral grotesque construction offers open apertures and sturdy stroke terminals that resist blur in shaking or in-cab mounted environments.
- **Uppercase Labels:** System status chips, column headers, and data keys must be set in uppercase using `label-lg`, `label-md`, or `label-sm` with expanded letter-spacing (`0.05em` to `0.08em`) to guarantee quick recognition.

## Layout & Spacing

The layout philosophy follows a rigid, high-density **Modular Instrument Grid**. Logistics operators need maximum visibility with minimum scroll friction.

### Grid Architecture
- **Desktop (1200px+):** 12-column or 24-column fluid workbench grid with a fixed `0.75rem` gutter. Content stretches to fit widescreen monitor installations.
- **Tablet / Cab-Mounted MDT (768px - 1199px):** 6-column fluid structure. Collapsible left navigation; driver action cards lock into full-width or two-column metrics panels.
- **Mobile Handheld (up to 767px):** Single-column stacked cards. Outer margin narrows to `0.75rem`, prioritizing full data density per row.

### Spacing Density Rules
- Spacing relies on strict 4px/8px baselines.
- Module interiors utilize compact padding (`space-sm` to `space-md`) to ensure dispatch boards display dense payload lists above the fold.
- Negative space is kept intentional: gaps do not indicate whitespace luxury; they strictly separate operational functional units.

## Elevation & Depth

Visual hierarchy in this system relies on **Tonal Layers and Structural Gridlines** rather than soft diffuse drop shadows, which wash out under direct sunlight.

### Depth Strategy
- **Base Deck (Level 0):** Canvas background `#F1F5F9`. Represents the workstation baseplate.
- **Instrument Modules (Level 1):** Solid `#FFFFFF` surfaces bounded by an explicit `1px solid #CBD5E1` border. No drop shadows. High contrast edges deliver immediate perimeter boundaries.
- **Elevated Interactive Bays / Flyouts (Level 2):** `#FFFFFF` with a crisp `1px solid #94A3B8` border and a stark, industrial contact shadow: `0 4px 0 0 rgba(15, 23, 42, 0.08)`. This creates a tactile, physical step without atmospheric feathering.
- **Modals & Emergency Overrides (Level 3):** Solid `#FFFFFF` container with a high-contrast double border (`2px solid #0F172A`) backed by a `#0F172A` scrim at 65% opacity.

## Shapes

The design system employs a **Soft Functional (0.25rem / 4px)** corner strategy (`roundedness: 1`).

- **Base Radius (4px):** Applied to buttons, inputs, data badges, operational cards, and table module shells.
- **Large Radius (8px / `rounded-lg`):** Reserved exclusively for root modal containers and floating telemetry HUD overlays.
- **No Circular Shapes:** Circular elements are strictly avoided except for micro-indicators (pulsing live-status pings). Pills are discarded in favor of industrial rectangular tickets to maximize typographic space inside status badges.

## Components

### Buttons & Action Triggers
- **Primary (Safety Amber):** `#EA580C` background, `#FFFFFF` text, font `Barlow Condensed` semi-bold, uppercase with `0.04em` tracking. Active/hover state transitions to `#C2410C`. Focus rings feature a sharp `2px solid #EA580C` with `2px` offset.
- **Secondary (Technical Neutral):** `#FFFFFF` surface, `1px solid #CBD5E1` border, `#0F172A` text. Hover shifts to `#F8FAFC` with a `#94A3B8` border.
- **Destructive / Emergency:** `#DC2626` background, `#FFFFFF` text. High-visibility state for aborting dispatches, reporting spills, or triggering safety escalations.

### Status Chips & Badges
- Constructed as squared technical tags (4px radius) with uppercase `label-sm` Barlow Condensed typography.
- **Caution / Delayed:** `#FFEDD5` (Orange 100) fill, `#9A3412` text, `1px solid #FDBA74`.
- **En Route / Active:** `#DBEAFE` (Blue 100) fill, `#1E40AF` text, `1px solid #93C5FD`.
- **Delivered / Inspected:** `#DCFCE7` (Green 100) fill, `#166534` text, `1px solid #86EFAC`.
- **Critical Violation:** `#FEE2E2` (Red 100) fill, `#991B1B` text, `1px solid #FCA5A5`.

### Input Fields & Search Bars
- Solid `#FFFFFF` background with an inset appearance created by a crisp `1px solid #CBD5E1` border.
- Text: `#0F172A` in `IBM Plex Sans`. Placeholder: `#64748B`.
- Focus state: Border flips to `#2563EB` with a zero-blur outline `2px solid rgba(37, 99, 235, 0.25)`.
- Height: Standardized to 36px (compact desktop) and 44px (touch terminals).

### Data Tables & Log Lists
- Headers are locked to `#F8FAFC`, uppercase `label-md`, border-bottom `2px solid #CBD5E1`.
- Row height: Compact at 40px. Alternating row zebra shading using `#FFFFFF` and `#F8FAFC`.
- Hover row state: `#F1F5F9` with a left highlight indicator line (`3px solid #2563EB`).
- Cell typography: Numerical readouts (mileage, weights, timestamps) use tabular figures in `IBM Plex Sans`.

### Cards & Module Enclosures
- Module titles sit within a structured `#F8FAFC` top rail, separated from content by a clean `1px solid #E2E8F0` divider line.
- Content zone uses `#FFFFFF`.
- Internal dividers are clean slate hairline rules (`1px solid #E2E8F0`).

### Checkboxes & Segmented Controls
- Checkboxes: 16px × 16px square, 2px radius, `1.5px solid #64748B`. Checked state uses `#0F172A` fill with a high-contrast white check.
- Segmented Switchers: Contained in `#E2E8F0` casing with `#FFFFFF` active segment buttons displaying clear text in `#0F172A`.