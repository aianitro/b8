-- Up Migration
-- One kind of travel record (plan/tasks/TV1-travel-unify/SPEC.md, sub-task TV1a; amendments A0a, A0d, A0e). The existing
-- trips row becomes the "travel item": its period may be absent, it has any number of places and any number of members,
-- and it carries two flags. Every visited place (place_visits) and every planned visit (place_plans) is converted into
-- items by the rules below, deterministically, WITHOUT writing any old table except the two columns named in the next
-- paragraph. Old pages, old routes and old tables keep working off the old tables until TV1b/TV1c/TV1d.
--
-- CHANGE CLASS (BUILD.md section 9.2): BREAKING (CONTROLLED). Three trips columns go from NOT NULL to nullable, which
-- changes the read shape of trips for every consumer; all consumers are in this repository and are updated by TV1a. New
-- tables and columns are additive. The only writes to an OLD table are (1) plan_fare_watches.trip_id, a new nullable
-- column, filled for the watches that map to an item, and (2) plan_fare_watches.destinations of the ONE watch that
-- survives when several plans linked to the same trip each carried a watch (the distinct, ascending, at most six union).
-- No money column, trip line, trip charge, dismissal, visit, plan, plan member, fare check, deal, notice or setting is
-- written. No row is seeded: the converted rows are the household's own data, and this repository is public.
--
-- ─── WHAT THE ITEM IS ────────────────────────────────────────────────────────────────────────
--
--   trips.precision, start_text, end_text  — now nullable TOGETHER (trips_period_all_or_none). All three NULL means
--       "date unknown": the item is Past, sorts after every dated past item, and counts toward no year's roll-up, no
--       suggestion window and no fare search. NULL means unknown here, never an empty string, never a year 0000, never an
--       epoch. A half-set triple is unstorable.
--   trips year range (amendment A0d)       — the year unit of a period widens from 2000-2100 to 1900-2100 in the two shape
--       CHECKs, because place_visits.first_year allows 1900-2100 and a visit made in the 1980s must keep its year when it
--       becomes an item. The roll-up year query is NOT widened (the contract keeps 2000-2100 there through its own
--       constant), so a pre-2000 item is simply never in a roll-up.
--   trips.went          — TRUE = "we already went", although the period has not ended. It exists because a visit whose
--       first-visit year is the current year becomes a year-period item, and a year period ends on 31 December, so without
--       the flag a place visited this year would show as a planned (hollow) pin until January. Default FALSE; the
--       migration sets it TRUE on exactly the converted visits whose year is at or after the current year.
--   trips.needs_confirm — TRUE = "Did you go?" is pending (amendment A0a, owner decision D11). Set by the migration ONLY on
--       an item converted from an UNLINKED plan whose date has already passed (a day plan: the day is before CURRENT_DATE;
--       a month plan: the last day of the month is before CURRENT_DATE). The item stays UPCOMING until the owner answers.
--       NOT NULL, default FALSE. A request can never set it to TRUE; only this migration does.
--       CHECKs: not both went and needs_confirm (trips_went_confirm_exclusive), and a pending question needs a date
--       (trips_confirm_needs_date: an undated item is Past by rule, so "pending, upcoming, undated" would contradict it).
--   trip_places  (trip_id, place_kind, place_code, place_name) — the places of an item: a catalog country, US state or
--       national park, or (place_name NOT NULL) a typed name INSIDE a catalog country or state, in which case
--       (place_kind, place_code) is the PARENT. NULL place_name means "the place is the catalog entry", not "unknown name".
--       Same code shape and name rules as place_plans (PL2a). One row per (trip, kind, code, lower(coalesce(name, ''))).
--       An item may have no place at all (every trip that existed before this migration), and then it contributes nothing
--       to the map. NO foreign key to a catalog: the catalogs live in code, so an orphan is possible later; it is invisible
--       to the app and deletable.
--   trip_members (trip_id, member_id)   — who went (or intends to go). Primary key (trip_id, member_id). Deleting a
--       household member removes only that membership; the item survives, even with no member left. The memberless-plan
--       trigger of place_plans does NOT apply to items.
--   plan_fare_watches.trip_id           — the item the watch's plan became (see "FARE-WATCH BACKFILL"). NULL = the watch
--       is not mapped to an item (a superseded watch, or the plan was an orphan). Unique where not NULL; ON DELETE CASCADE,
--       so deleting an item removes its watch, checks and deals, as deleting a plan does today.
--   trip_conversion_origins (trip_id, source) — provenance only: which items THIS migration created, and from what, so the
--       Down can remove exactly them and nothing the owner made before or after. Nothing reads it at run time. TV1d may drop
--       it. It is not a derived value: it records a fact about the past that cannot be recomputed.
--
-- ─── NOTHING DERIVED IS STORED ───────────────────────────────────────────────────────────────
--
-- Past / Upcoming is NOT a column. It is a read-time rule against the database's CURRENT_DATE: past = NOT needs_confirm AND
-- (undated OR period end before today OR went). Today and the current month and the current year are NOT past. Per-member
-- counts and map pins are derived from items on every read. No CHECK compares a column with CURRENT_DATE (not immutable,
-- and a CHECK a restore can fail is a trap).
--
-- ─── THE CONVERSION RULES ────────────────────────────────────────────────────────────────────
--
-- Names. SQL cannot read packages/contracts/placesCatalog.ts, so the catalog names are embedded below as a VALUES table that
-- exists only for the duration of this migration (a temporary table). A contract test compares it with the catalog, so a
-- name that drifts fails CI. A (kind, code) that is not in this table is an ORPHAN: it is converted to nothing, stays in the
-- old table, and is counted in a NOTICE.
--
-- Visits (D6, Q10). One PAST item per (place, first-visit year): members who share the place AND the year are combined.
--   - year known: precision 'year', start_text = end_text = the year. went = TRUE when the year is at or after the current
--     year, otherwise FALSE.
--   - year unknown (NULL): ONE undated item per place, holding every member whose year is unknown. It is not mixed into a
--     dated item. Most real visits are of this kind, so every statement below is set-based; nothing loops per row.
--   - the item's name is the catalog name of the place (Q8), for example the country's own name.
--
-- Plans (D7, Q11), orphans skipped.
--   - a plan LINKED to a trip: its place (with its typed name, if any) and its members are added to that trip, as the union
--     of everything linked to it. The trip's own name, note, period, budget, lines, charges and dismissals are untouched,
--     and no new item is created. Two plans on one trip naming the same place yield that place once (the unique index
--     decides; the INSERT ignores the duplicate) with the members unioned.
--   - a plan NOT linked: its own item with the plan's date (precision 'day' or 'month', start = end), the plan's place
--     (typed name kept) and members. needs_confirm per the rule above; went FALSE. The name is the place label exactly as
--     the contract's planPlaceLabel renders it: the catalog name, or "typed name, catalog name" for a typed place. A trips
--     name is limited to 80 characters while a typed name may be 60 and a country name up to 24 with the ", " between, so a
--     label longer than 80 is cut to 80 characters and trimmed; the full typed name is kept in trip_places.
--
-- Ids and order (amendment A0e). Converted items get EXPLICIT ids, max(existing id) + row_number(), in this order: visit
-- items by place kind (country, state, park), then place code in byte order, then year ascending with undated last; then plan
-- items by plan id ascending. The id sequence is then set to at least the largest id, so a later insert never collides.
-- Because the ids are explicit and the Down sets the sequence back to the remaining maximum, up, down, up produces the same
-- table, ids included. A consequence the Down accepts: after it, ids of removed items are issued again.
--
-- ─── FARE-WATCH BACKFILL (F1/F2, Q12; TV1c switches the code, this only maps) ────────────────
--
-- Each watch whose plan is not an orphan gets trip_id = the trip its plan is linked to, or else the new item the plan became.
-- Several plans linked to ONE trip may each carry a watch: the watch of the LOWEST plan id keeps trip_id; its destinations
-- become the distinct union of all those watches' destinations, ascending, the first six; its nights and target_price stay
-- its own. The others keep trip_id NULL and are superseded (their rows, checks and deals stay until TV1d; the daily job still
-- reads watches by plan id). A watch alone on its trip keeps its destinations in their stored order. The search key of a
-- merged watch may start a new lineage; this is accepted.
--
-- ─── WHAT THE DATABASE DOES NOT CHECK ────────────────────────────────────────────────────────
--
-- That a place code is in the catalog, that a typed name is NFC and free of invisible characters (the contract's
-- normalizePlanName), that a day exists in its month, and that "did you go" is only pending for a past date. Those are the
-- contract's and the routes' rules.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- Revert the application code (TV1a and anything built on it) FIRST, so nothing reads or writes the new columns and tables.
-- The Down is NOT lossless. It DELETES: every item this migration created (and whatever the owner added to those items
-- since: lines, charges, dismissals), every undated item, every dated item with a year before 2000 (the restored shape
-- CHECK cannot hold it), and all places, members, flags and fare-watch mappings. The destinations list of a merged watch is
-- NOT split back. Old visits, plans, plan members, watches, checks and deals are never touched by this migration, so the
-- old model is intact after a Down. Back up first (BUILD.md section 9.3), to a path outside the repository, printing nothing:
--
--   \copy trips TO '<a path outside the repo>/trips.csv' CSV HEADER
--   \copy trip_lines TO '<a path outside the repo>/trip_lines.csv' CSV HEADER
--   \copy trip_charges TO '<a path outside the repo>/trip_charges.csv' CSV HEADER
--   \copy trip_dismissals TO '<a path outside the repo>/trip_dismissals.csv' CSV HEADER
--   \copy trip_places TO '<a path outside the repo>/trip_places.csv' CSV HEADER
--   \copy trip_members TO '<a path outside the repo>/trip_members.csv' CSV HEADER
--   \copy trip_conversion_origins TO '<a path outside the repo>/trip_conversion_origins.csv' CSV HEADER
--   \copy plan_fare_watches TO '<a path outside the repo>/plan_fare_watches.csv' CSV HEADER
--
-- The Up itself rewrites no existing row except the two plan_fare_watches columns above, so it needs no backup beyond
-- the first line and plan_fare_watches, which are cheap and recommended.

