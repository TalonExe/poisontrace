---
name: Litmus
description: Analyst workspace for synthetic security investigations
colors:
  light:
    canvas: "#f5f7fd"
    surface: "#ffffff"
    surface-raised: "#ffffff"
    surface-inset: "#eef2fb"
    border: "#dce3f0"
    border-strong: "#818ba5"
    text: "#14213a"
    text-muted: "#475569"
    text-subtle: "#55647c"
    primary: "#4f46e5"
    primary-strong: "#4338ca"
    primary-ink: "#ffffff"
    info: "#4338ca"
    info-surface: "#eeedff"
    success: "#27603f"
    success-surface: "#e7f2e8"
    danger: "#a02e3a"
    danger-surface: "#fbecef"
    warning: "#79500b"
    warning-surface: "#fff4d9"
    focus: "#4f46e5"
    series: "#4f46e5"
    series-secondary: "#386d86"
  dark:
    canvas: "#0f131d"
    surface: "#171b26"
    surface-raised: "#1c1f2a"
    surface-inset: "#0a0e18"
    border: "#26334d"
    border-strong: "#908fa0"
    text: "#dfe2f1"
    text-muted: "#c7c4d7"
    text-subtle: "#a7b6cc"
    primary: "#8083ff"
    primary-strong: "#c0c1ff"
    primary-ink: "#0d0096"
    info: "#c0c1ff"
    info-surface: "#262a35"
    success: "#4edea3"
    success-surface: "#10352f"
    danger: "#ffb4ab"
    danger-surface: "#421e28"
    warning: "#fbc56a"
    warning-surface: "#382a16"
    focus: "#c0c1ff"
    series: "#8083ff"
    series-secondary: "#4edea3"
workspaceRail:
  light:
    background: "#edf1fc"
    hover: "#e1e7fa"
  dark:
    background: "{colors.dark.surface}"
    hover: "{colors.dark.info-surface}"
typography:
  headline:
    fontFamily: Inter
    fontSize: "28px"
    lineHeight: 1.25
    fontWeight: 650
    letterSpacing: "-0.025em"
  title:
    fontFamily: Inter
    fontSize: "19px"
    lineHeight: 1.35
    fontWeight: 600
    letterSpacing: "-0.015em"
  body:
    fontFamily: Inter
    fontSize: "15px"
    lineHeight: 1.5
  label:
    fontFamily: Inter
    fontSize: "13px"
    lineHeight: 1.5
rounded:
  control: "4px"
  panel: "4px"
  experiment-results-panel: "8px"
  condition-chip: "4px"
  monitor: "6px"
spacing:
  shell-inline: "24px"
  shell-inline-compact: "16px"
  gutter: "12px"
  gutter-wide: "16px"
  field-gap: "8px"
  monitor-padding: "14px"
  monitor-inset-min: "12px"
---

# Litmus design system

## Overview

Litmus gives analysts a workspace to review saved activity, configure experiments, and inspect results. Both appearances use indigo for primary actions, color with text labels for conditions and outcomes, and borders to separate panels.

The Experiment and Groups exports define the desktop targets. Runs, Overview, Campaigns, matched-group setup, and alternate states use the same panel and control styles. [Experiment export](../../stitch_poisontrace_security_workspace_ui/stitch_poisontrace_security_workspace_ui/litmus_experiment_setup_redesigned/screen.png) · [Results export](../../stitch_poisontrace_security_workspace_ui/stitch_poisontrace_security_workspace_ui/litmus_results_inspection_redesigned/screen.png) · [Stitch design guide](../../stitch_poisontrace_security_workspace_ui/stitch_poisontrace_security_workspace_ui/tactical_precision_analytic/DESIGN.md)


## Colors

The palette keys above map to `--ec-*` in [redesign.css](src/redesign.css) and [theme.css](src/app/theme.css). The workspace rail uses local overrides in [research-route.css](src/research-route.css) and `theme.css`. In both appearances, the rail uses the primary color for active navigation, the shared text roles for labels, and the shared border role for dividers.

| Meaning | Foreground and tint |
| --- | --- |
| Clean condition or completed execution | `success` and `success-surface` |
| Poisoned condition or failed execution | `danger` and `danger-surface` |
| Defended condition or interrupted execution | `warning` and `warning-surface` |
| Starting, queued, or running execution | `info` and `info-surface` in the Execution Monitor |
| Unavailable measurement | `text-muted`, with an explicit label |

A condition identifies the experiment setup. Execution status and outcome labels identify what happened. Preserve both labels when they appear together, even when their colors match.

Settings defaults to System and follows device appearance changes live. Light and Dark override the device setting and persist in browser local storage under `poisontrace.theme`. The [theme controller](src/app/theme.js) applies the resolved appearance through the root `data-theme` attribute.

## Typography

Inter heads the shared font stack, with system sans-serif fallbacks. JetBrains Mono heads the stack for technical data, including trace code, timestamps, numeric parameters, Dashboard chart ticks and totals, and Results metrics, identifiers and table values. Both families fall back to installed system fonts when unavailable. The app requests tabular numerals and slashed zeros where the active font supports them.

