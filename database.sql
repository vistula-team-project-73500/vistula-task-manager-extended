-- Vistula Task Manager Extended - demonstration database schema
-- Run this in Supabase SQL Editor on a separate demonstration database/project
-- or with separate demonstration tables.

-- Categories table
CREATE TABLE IF NOT EXISTS categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL
);

-- Tasks table
CREATE TABLE IF NOT EXISTS tasks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  category_id BIGINT REFERENCES categories(id) ON DELETE SET NULL,
  nickname TEXT,
  due_at TIMESTAMPTZ
);

-- Optional sample categories
INSERT INTO categories (name) VALUES
  ('University'),
  ('Work'),
  ('Personal');

-- Grants for anon role (required by Supabase REST API)
GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT, INSERT ON TABLE categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tasks TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;

-- Row Level Security (RLS) for demonstration
-- Enable RLS and allow anon/public access for the demo application.
-- Adjust policies for production use.

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read categories"
  ON categories FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public insert categories"
  ON categories FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public read tasks"
  ON tasks FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow public insert tasks"
  ON tasks FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow public update tasks"
  ON tasks FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow public delete tasks"
  ON tasks FOR DELETE
  TO anon
  USING (true);
