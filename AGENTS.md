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
