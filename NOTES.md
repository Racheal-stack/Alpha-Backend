# Assessment Notes

## Design Decisions

- Used a normalized relational model for the Python briefing feature:
  - `briefings` (main entity)
  - `briefing_points` (stores both `key_point` and `risk` with a typed discriminator)
  - `briefing_metrics` (optional metrics)
- Chose a single `briefing_points` table with a `type` constraint instead of separate
  tables for key points and risks to keep schema and query patterns simple.
- Enforced metric uniqueness with a database unique constraint on `(briefing_id, name)`.
- Implemented input/business validation in Pydantic schemas for consistent API behavior.
- Added a service/formatter split:
  - service layer reads relational records and builds a report-oriented view model
  - formatter layer renders server-side HTML with Jinja2
- Stored generated HTML and `generated_at` in `briefings` so HTML can be fetched quickly.

## Schema Decisions

- `briefings`
  - includes core briefing fields and generated report fields (`generated_html`, `generated_at`)
- `briefing_points`
  - includes `display_order` for deterministic rendering sequence
  - includes `CHECK (type IN ('key_point', 'risk'))`
- `briefing_metrics`
  - includes metric name/value and uniqueness constraint per briefing

## Assumptions / Tradeoffs

- Metric uniqueness is case-sensitive at the database level; request-level validation normalizes
  for duplicate detection in a case-insensitive way.
- Generated HTML is persisted as a text blob for simplicity and direct retrieval.
- Kept implementation focused on required endpoints and behavior, without extra optional APIs.

## Improvements with More Time

- Add integration tests for all briefing endpoints and generation flow.
- Add stricter length/content constraints and richer error payloads.
- Add migration smoke checks in CI.
- Add pagination/list endpoint if product requirements expand.
