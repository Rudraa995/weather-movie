-- NeonDB migration for Movie Search app
-- Run this in the Neon SQL Editor.

CREATE TABLE IF NOT EXISTS favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  tmdb_id integer NOT NULL,
  title text NOT NULL,
  poster_path text,
  release_date text,
  vote_average numeric,
  genre_ids integer[],
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, tmdb_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id);

CREATE TABLE IF NOT EXISTS search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  query text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_search_history_user_created
  ON search_history(user_id, created_at DESC);
