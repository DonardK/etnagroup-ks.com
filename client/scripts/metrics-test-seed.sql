-- LOCAL ONLY. Deterministic test data for the /admin/metrics dashboard. Never run this against --remote.
-- Load into the local dev database (wipes any existing local metrics rows first):
--   cd client
--   npx wrangler d1 migrations apply etna-metrics --local
--   npx wrangler d1 execute etna-metrics --local --file scripts/metrics-test-seed.sql
-- Then open http://localhost:8788/admin/metrics?month=2026-11 (password from client/.dev.vars).
--
-- EXPECTED NUMBERS
-- 2026-11: views 9, tour views 3, tour share 33.3%, sessions 5, tour sessions 3,
--   avg engaged tour 2:00 (120 s, n=3), listing 1:00 (60 s, n=3), avg rooms per tour session 2.00 (6 rooms / 3),
--   clicks after tour / no tour: contact 0/1, phone 2/0, whatsapp 1/0, email 0/1 (click came BEFORE the tour view), pdf 1/0,
--   enquiries after tour 1, no tour 1; rate tour sessions 1/3 = 33.3%, other sessions 1/2 = 50.0%,
--   top apartments: Elsa A-66.39 m2 = 2, Elsa A-108.4 m2 = 1,
--   top rooms: Elsa A-108.4 m2 - Living room = 2, then five rooms with 1 view each (108.4 Kitchen & dining, 108.4 Bedroom 1, 66.39 Bedroom, 66.39 Kitchen & dining, 66.39 Living room),
--   countries (sessions): DE 2, XK 2, CH 1; devices: mobile 3, desktop 2.
-- 2026-12: views 8, tour views 3, tour share 37.5%, sessions 5, tour sessions 3,
--   avg engaged tour 5:00 (300 s, n=1), listing 1:13 (72.5 s, n=2), avg rooms per tour session 1.33 (4 / 3),
--   clicks after tour / no tour: contact 2/0, phone 0/1, others 0/0,
--   enquiries after tour 2, no tour 0; rate tour sessions 2/3 = 66.7%, other sessions 0/2 = 0.0%,
--   top apartments: Elsa A-114.52 m2 = 2 (the unknown tour is excluded),
--   top rooms: Elsa A-114.52 m2 - Living room = 2, Entrance 1, Terrace 1,
--   countries (sessions): DE 2, CH 1, XK 1, Unknown 1; devices: mobile 2, desktop 3.

DELETE FROM events;
DELETE FROM pageviews;

INSERT INTO pageviews (id, sid, ts, month, path, page_type, project, tour, room, engaged_s, country, device, ref_host) VALUES
('seed-p01','seed-s001',(strftime('%s','2026-11-10 12:00:00')*1000),'2026-11','/','home',NULL,NULL,NULL,30,'DE','mobile','google.com'),
('seed-p02','seed-s001',(strftime('%s','2026-11-10 12:01:00')*1000),'2026-11','/360/elsa-a-108-4/living','tour','elsa','elsa-a-108-4','living',120,'DE','mobile',NULL),
('seed-p03','seed-s001',(strftime('%s','2026-11-10 12:05:00')*1000),'2026-11','/elsaresidence-bllokua','listing','elsa',NULL,NULL,60,'DE','mobile',NULL),
('seed-p04','seed-s002',(strftime('%s','2026-11-11 09:00:00')*1000),'2026-11','/360/elsa-a-66-39/living','tour','elsa','elsa-a-66-39','living',180,'XK','desktop',NULL),
('seed-p05','seed-s003',(strftime('%s','2026-11-12 10:00:00')*1000),'2026-11','/','home',NULL,NULL,NULL,20,'DE','desktop',NULL),
('seed-p06','seed-s003',(strftime('%s','2026-11-12 10:01:00')*1000),'2026-11','/elsaresidence-bllokub','listing','elsa',NULL,NULL,90,'DE','desktop',NULL),
('seed-p07','seed-s004',(strftime('%s','2026-11-13 15:00:00')*1000),'2026-11','/projektet/tiani','project','tiani',NULL,NULL,0,'CH','mobile',NULL),
('seed-p08','seed-s005',(strftime('%s','2026-11-14 18:00:00')*1000),'2026-11','/tararesidence-apartments','listing','tara',NULL,NULL,30,'XK','mobile',NULL),
('seed-p09','seed-s005',(strftime('%s','2026-11-14 18:05:00')*1000),'2026-11','/360/elsa-a-66-39/bedroom','tour','elsa','elsa-a-66-39','bedroom',60,'XK','mobile',NULL),
('seed-p10','seed-t001',(strftime('%s','2026-12-02 08:00:00')*1000),'2026-12','/','home',NULL,NULL,NULL,10,'DE','mobile',NULL),
('seed-p11','seed-t001',(strftime('%s','2026-12-02 08:01:00')*1000),'2026-12','/360/elsa-a-114/entry','tour','elsa','elsa-a-114','entry',300,'DE','mobile',NULL),
('seed-p12','seed-t002',(strftime('%s','2026-12-03 11:00:00')*1000),'2026-12','/360/elsa-a-114/living','tour','elsa','elsa-a-114','living',0,'DE','desktop',NULL),
('seed-p13','seed-t002',(strftime('%s','2026-12-03 11:05:00')*1000),'2026-12','/joniresidence-kati-3','listing','joni',NULL,NULL,45,'DE','desktop',NULL),
('seed-p14','seed-t003',(strftime('%s','2026-12-04 14:00:00')*1000),'2026-12','/','home',NULL,NULL,NULL,0,'CH','desktop',NULL),
('seed-p15','seed-t003',(strftime('%s','2026-12-04 14:01:00')*1000),'2026-12','/360/unknown-tour','tour',NULL,NULL,NULL,0,'CH','desktop',NULL),
('seed-p16','seed-t004',(strftime('%s','2026-12-05 16:00:00')*1000),'2026-12','/per-ne','other',NULL,NULL,NULL,15,NULL,'desktop',NULL),
('seed-p17','seed-t005',(strftime('%s','2026-12-06 19:00:00')*1000),'2026-12','/elsaresidence-bllokuc','listing','elsa',NULL,NULL,100,'XK','mobile',NULL);

