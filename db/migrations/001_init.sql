-- Manera schema v1. Mirrors src/lib/store/types.ts.
-- Tags stay in jsonb: the tag schema evolves during development (decision log),
-- and zod validates them in the app. Columns the code filters on are real columns.

CREATE TABLE items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  image_id    text NOT NULL,                -- object key in the "uploads" bucket
  status      text NOT NULL DEFAULT 'available'
              CHECK (status IN ('available', 'laundry', 'lent', 'repair', 'stored', 'retired')),
  fit_on_me   text NOT NULL CHECK (fit_on_me IN ('tight', 'regular', 'relaxed', 'oversized')),
  tags        jsonb NOT NULL,
  embedding   real[]                        -- 768 dims; compared in JS for now, pgvector when it pays off
);

-- "references" is a reserved word in SQL.
CREATE TABLE style_references (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  image_id      text NOT NULL,
  screenshot_id text NOT NULL,              -- outfits from the same screenshot share it
  who           text NOT NULL,
  annotation    text NOT NULL,
  pieces        jsonb NOT NULL,
  key_pieces    text[] NOT NULL,
  formality     smallint NOT NULL CHECK (formality BETWEEN 1 AND 5),
  seasons       text[] NOT NULL,
  vibe          text[] NOT NULL,
  colors        text[] NOT NULL,
  embedding     real[]
);

CREATE TABLE suggested_outfits (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  request     text NOT NULL,
  title       text NOT NULL,
  item_ids    text[] NOT NULL,              -- no FK: history survives deleting an item
  method      jsonb NOT NULL,
  reasoning   text NOT NULL,
  missing     text,
  workaround  text,
  stretch     boolean NOT NULL DEFAULT false,
  replaces    text
);
CREATE INDEX suggested_outfits_created_at ON suggested_outfits (created_at DESC);

-- Single user for now: one row.
CREATE TABLE profile (
  id    smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data  jsonb NOT NULL
);
