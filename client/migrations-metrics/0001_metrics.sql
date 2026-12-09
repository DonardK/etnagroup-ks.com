-- Anonymous site metrics for etnagroup-ks.com (no cookies, no IP, no user-agent string).
-- Written by functions/api/track.ts and functions/api/contact.ts, read by /admin/metrics.
-- See docs/metrics/README.md.

CREATE TABLE IF NOT EXISTS pageviews (
  id         TEXT PRIMARY KEY,            -- random page-view id from the browser
  sid        TEXT NOT NULL,               -- random per-tab session id (kept in JS memory only)
  ts         INTEGER NOT NULL,            -- server time, unix ms
  month      TEXT NOT NULL,               -- 'YYYY-MM' (UTC)
  path       TEXT NOT NULL,               -- pathname only, never query or hash
  page_type  TEXT NOT NULL CHECK (page_type IN ('tour', 'listing', 'project', 'home', 'other')),
  project    TEXT,                        -- elsa | tiani | tara | joni
  tour       TEXT,                        -- tour id, tour pages only
  room       TEXT,                        -- first room seen, tour pages only
  engaged_s  INTEGER NOT NULL DEFAULT 0,  -- seconds the tab was visible, capped at 1800
  country    TEXT,                        -- 2-letter country code from Cloudflare
  device     TEXT CHECK (device IN ('mobile', 'desktop')),
  ref_host   TEXT                         -- external referrer hostname, first view of a session only
);
CREATE INDEX IF NOT EXISTS idx_pv_month ON pageviews(month, page_type);
CREATE INDEX IF NOT EXISTS idx_pv_sid ON pageviews(sid);

CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sid        TEXT NOT NULL,
  pv         TEXT,                        -- page view it happened on (NULL for enquiries)
  ts         INTEGER NOT NULL,            -- server time, unix ms
  month      TEXT NOT NULL,               -- 'YYYY-MM' (UTC)
  type       TEXT NOT NULL CHECK (type IN ('room', 'click', 'enquiry')),
  page_type  TEXT,                        -- page type the event happened on
  kind       TEXT,                        -- click: contact | phone | whatsapp | email | pdf; enquiry: form
  tour       TEXT,                        -- room events: tour id
  room       TEXT                         -- room events: room id
);
CREATE INDEX IF NOT EXISTS idx_ev_month ON events(month, type);
CREATE INDEX IF NOT EXISTS idx_ev_sid ON events(sid);