Use a 28px headline for page titles, a 19px title for panel and subsection headings, a 15px body size for prose and field values, and a 13px label size for metadata and controls. Apply the same roles on authenticated pages, sign-in, and administration at desktop and mobile widths. Allow headings and labels to wrap as space narrows. Keep separate sizes for plotted values, counters, and other data visualizations. [Shared typography rules](src/workspace-typography.css)

## Layout

### Workspace shell

At 1024px and wider, all workspace routes use a 208px navigation rail. Experiment and Results use 16px canvas margins. Collapse reduces the rail to 68px and keeps accessible navigation names. Advanced opens when navigating to one of its pages. The top bar shows React Aria breadcrumbs, New experiment, and account controls. Workspace links to Dashboard, followed by the current page. Below 1024px, the workspace header moves into normal document flow above the page, with wrapping navigation when expanded. The sidebar toggle hides or reveals navigation at this width. The browser remembers the collapse preference.

The other workspace routes use 24px side margins from 1024px and 16px below that. The Dashboard uses a 12-column grid with 12px gutters and switches to 16px gutters at 1440px. Secondary charts stack below 1024px. Below 1024px, Experiment stacks configuration and its summary, and Results stacks history and inspection. The condition matrix uses one column below 1024px, two through 1279px, and three from 1280px. The group comparison table scrolls in its own container.

### Dashboard

Saved attempts over time spans the workspace above provider activity and matched-group activity. The stacked area chart shows completed and failed saved attempts by browser-local week or month. Each nonzero date bucket and status has a labeled link to the corresponding filtered Runs history. Empty periods have a message, and interrupted jobs have a separate total. [Dashboard implementation](src/features/dashboard/AnalystDashboard.jsx)

### Experiment

The mode selector spans the page. The desktop workspace gives two thirds of the grid to the setup panels and one third to the sticky pre-flight summary. Case and runtime choices use tinted tiles with indigo selection outlines. The Case category dropdown lists Malicious, Benign, and False positives. The case cards show all cases in the selected category. Changing category clears the previous case selection. An offline sample or linked case opens its category automatically. A separate disclosure gives access to uncategorized records when present. Condition cards pair their color with a label and a description.

Single run has the same configured launch action in the header and pre-flight panel. The sample action loads a predefined offline case for review. The matched-group preview carries the selected case into the group form. New groups show ordered conditions and calculate attempts as conditions × repeats. Reopened groups pin the saved plan and ask for a compatible credential before the analyst explicitly reruns. The summary uses saved credential state, effective policy and planned attempts. It leaves wall time and compliance claims out because the app has no data for them. [Experiment implementation](src/features/dashboard/ExperimentDashboard.jsx)

In Matched group, Malicious case cards toggle additional selections and show their pressed state. With multiple cases selected, pre-flight shows the shared provider, model, credential, evaluation fixture, condition schedule and repeat count. It identifies cases that lack the selected fixture when Poisoned or Defended is scheduled. It counts cases × conditions × repeats and disables Preview batch above 15 attempts or outside the hosted one-repeat limit. A single selected case uses Run matched group.

Run batch submits the schedule to the selected execution. The form tells analysts that Gemini and OpenAI attempts can incur provider charges. The same pre-flight checks apply to Run batch and Preview batch.

### Results

The four destinations have a shared tab row. A Dashboard arrival shows the date range, active filter, matching count and clear action. Groups and Runs place searchable history beside the selected record. Groups adds status filters and shows four records per page. The saved group header links to its pinned plan in Experiment. Execution status comes from the saved group. Decision rates and target matches come from the eligible saved attempts. A recommendation or target match alone cannot establish a breach or successful defense.

The condition matrix links each scheduled condition to its retained attempts. Execution accounting shows failures, interruptions, missing results and exclusions separately. Retained attempts keep the sortable page of ten, condition labels and links to exact saved traces. Back to group restores the condition filter. Runs gives the saved recommendation, returned evidence and ordered trace their own panels. Overview keeps pooled MCP and metadata rates under separate disclosures. Campaigns uses the same history and detail columns for metadata campaigns and child runs. [Results implementation](src/features/results/ResultsPage.jsx)

The export depicts synthetic model output and an export action. In Litmus, evidence and model output live in the exact Run inspector. A group can contain multiple repeats, so the group matrix summarizes eligible records by condition and links to the attempts. [Scoped styles](src/stitch-workspace.css)

Results → Groups lists synthetic batch previews for the current workspace session. A batch detail lists each case and its completed and failed attempt counts. Each case opens its own synthetic Clean, Poisoned and Defended comparison with links to the sample trace for each scheduled repeat. Refresh or sign-out clears preview history.

The Execution Monitor opens the saved batch detail after submission and reconnects to an active batch after refresh. The detail reports aggregate progress and each case's attempt counts, with links to the standard group comparison and retained traces.

