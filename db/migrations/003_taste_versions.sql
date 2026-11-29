-- Step 8: taste profile versions. The latest row is the current profile.

CREATE TABLE taste_versions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  source      text NOT NULL CHECK (source IN ('ai', 'user', 'restore')),
  core        text NOT NULL,
  mood        text NOT NULL,
  avoid       text NOT NULL,
  summary     text NOT NULL DEFAULT ''
);
CREATE INDEX taste_versions_created_at ON taste_versions (created_at DESC);

-- countSignalsSince filters on these.
CREATE INDEX suggested_outfits_rated_at ON suggested_outfits (rated_at) WHERE rated_at IS NOT NULL;
CREATE INDEX wears_created_at ON wears (created_at);
CREATE INDEX style_references_created_at ON style_references (created_at);
