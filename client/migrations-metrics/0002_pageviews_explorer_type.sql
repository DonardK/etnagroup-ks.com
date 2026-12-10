-- Allow page_type 'explorer' (the /elsa-3d pages) in pageviews.
-- SQLite cannot alter a CHECK constraint, so the table is rebuilt; every row is copied unchanged.
-- Apply this BEFORE deploying the code that records 'explorer' (until then such inserts would be rejected
-- by the old constraint, and track.ts swallows write errors, so those page views would be lost).
-- events.page_type has no CHECK constraint, so that table is untouched.

CREATE TABLE pageviews_new (
  id         TEXT PRIMARY KEY,            -- random page-view id from the browser
  sid        TEXT NOT NULL,               -- random per-tab session id (kept in JS memory only)
  ts         INTEGER NOT NULL,            -- server time, unix ms
  month      TEXT NOT NULL,               -- 'YYYY-MM' (UTC)
  path       TEXT NOT NULL,               -- pathname only, never query or hash
  page_type  TEXT NOT NULL CHECK (page_type IN ('tour', 'listing', 'project', 'home', 'explorer', 'other')),
  project    TEXT,                        -- elsa | tiani | tara | joni
  tour       TEXT,                        -- tour id, tour pages only
  room       TEXT,                        -- first room seen, tour pages only
  engaged_s  INTEGER NOT NULL DEFAULT 0,  -- seconds the tab was visible, capped at 1800
  country    TEXT,                        -- 2-letter country code from Cloudflare
  device     TEXT CHECK (device IN ('mobile', 'desktop')),
  ref_host   TEXT                         -- external referrer hostname, first view of a session only
);

INSERT INTO pageviews_new (id, sid, ts, month, path, page_type, project, tour, room, engaged_s, country, device, ref_host)
SELECT id, sid, ts, month, path, page_type, project, tour, room, engaged_s, country, device, ref_host FROM pageviews;

DROP TABLE pageviews;
ALTER TABLE pageviews_new RENAME TO pageviews;

CREATE INDEX IF NOT EXISTS idx_pv_month ON pageviews(month, page_type);
CREATE INDEX IF NOT EXISTS idx_pv_sid ON pageviews(sid);