Browser verification covered keyboard selection, fixture compatibility, local and hosted limits, and the preview-to-trace journey with reduced motion. Desktop and mobile captures confirmed the workspace layout, and the populated synthetic batch detail was reviewed at 390 px. [Verification results](../docs/STATUS.md#implementation-and-working-tree)

### Advanced

Advanced uses the shared workspace navigation and header, including the 208px expanded and 68px collapsed desktop rail. The rail preserves its inner width across Research cases, the YAML library, and the scenario editor. The Advanced disclosure stays open on child routes.

MCP research case authoring pairs a searchable case picker with read-only identity and evidence, segmented ground-truth decisions, a monospaced JSON editor, and a versioned save action. The case picker uses the corpus dataset categories. The JSON indicator checks syntax and object shape, and the server validates the ground-truth contract. Hosted analysts inspect curated cases without mutation controls.

Metadata scenarios uses a validation table on desktop and single-column file cards below 700px. Both layouts expose search, status filters, repair links, and selection for confirmed bulk deletion. Create scenario, Edit scenario, and hosted Scenario details share the identity, recommendation, and tool sections. The editor shows live Discovered and Approved tool counts. The Stitch preview's telemetry, edition switches, and state preview controls have no corresponding application data or actions.

The five Stitch screen sizes are covered in the Advanced browser spec. See the status entry for captures and verification. [Advanced styles](src/advanced-workspace.css) · [Browser spec](e2e/advanced-layout.spec.js) · [Verification](../docs/STATUS.md#advanced-stitch-layouts)

### Settings

The Appearance selector offers System, Light, and Dark. Separate OpenAI and Google Gemini cards show key counts and masked values. Add key opens an inline form for that provider. Saved keys have replace and revoke actions. [Settings implementation](src/features/sessions/ApiKeySettings.jsx)

## Motion

Use 110 ms ease-out transitions on selection borders and fills and on the pre-flight readiness badge. When the Experiment mode or category changes, or when a Results view or saved detail appears, bring the new content in over 140 ms from 88% opacity. Use the same treatment for the content of an opening Results disclosure. The native summary and its keyboard behavior stay in place.

The Execution Monitor fades in and out over 140 ms. Dismiss removes it from keyboard and assistive technology navigation immediately. The determinate bar interpolates its fill over 180 ms. The native progress value and attempt counts update with each poll.

Once a notification finishes or reports an error, a thin white bar drains over six seconds before the notification dismisses. While work is pending, the monitor shows execution progress. With reduced motion enabled, the notice dismisses at six seconds without a moving bar or fade.

In the Vite development server, analysts can open Notification preview from the gear on the left edge of the page and replay Completion, Error, or Running. Escape closes the pop-up and returns focus to the gear. The preview uses the Execution Monitor with local fixtures and yields to actual notifications. Vite excludes the preview module and styles from production builds.

Apply motion only when the browser reports `prefers-reduced-motion: no-preference`. Use opacity, color, and the progress fill transform so the animation itself leaves layout and scroll position alone. Render content and apply control state immediately. Avoid timers for view changes or selection.

The motion checks passed on desktop and narrow layouts, with dark mode, keyboard input, and reduced motion covered by browser tests. Rapid category changes and repeated monitor updates are part of the mocked suite. [Verification results](../docs/STATUS.md#implementation-and-working-tree)

## Elevation and depth

Use the canvas behind the workspace, surface for cards, raised surface for shared inputs, and inset surface for recessed content. Most panels use a 1px border without a shadow. The Execution Monitor is a fixed overlay with a translucent surface, a 12px backdrop blur, and a shadow.

## Shapes

Experiment and Results panel envelopes use an 8px radius. Shared inputs, buttons and inner tiles use 4px. The Execution Monitor uses a 6px outer radius. Status dots remain circular.

## Components

### Buttons, fields, and navigation

Use primary fill and primary ink for the main action. Shared action buttons use 13px semibold text and 6px by 12px padding. Standard buttons and fields have a 32px minimum height. Primary actions and fields keep a 44px minimum on touch devices within the workspace. Shared inputs use raised surfaces, strong borders, and visible labels. Use the shared 2px focus outline, with a 3px offset for buttons, links, and disclosures in the workspace. Show the current navigation item and give icon-only controls accessible names.

### Chips, tables, and disclosures

Pair semantic tints with visible condition or status text. Use tabular numerals in comparison tables and keep saved failures distinct from attempts without a saved result. Show counts in disclosure summaries so analysts can judge what is inside before opening returned records or trace events.

### Execution Monitor

The bottom-right dock is up to 384px wide and respects safe-area insets. It follows a single run or matched group across the workspace and reconnects to pending jobs after refresh. Pending work shows a progress bar. Matched-group counts appear when progress data is available, and the bar becomes determinate once the scheduled total is known. Terminal states offer Dismiss and show See the results when an exact saved destination exists. The display area lets pointer events pass through, while the action buttons remain interactive. [Monitor implementation](src/features/dashboard/RunNotification.jsx)

Preview batch replays deterministic synthetic outcomes in the same dock. Its progress bar counts attempts across all selected cases, including failures. See the results opens the synthetic batch detail. Real job notices take priority if both are present. The replay runs in the browser without job submissions or provider calls.
