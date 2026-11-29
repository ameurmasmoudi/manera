-- Step 4: ratings on suggested outfits + "I wore this" log.

ALTER TABLE suggested_outfits
  ADD COLUMN rating       text CHECK (rating IN ('good', 'bad', 'nuance')),
  ADD COLUMN rating_chips text[] NOT NULL DEFAULT '{}',
  ADD COLUMN rating_note  text NOT NULL DEFAULT '',
  ADD COLUMN rated_at     timestamptz;

CREATE TABLE wears (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  worn_on     date NOT NULL,               -- the user's local date
  outfit_id   uuid REFERENCES suggested_outfits (id) ON DELETE SET NULL,
  item_ids    text[] NOT NULL              -- copied from the outfit: no FK, history survives deleting an item
);
CREATE INDEX wears_worn_on ON wears (worn_on DESC, created_at DESC);