-- ─── trips: nullable period, wider year range, two flags ─────────────────────────────────────

ALTER TABLE trips
  DROP CONSTRAINT trips_start_text_shape,
  DROP CONSTRAINT trips_end_text_shape;

ALTER TABLE trips
  ALTER COLUMN precision DROP NOT NULL,
  ALTER COLUMN start_text DROP NOT NULL,
  ALTER COLUMN end_text DROP NOT NULL;

ALTER TABLE trips
  ADD COLUMN went BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN needs_confirm BOOLEAN NOT NULL DEFAULT FALSE;

-- All three NULL or none. Each comparison is a plain boolean (never NULL), so a half-set triple fails.
ALTER TABLE trips
  ADD CONSTRAINT trips_period_all_or_none CHECK (
    (precision IS NULL) = (start_text IS NULL) AND (precision IS NULL) = (end_text IS NULL)),
  ADD CONSTRAINT trips_start_text_shape CHECK (
    precision IS NULL
    OR CASE precision
         WHEN 'day'   THEN start_text ~ '^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
         WHEN 'month' THEN start_text ~ '^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'
         WHEN 'year'  THEN start_text ~ '^(19[0-9]{2}|20[0-9]{2}|2100)$'
         ELSE false
       END),
  ADD CONSTRAINT trips_end_text_shape CHECK (
    precision IS NULL
    OR CASE precision
         WHEN 'day'   THEN end_text ~ '^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
         WHEN 'month' THEN end_text ~ '^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'
         WHEN 'year'  THEN end_text ~ '^(19[0-9]{2}|20[0-9]{2}|2100)$'
         ELSE false
       END),
  ADD CONSTRAINT trips_went_confirm_exclusive CHECK (NOT (went AND needs_confirm)),
  ADD CONSTRAINT trips_confirm_needs_date CHECK (NOT needs_confirm OR precision IS NOT NULL);

