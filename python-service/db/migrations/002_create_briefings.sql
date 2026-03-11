CREATE TABLE IF NOT EXISTS briefings (
    id SERIAL PRIMARY KEY,
    company_name VARCHAR(200) NOT NULL,
    ticker VARCHAR(20) NOT NULL,
    sector VARCHAR(120),
    analyst_name VARCHAR(120),
    summary TEXT NOT NULL,
    recommendation TEXT NOT NULL,
    generated_html TEXT,
    generated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS briefing_points (
    id SERIAL PRIMARY KEY,
    briefing_id INTEGER NOT NULL REFERENCES briefings (id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT ck_briefing_points_type CHECK (type IN ('key_point', 'risk'))
);

CREATE INDEX IF NOT EXISTS ix_briefing_points_briefing_id ON briefing_points (briefing_id);

CREATE TABLE IF NOT EXISTS briefing_metrics (
    id SERIAL PRIMARY KEY,
    briefing_id INTEGER NOT NULL REFERENCES briefings (id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    value VARCHAR(120) NOT NULL,
    CONSTRAINT uq_briefing_metrics_briefing_id_name UNIQUE (briefing_id, name)
);

CREATE INDEX IF NOT EXISTS ix_briefing_metrics_briefing_id ON briefing_metrics (briefing_id);