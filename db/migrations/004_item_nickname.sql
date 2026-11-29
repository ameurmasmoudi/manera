-- The user's own name for an item ("wedding blazer"), optional. Matched when they talk to the stylist.
ALTER TABLE items ADD COLUMN IF NOT EXISTS nickname text;