-- trips_end_not_before_start (end_text >= start_text) is unchanged: a CHECK passes when its operands are NULL, which is
-- exactly the undated case, and the all-or-none CHECK already forbids a half-set triple.

-- ─── trip_places, trip_members, trip_conversion_origins, plan_fare_watches.trip_id ──────────

CREATE TABLE trip_places (
  trip_id     INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  place_kind  TEXT NOT NULL
                CONSTRAINT trip_places_kind_check CHECK (place_kind IN ('country', 'state', 'park')),
  place_code  TEXT NOT NULL,
  place_name  TEXT,
  CONSTRAINT trip_places_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      ELSE false
    END),
  CONSTRAINT trip_places_name_parent_kind CHECK (place_name IS NULL OR place_kind IN ('country', 'state')),
  CONSTRAINT trip_places_name_length CHECK (place_name IS NULL OR char_length(place_name) BETWEEN 1 AND 60),
  CONSTRAINT trip_places_name_check CHECK (
    place_name IS NULL
    OR (place_name = btrim(place_name, ' ')
        AND place_name !~ '  '
        AND place_name !~ '[[:cntrl:]]'))
);

-- One place once per item; a typed name and a catalog entry on one parent coexist, "Kyoto" and "kyoto" do not. An expression
-- index, not a constraint (a constraint cannot hold an expression), so a duplicate raises SQLSTATE 23505 and ON CONFLICT
-- must use inference or no target. The leading trip_id also serves "the places of this item".
CREATE UNIQUE INDEX trip_places_trip_place_key
  ON trip_places (trip_id, place_kind, place_code, (COALESCE(lower(place_name), '')));

CREATE TABLE trip_members (
  trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES household_members(id) ON DELETE CASCADE,
  CONSTRAINT trip_members_pkey PRIMARY KEY (trip_id, member_id)
);

-- Serves the member-deletion cascade and the per-member map derivation; the primary key leads with trip_id and cannot.
CREATE INDEX trip_members_member_idx ON trip_members (member_id);

CREATE TABLE trip_conversion_origins (
  trip_id  INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  source   TEXT NOT NULL CONSTRAINT trip_conversion_origins_source_check CHECK (source IN ('visit', 'plan'))
);