INSERT INTO events (sid, pv, ts, month, type, page_type, kind, tour, room) VALUES
('seed-s001','seed-p02',(strftime('%s','2026-11-10 12:02:00')*1000),'2026-11','room','tour',NULL,'elsa-a-108-4','kitchen_dining'),
('seed-s001','seed-p02',(strftime('%s','2026-11-10 12:03:00')*1000),'2026-11','room','tour',NULL,'elsa-a-108-4','bedroom_1'),
('seed-s001','seed-p02',(strftime('%s','2026-11-10 12:04:00')*1000),'2026-11','room','tour',NULL,'elsa-a-108-4','living'),
('seed-s001','seed-p03',(strftime('%s','2026-11-10 12:06:00')*1000),'2026-11','click','listing','phone',NULL,NULL),
('seed-s001',NULL,(strftime('%s','2026-11-10 12:10:00')*1000),'2026-11','enquiry','other','form',NULL,NULL),
('seed-s002','seed-p04',(strftime('%s','2026-11-11 09:01:00')*1000),'2026-11','room','tour',NULL,'elsa-a-66-39','kitchen_dining'),
('seed-s002','seed-p04',(strftime('%s','2026-11-11 09:02:00')*1000),'2026-11','click','tour','whatsapp',NULL,NULL),
('seed-s002','seed-p04',(strftime('%s','2026-11-11 09:03:00')*1000),'2026-11','click','tour','pdf',NULL,NULL),
('seed-s003','seed-p06',(strftime('%s','2026-11-12 10:02:00')*1000),'2026-11','click','listing','contact',NULL,NULL),
('seed-s003',NULL,(strftime('%s','2026-11-12 10:05:00')*1000),'2026-11','enquiry','other','form',NULL,NULL),
('seed-s005','seed-p08',(strftime('%s','2026-11-14 18:01:00')*1000),'2026-11','click','listing','email',NULL,NULL),
('seed-s005','seed-p09',(strftime('%s','2026-11-14 18:06:00')*1000),'2026-11','click','tour','phone',NULL,NULL),
('seed-t001','seed-p11',(strftime('%s','2026-12-02 08:02:00')*1000),'2026-12','room','tour',NULL,'elsa-a-114','living'),
('seed-t001','seed-p11',(strftime('%s','2026-12-02 08:03:00')*1000),'2026-12','room','tour',NULL,'elsa-a-114','terrace'),
('seed-t001','seed-p11',(strftime('%s','2026-12-02 08:04:00')*1000),'2026-12','click','tour','contact',NULL,NULL),
('seed-t001','seed-p11',(strftime('%s','2026-12-02 08:05:00')*1000),'2026-12','click','tour','contact',NULL,NULL),
('seed-t001',NULL,(strftime('%s','2026-12-02 08:10:00')*1000),'2026-12','enquiry','other','form',NULL,NULL),
('seed-t003',NULL,(strftime('%s','2026-12-04 14:10:00')*1000),'2026-12','enquiry','other','form',NULL,NULL),
('seed-t005','seed-p17',(strftime('%s','2026-12-06 19:01:00')*1000),'2026-12','click','listing','phone',NULL,NULL);
