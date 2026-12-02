# trackin

## Elephant-Goldfish Model (EGM)

Installed as a vendored clone at `.egm/` (update: `git -C .egm pull`; not committed).

- Plugin root: `.egm/`
- Reviewer personas: `.egm/agents/`
- Document standards: `.egm/resources/document_standards/`
- Shared execution rules: `.egm/resources/execution_instructions.md`
- Skills: `egm-brainstorm`, `egm-draft`, `egm-review`, `egm-review-loop`, `egm-resolve`, `egm-lite`, `egm-bootstrap`, `egm-drift-report`

Skill text points at bundled files as `../../resources/...` and `../../agents/...`.
Reads that leave the workspace fail, so resolve those paths against the plugin root above.

EGM artifact directory: .dev/docs

Approved specifications go in `docs/designs/`.

## ui-sdk

Before using ui-sdk, follow the `ui-sdk` skill (`.agents/skills/ui-sdk/SKILL.md`) if it is installed, and read `node_modules/@ui-sdk/react/docs/llms.txt`.
To build a new component, also search `node_modules/@ui-sdk/react/docs/core.md` by heading, and read `node_modules/@ui-sdk/react/docs/rendering.md` next to it.

<!-- antislop:start -->

## antislop

For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read these installed skill files directly (use these paths even if a same-named global skill exists):

- Core filter, always on: `antislop`: `.agents/skills/antislop/SKILL.md`
- UI / visual: `antislop-ui`: `.agents/skills/antislop-ui/SKILL.md`
- Copy & text: `antislop-copywriting`: `.agents/skills/antislop-copywriting/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.agents/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.agents/skills/antislop-code/SKILL.md`
- People: `antislop-human`: `.agents/skills/antislop-human/SKILL.md`
- Pixel clone or measured design spec: `antislop-pixel`: `.agents/skills/antislop-pixel/SKILL.md`
  Before starting, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice.
  Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
  If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
  To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.

<!-- antislop:end -->

## Styling

Tailwind CSS v4 through `@tailwindcss/vite`. `src/index.css` is the one stylesheet:

- `@theme` / `@theme inline` maps the app palette onto Tailwind's names (`bg-page`, `bg-surface`, `text-ink`, `text-muted`, `text-accent`, `border-line`, `rounded-card`, `rounded-tile`). A `--spacing` step is 4px, so `p-4` is 16px.
- The import scans `src/` plus `index.html` only (`source('./')` with `@source '../index.html'`). Left on the whole repository, Tailwind reads class names out of the docs and skill files and ships dead utilities.
- New markup uses utilities. Repeated structures (`card`, `tx-row`, `pill`, `bar`, `field`) stay classes under `@layer components`, so a utility on the same element still wins.
- The Glisse overrides (`.lg-*`, `.tap`) stay outside every layer on purpose: Glisse's own stylesheet is unlayered, and unlayered always beats layered.
- The theme lives on `<html data-theme>`, set in `index.html` before the first paint. `dark:` is bound to that attribute, not the OS, though the tokens already flip with it.