ALTER TABLE plan_fare_watches
  ADD COLUMN trip_id INTEGER
    CONSTRAINT plan_fare_watches_trip_id_fkey REFERENCES trips(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX plan_fare_watches_trip_key ON plan_fare_watches (trip_id) WHERE trip_id IS NOT NULL;

-- ─── the catalog names (a temporary table; a contract test pins it to placesCatalog.ts) ──────

CREATE TEMP TABLE tv1a_names (kind TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (kind, code)) ON COMMIT DROP;

INSERT INTO tv1a_names (kind, code, name) VALUES
('country', 'AF', 'Afghanistan'),
('country', 'AL', 'Albania'),
('country', 'DZ', 'Algeria'),
('country', 'AD', 'Andorra'),
('country', 'AO', 'Angola'),
('country', 'AG', 'Antigua & Barbuda'),
('country', 'AR', 'Argentina'),
('country', 'AM', 'Armenia'),
('country', 'AU', 'Australia'),
('country', 'AT', 'Austria'),
('country', 'AZ', 'Azerbaijan'),
('country', 'BS', 'Bahamas'),
('country', 'BH', 'Bahrain'),
('country', 'BD', 'Bangladesh'),
('country', 'BB', 'Barbados'),
('country', 'BY', 'Belarus'),
('country', 'BE', 'Belgium'),
('country', 'BZ', 'Belize'),
('country', 'BJ', 'Benin'),
('country', 'BT', 'Bhutan'),
('country', 'BO', 'Bolivia'),
('country', 'BA', 'Bosnia & Herzegovina'),
('country', 'BW', 'Botswana'),
('country', 'BR', 'Brazil'),
('country', 'BN', 'Brunei'),
('country', 'BG', 'Bulgaria'),
('country', 'BF', 'Burkina Faso'),
('country', 'BI', 'Burundi'),
('country', 'KH', 'Cambodia'),
('country', 'CM', 'Cameroon'),
('country', 'CA', 'Canada'),
('country', 'CV', 'Cape Verde'),
('country', 'CF', 'Central African Republic'),
('country', 'TD', 'Chad'),
('country', 'CL', 'Chile'),
('country', 'CN', 'China'),
('country', 'CO', 'Colombia'),
('country', 'KM', 'Comoros'),
('country', 'CG', 'Congo - Brazzaville'),
('country', 'CD', 'Congo - Kinshasa'),
('country', 'CR', 'Costa Rica'),
('country', 'CI', 'Côte d’Ivoire'),
('country', 'HR', 'Croatia'),
('country', 'CU', 'Cuba'),
('country', 'CY', 'Cyprus'),
('country', 'CZ', 'Czechia'),
('country', 'DK', 'Denmark'),
('country', 'DJ', 'Djibouti'),
('country', 'DM', 'Dominica'),
('country', 'DO', 'Dominican Republic'),
('country', 'EC', 'Ecuador'),
('country', 'EG', 'Egypt'),
('country', 'SV', 'El Salvador'),
('country', 'GQ', 'Equatorial Guinea'),
('country', 'ER', 'Eritrea'),
('country', 'EE', 'Estonia'),
('country', 'SZ', 'Eswatini'),
('country', 'ET', 'Ethiopia'),
('country', 'FJ', 'Fiji'),
('country', 'FI', 'Finland'),
('country', 'FR', 'France'),
('country', 'GA', 'Gabon'),
('country', 'GM', 'Gambia'),
('country', 'GE', 'Georgia'),
('country', 'DE', 'Germany'),
('country', 'GH', 'Ghana'),
('country', 'GR', 'Greece'),
('country', 'GD', 'Grenada'),
('country', 'GT', 'Guatemala'),
('country', 'GN', 'Guinea'),
('country', 'GW', 'Guinea-Bissau'),
('country', 'GY', 'Guyana'),
('country', 'HT', 'Haiti'),
('country', 'HN', 'Honduras'),
('country', 'HU', 'Hungary'),
('country', 'IS', 'Iceland'),
('country', 'IN', 'India'),
('country', 'ID', 'Indonesia'),
('country', 'IR', 'Iran'),
('country', 'IQ', 'Iraq'),
('country', 'IE', 'Ireland'),
('country', 'IL', 'Israel'),
('country', 'IT', 'Italy'),
('country', 'JM', 'Jamaica'),
('country', 'JP', 'Japan'),
('country', 'JO', 'Jordan'),
('country', 'KZ', 'Kazakhstan'),
('country', 'KE', 'Kenya'),
('country', 'KI', 'Kiribati'),
('country', 'KW', 'Kuwait'),
('country', 'KG', 'Kyrgyzstan'),
('country', 'LA', 'Laos'),
('country', 'LV', 'Latvia'),
('country', 'LB', 'Lebanon'),
('country', 'LS', 'Lesotho'),
('country', 'LR', 'Liberia'),
('country', 'LY', 'Libya'),
('country', 'LI', 'Liechtenstein'),
('country', 'LT', 'Lithuania'),
('country', 'LU', 'Luxembourg'),
('country', 'MG', 'Madagascar'),
('country', 'MW', 'Malawi'),
('country', 'MY', 'Malaysia'),
('country', 'MV', 'Maldives'),
('country', 'ML', 'Mali'),
('country', 'MT', 'Malta'),
('country', 'MH', 'Marshall Islands'),
('country', 'MR', 'Mauritania'),
('country', 'MU', 'Mauritius'),
('country', 'MX', 'Mexico'),
('country', 'FM', 'Micronesia'),
('country', 'MD', 'Moldova'),
('country', 'MC', 'Monaco'),
('country', 'MN', 'Mongolia'),
('country', 'ME', 'Montenegro'),
('country', 'MA', 'Morocco'),
('country', 'MZ', 'Mozambique'),
('country', 'MM', 'Myanmar (Burma)'),
('country', 'NA', 'Namibia'),
('country', 'NR', 'Nauru'),
('country', 'NP', 'Nepal'),
('country', 'NL', 'Netherlands'),
('country', 'NZ', 'New Zealand'),
('country', 'NI', 'Nicaragua'),
('country', 'NE', 'Niger'),
('country', 'NG', 'Nigeria'),
('country', 'KP', 'North Korea'),
('country', 'MK', 'North Macedonia'),
('country', 'NO', 'Norway'),
('country', 'OM', 'Oman'),
('country', 'PK', 'Pakistan'),
('country', 'PW', 'Palau'),
('country', 'PS', 'Palestine'),
('country', 'PA', 'Panama'),
('country', 'PG', 'Papua New Guinea'),
('country', 'PY', 'Paraguay'),
('country', 'PE', 'Peru'),
('country', 'PH', 'Philippines'),
('country', 'PL', 'Poland'),
('country', 'PT', 'Portugal'),
('country', 'QA', 'Qatar'),
('country', 'RO', 'Romania'),
('country', 'RU', 'Russia'),
('country', 'RW', 'Rwanda'),
('country', 'WS', 'Samoa'),
('country', 'SM', 'San Marino'),
('country', 'ST', 'São Tomé & Príncipe'),
('country', 'SA', 'Saudi Arabia'),
('country', 'SN', 'Senegal'),
('country', 'RS', 'Serbia'),
('country', 'SC', 'Seychelles'),
('country', 'SL', 'Sierra Leone'),
('country', 'SG', 'Singapore'),
('country', 'SK', 'Slovakia'),
('country', 'SI', 'Slovenia'),
('country', 'SB', 'Solomon Islands'),
('country', 'SO', 'Somalia'),
('country', 'ZA', 'South Africa'),
('country', 'KR', 'South Korea'),
('country', 'SS', 'South Sudan'),
('country', 'ES', 'Spain'),
('country', 'LK', 'Sri Lanka'),
('country', 'KN', 'St. Kitts & Nevis'),
('country', 'LC', 'St. Lucia'),
('country', 'VC', 'St. Vincent & Grenadines'),
('country', 'SD', 'Sudan'),
('country', 'SR', 'Suriname'),
('country', 'SE', 'Sweden'),
('country', 'CH', 'Switzerland'),
('country', 'SY', 'Syria'),
('country', 'TJ', 'Tajikistan'),
('country', 'TZ', 'Tanzania'),
('country', 'TH', 'Thailand'),
('country', 'TL', 'Timor-Leste'),
('country', 'TG', 'Togo'),
('country', 'TO', 'Tonga'),
('country', 'TT', 'Trinidad & Tobago'),
('country', 'TN', 'Tunisia'),
('country', 'TR', 'Türkiye'),
('country', 'TM', 'Turkmenistan'),
('country', 'TV', 'Tuvalu'),
('country', 'UG', 'Uganda'),
('country', 'UA', 'Ukraine'),
('country', 'AE', 'United Arab Emirates'),
('country', 'GB', 'United Kingdom'),
('country', 'US', 'United States'),
('country', 'UY', 'Uruguay'),
('country', 'UZ', 'Uzbekistan'),
('country', 'VU', 'Vanuatu'),
('country', 'VA', 'Vatican City'),
('country', 'VE', 'Venezuela'),
('country', 'VN', 'Vietnam'),
('country', 'YE', 'Yemen'),
('country', 'ZM', 'Zambia'),
('country', 'ZW', 'Zimbabwe'),
('state', 'AL', 'Alabama'),
('state', 'AK', 'Alaska'),
('state', 'AZ', 'Arizona'),
('state', 'AR', 'Arkansas'),
('state', 'CA', 'California'),
('state', 'CO', 'Colorado'),
('state', 'CT', 'Connecticut'),
('state', 'DE', 'Delaware'),
('state', 'DC', 'District of Columbia'),
('state', 'FL', 'Florida'),
('state', 'GA', 'Georgia'),
('state', 'HI', 'Hawaii'),
('state', 'ID', 'Idaho'),
('state', 'IL', 'Illinois'),
('state', 'IN', 'Indiana'),
('state', 'IA', 'Iowa'),
('state', 'KS', 'Kansas'),
('state', 'KY', 'Kentucky'),
('state', 'LA', 'Louisiana'),
('state', 'ME', 'Maine'),
('state', 'MD', 'Maryland'),
('state', 'MA', 'Massachusetts'),
('state', 'MI', 'Michigan'),
('state', 'MN', 'Minnesota'),
('state', 'MS', 'Mississippi'),
('state', 'MO', 'Missouri'),
('state', 'MT', 'Montana'),
('state', 'NE', 'Nebraska'),
('state', 'NV', 'Nevada'),
('state', 'NH', 'New Hampshire'),
('state', 'NJ', 'New Jersey'),
('state', 'NM', 'New Mexico'),
('state', 'NY', 'New York'),
('state', 'NC', 'North Carolina'),
('state', 'ND', 'North Dakota'),
('state', 'OH', 'Ohio'),
('state', 'OK', 'Oklahoma'),
('state', 'OR', 'Oregon'),
('state', 'PA', 'Pennsylvania'),
('state', 'RI', 'Rhode Island'),
('state', 'SC', 'South Carolina'),
('state', 'SD', 'South Dakota'),
('state', 'TN', 'Tennessee'),
('state', 'TX', 'Texas'),
('state', 'UT', 'Utah'),
('state', 'VT', 'Vermont'),
('state', 'VA', 'Virginia'),
('state', 'WA', 'Washington'),
('state', 'WV', 'West Virginia'),
('state', 'WI', 'Wisconsin'),
('state', 'WY', 'Wyoming'),
('park', 'acad', 'Acadia'),
('park', 'npsa', 'American Samoa'),
('park', 'arch', 'Arches'),
('park', 'badl', 'Badlands'),
('park', 'bibe', 'Big Bend'),
('park', 'bisc', 'Biscayne'),
('park', 'blca', 'Black Canyon of the Gunnison'),
('park', 'brca', 'Bryce Canyon'),
('park', 'cany', 'Canyonlands'),
('park', 'care', 'Capitol Reef'),
('park', 'cave', 'Carlsbad Caverns'),
('park', 'chis', 'Channel Islands'),
('park', 'cong', 'Congaree'),
('park', 'crla', 'Crater Lake'),
('park', 'cuva', 'Cuyahoga Valley'),
('park', 'deva', 'Death Valley'),
('park', 'dena', 'Denali'),
('park', 'drto', 'Dry Tortugas'),
('park', 'ever', 'Everglades'),
('park', 'gaar', 'Gates of the Arctic'),
('park', 'jeff', 'Gateway Arch'),
('park', 'glac', 'Glacier'),
('park', 'glba', 'Glacier Bay'),
('park', 'grca', 'Grand Canyon'),
('park', 'grte', 'Grand Teton'),
('park', 'grba', 'Great Basin'),
('park', 'grsa', 'Great Sand Dunes'),
('park', 'grsm', 'Great Smoky Mountains'),
('park', 'gumo', 'Guadalupe Mountains'),
('park', 'hale', 'Haleakalā'),
('park', 'havo', 'Hawaii Volcanoes'),
('park', 'hosp', 'Hot Springs'),
('park', 'indu', 'Indiana Dunes'),
('park', 'isro', 'Isle Royale'),
('park', 'jotr', 'Joshua Tree'),
('park', 'katm', 'Katmai'),
('park', 'kefj', 'Kenai Fjords'),
('park', 'kica', 'Kings Canyon'),
('park', 'kova', 'Kobuk Valley'),
('park', 'lacl', 'Lake Clark'),
('park', 'lavo', 'Lassen Volcanic'),
('park', 'maca', 'Mammoth Cave'),
('park', 'meve', 'Mesa Verde'),
('park', 'mora', 'Mount Rainier'),
('park', 'neri', 'New River Gorge'),
('park', 'noca', 'North Cascades'),
('park', 'olym', 'Olympic'),
('park', 'pefo', 'Petrified Forest'),
('park', 'pinn', 'Pinnacles'),
('park', 'redw', 'Redwood'),
('park', 'romo', 'Rocky Mountain'),
('park', 'sagu', 'Saguaro'),
('park', 'sequ', 'Sequoia'),
('park', 'shen', 'Shenandoah'),
('park', 'thro', 'Theodore Roosevelt'),
('park', 'viis', 'Virgin Islands'),
('park', 'voya', 'Voyageurs'),
('park', 'whsa', 'White Sands'),
('park', 'wica', 'Wind Cave'),
('park', 'wrst', 'Wrangell-St. Elias'),
('park', 'yell', 'Yellowstone'),
('park', 'yose', 'Yosemite'),
('park', 'zion', 'Zion');

-- ─── plan to item mapping and the item rows, all computed BEFORE anything is inserted ────────
--
-- base is the largest existing trips id; the explicit ids of the visit items follow it and the ids of the plan items follow
-- those. Both temporary tables are built from the old tables as they are now, so the later INSERTs cannot affect them.

CREATE TEMP TABLE tv1a_visit_items ON COMMIT DROP AS
SELECT b.base + row_number() OVER (
         ORDER BY CASE v.place_kind WHEN 'country' THEN 1 WHEN 'state' THEN 2 ELSE 3 END,
                  v.place_code COLLATE "C",
                  v.first_year NULLS LAST) AS trip_id,
       v.place_kind AS kind,
       v.place_code AS code,
       v.first_year AS year,
       n.name AS name
  FROM (SELECT DISTINCT place_kind, place_code, first_year FROM place_visits) v
  JOIN tv1a_names n ON n.kind = v.place_kind AND n.code = v.place_code
 CROSS JOIN (SELECT COALESCE(max(id), 0) AS base FROM trips) b;

CREATE TEMP TABLE tv1a_plan_items ON COMMIT DROP AS
SELECT b.base + row_number() OVER (ORDER BY p.id) AS trip_id,
       p.id AS plan_id,
       p.place_kind AS kind,
       p.place_code AS code,
       p.place_name AS place_name,
       p.plan_precision AS precision,
       CASE p.plan_precision
         WHEN 'day' THEN to_char(p.plan_date, 'YYYY-MM-DD')
         ELSE to_char(p.plan_date, 'YYYY-MM')
       END AS period_text,
       (CASE p.plan_precision
          WHEN 'day' THEN p.plan_date
          ELSE (date_trunc('month', p.plan_date) + INTERVAL '1 month' - INTERVAL '1 day')::date
        END) < CURRENT_DATE AS needs_confirm,
       btrim(left(CASE WHEN p.place_name IS NULL THEN n.name ELSE p.place_name || ', ' || n.name END, 80),
             E' \t\n\r\f\x0B') AS name
  FROM place_plans p
  JOIN tv1a_names n ON n.kind = p.place_kind AND n.code = p.place_code
 CROSS JOIN (SELECT COALESCE(max(id), 0) + (SELECT count(*) FROM tv1a_visit_items) AS base FROM trips) b
 WHERE p.trip_id IS NULL;

-- Every non-orphan plan with the item it now belongs to: its linked trip, or the item it became.
CREATE TEMP TABLE tv1a_plan_trip ON COMMIT DROP AS
SELECT p.id AS plan_id, p.trip_id AS trip_id
  FROM place_plans p
  JOIN tv1a_names n ON n.kind = p.place_kind AND n.code = p.place_code
 WHERE p.trip_id IS NOT NULL
UNION ALL
SELECT plan_id, trip_id FROM tv1a_plan_items;

DO $$
DECLARE
  orphan_visits INTEGER;
  orphan_plans  INTEGER;
BEGIN
  SELECT count(*) INTO orphan_visits FROM place_visits v
   WHERE NOT EXISTS (SELECT 1 FROM tv1a_names n WHERE n.kind = v.place_kind AND n.code = v.place_code);
  SELECT count(*) INTO orphan_plans FROM place_plans p
   WHERE NOT EXISTS (SELECT 1 FROM tv1a_names n WHERE n.kind = p.place_kind AND n.code = p.place_code);
  RAISE NOTICE 'travel_items: % visit row(s) and % plan row(s) name a place outside the catalog and were not converted', orphan_visits, orphan_plans;
END
$$;

-- ─── the items ───────────────────────────────────────────────────────────────────────────────

INSERT INTO trips (id, name, precision, start_text, end_text, went, needs_confirm)
SELECT trip_id, name,
       CASE WHEN year IS NULL THEN NULL ELSE 'year' END,
       year::text,
       year::text,
       COALESCE(year >= EXTRACT(YEAR FROM CURRENT_DATE)::int, FALSE),
       FALSE
  FROM tv1a_visit_items
UNION ALL
SELECT trip_id, name, precision, period_text, period_text, FALSE, needs_confirm
  FROM tv1a_plan_items
ORDER BY 1;

INSERT INTO trip_conversion_origins (trip_id, source)
SELECT trip_id, 'visit' FROM tv1a_visit_items
UNION ALL
SELECT trip_id, 'plan' FROM tv1a_plan_items;

-- Places: one per visit item; every non-orphan plan adds its place to its item (a linked plan to its trip). A duplicate on
-- one item (two linked plans naming the same place) is skipped by the unique index.
INSERT INTO trip_places (trip_id, place_kind, place_code)
SELECT trip_id, kind, code FROM tv1a_visit_items;

INSERT INTO trip_places (trip_id, place_kind, place_code, place_name)
SELECT t.trip_id, p.place_kind, p.place_code, p.place_name
  FROM tv1a_plan_trip t
  JOIN place_plans p ON p.id = t.plan_id
ON CONFLICT DO NOTHING;

-- Members: the visit's members for a visit item (those who share the place and the year, undated ones together); the plan's
-- members for a plan's item or linked trip, unioned by the primary key.
INSERT INTO trip_members (trip_id, member_id)
SELECT DISTINCT i.trip_id, v.member_id
  FROM place_visits v
  JOIN tv1a_visit_items i
    ON i.kind = v.place_kind AND i.code = v.place_code AND i.year IS NOT DISTINCT FROM v.first_year;

INSERT INTO trip_members (trip_id, member_id)
SELECT t.trip_id, pm.member_id
  FROM tv1a_plan_trip t
  JOIN place_plan_members pm ON pm.plan_id = t.plan_id
ON CONFLICT DO NOTHING;

-- Keep the id sequence at or above the largest id, so the next ordinary insert cannot collide with an explicit id. Only when
-- something was converted (a database with no old rows keeps its sequence untouched).
DO $$
DECLARE
  seq   TEXT := pg_get_serial_sequence('trips', 'id');
  cur   BIGINT;
  top   INTEGER;
BEGIN
  IF EXISTS (SELECT 1 FROM trip_conversion_origins) THEN
    EXECUTE format('SELECT last_value FROM %s', seq) INTO cur;
    SELECT max(id) INTO top FROM trips;
    PERFORM setval(seq::regclass, GREATEST(cur, top));
  END IF;
END
$$;

-- ─── fare-watch backfill ─────────────────────────────────────────────────────────────────────

WITH ranked AS (
  SELECT t.trip_id,
         w.plan_id,
         w.destinations,
         row_number() OVER (PARTITION BY t.trip_id ORDER BY w.plan_id) AS rn,
         count(*) OVER (PARTITION BY t.trip_id) AS n
    FROM plan_fare_watches w
    JOIN tv1a_plan_trip t ON t.plan_id = w.plan_id
),
winners AS (
  SELECT r.trip_id,
         r.plan_id,
         CASE
           WHEN r.n = 1 THEN r.destinations
           ELSE ARRAY(
             SELECT d.code
               FROM (SELECT DISTINCT u.code
                       FROM ranked r2, unnest(r2.destinations) AS u(code)
                      WHERE r2.trip_id = r.trip_id) d
              ORDER BY d.code COLLATE "C"
              LIMIT 6)
         END AS dest
    FROM ranked r
   WHERE r.rn = 1
)
UPDATE plan_fare_watches w
   SET trip_id = x.trip_id,
       destinations = x.dest
  FROM winners x
 WHERE w.plan_id = x.plan_id;

-- Down Migration
-- Removes exactly what the Up added, in an order that works with data present. NOT LOSSLESS: take the \copy backups in
-- the header first, and revert the application code before running this.
--
-- 1. The fare-watch mapping goes FIRST. Deleting an item cascades through plan_fare_watches.trip_id to the watch, its checks
--    and deals; dropping the column before the deletes keeps every old watch. The merged destinations list is not split.
-- 2. Items that cannot exist in the old shape are deleted: those this migration created (and, through the existing cascades,
--    their lines, charges and dismissals), every undated item, and every item with a year before 2000 in its period. No
--    ledger transaction is touched. Plans linked to a deleted item are unlinked by the existing ON DELETE SET NULL.
-- 3. The new tables and columns are dropped, the NOT NULL and the 2000-2100 shape CHECKs are restored (every remaining row
--    satisfies them: the rows that could not were just deleted), and the id sequence is set back to the remaining maximum
--    (or to its start when the table is empty) so a later Up assigns the same ids again.

DROP INDEX plan_fare_watches_trip_key;

ALTER TABLE plan_fare_watches DROP CONSTRAINT plan_fare_watches_trip_id_fkey;

ALTER TABLE plan_fare_watches DROP COLUMN trip_id;

DELETE FROM trips
 WHERE id IN (SELECT trip_id FROM trip_conversion_origins)
    OR precision IS NULL
    OR left(start_text, 4) < '2000'
    OR left(end_text, 4) < '2000';

DROP TABLE trip_conversion_origins;

DROP TABLE trip_members;

DROP TABLE trip_places;

ALTER TABLE trips
  DROP CONSTRAINT trips_confirm_needs_date,
  DROP CONSTRAINT trips_went_confirm_exclusive,
  DROP CONSTRAINT trips_end_text_shape,
  DROP CONSTRAINT trips_start_text_shape,
  DROP CONSTRAINT trips_period_all_or_none;

ALTER TABLE trips
  DROP COLUMN needs_confirm,
  DROP COLUMN went;

ALTER TABLE trips
  ALTER COLUMN precision SET NOT NULL,
  ALTER COLUMN start_text SET NOT NULL,
  ALTER COLUMN end_text SET NOT NULL;

ALTER TABLE trips
  ADD CONSTRAINT trips_start_text_shape CHECK (
    CASE precision
      WHEN 'day'   THEN start_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      WHEN 'month' THEN start_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'
      WHEN 'year'  THEN start_text ~ '^(20[0-9]{2}|2100)$'
      ELSE false
    END),
  ADD CONSTRAINT trips_end_text_shape CHECK (
    CASE precision
      WHEN 'day'   THEN end_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      WHEN 'month' THEN end_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'
      WHEN 'year'  THEN end_text ~ '^(20[0-9]{2}|2100)$'
      ELSE false
    END);

DO $$
DECLARE
  seq  TEXT := pg_get_serial_sequence('trips', 'id');
  top  INTEGER;
BEGIN
  SELECT max(id) INTO top FROM trips;
  IF top IS NULL THEN
    PERFORM setval(seq::regclass, 1, false);
  ELSE
    PERFORM setval(seq::regclass, top);
  END IF;
END
$$;
