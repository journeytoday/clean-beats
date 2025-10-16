/*
  # Equipment Management System

  1. New Tables
    - `equipment`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to auth.users)
      - `name` (text)
      - `type` (text) - guitar, drums, microphone, etc.
      - `icon` (text) - emoji or icon identifier
      - `description` (text) - cleaning requirements
      - `photo_url` (text) - image URL
      - `cleaning_frequency_days` (integer)
      - `notifications_enabled` (boolean)
      - `show_on_profile` (boolean)
      - `current_streak` (integer, default 0)
      - `best_streak` (integer, default 0)
      - `last_cleaned_at` (timestamptz)
      - `next_cleaning_due` (timestamptz)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
    
    - `cleaning_supplies`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to auth.users)
      - `name` (text)
      - `type` (text) - cloth, brush, spray, polish, oil, etc.
      - `quantity` (integer)
      - `description` (text)
      - `photo_url` (text)
      - `cost_per_unit` (decimal)
      - `supplier` (text)
      - `replacement_frequency_days` (integer)
      - `purchase_date` (timestamptz)
      - `next_replacement_due` (timestamptz)
      - `notes` (text)
      - `show_on_profile` (boolean)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
    
    - `cleaning_logs`
      - `id` (uuid, primary key)
      - `equipment_id` (uuid, foreign key to equipment)
      - `user_id` (uuid, foreign key to auth.users)
      - `cleaned_at` (timestamptz)
      - `notes` (text)
      - `streak_before` (integer)
      - `streak_after` (integer)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on all tables
    - Add policies for authenticated users to manage their own data
*/

-- Equipment table
CREATE TABLE IF NOT EXISTS equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  type text NOT NULL,
  icon text DEFAULT '🎵',
  description text,
  photo_url text,
  cleaning_frequency_days integer NOT NULL DEFAULT 30,
  notifications_enabled boolean DEFAULT false,
  show_on_profile boolean DEFAULT false,
  current_streak integer DEFAULT 0,
  best_streak integer DEFAULT 0,
  last_cleaned_at timestamptz,
  next_cleaning_due timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own equipment"
  ON equipment FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own equipment"
  ON equipment FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own equipment"
  ON equipment FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own equipment"
  ON equipment FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Cleaning supplies table
CREATE TABLE IF NOT EXISTS cleaning_supplies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  type text NOT NULL,
  quantity integer DEFAULT 1,
  description text,
  photo_url text,
  cost_per_unit decimal(10, 2),
  supplier text,
  replacement_frequency_days integer,
  purchase_date timestamptz,
  next_replacement_due timestamptz,
  notes text,
  show_on_profile boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE cleaning_supplies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own supplies"
  ON cleaning_supplies FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own supplies"
  ON cleaning_supplies FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own supplies"
  ON cleaning_supplies FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own supplies"
  ON cleaning_supplies FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Cleaning logs table
CREATE TABLE IF NOT EXISTS cleaning_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id uuid REFERENCES equipment(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  cleaned_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  streak_before integer DEFAULT 0,
  streak_after integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE cleaning_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own cleaning logs"
  ON cleaning_logs FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cleaning logs"
  ON cleaning_logs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own cleaning logs"
  ON cleaning_logs FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own cleaning logs"
  ON cleaning_logs FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS equipment_user_id_idx ON equipment(user_id);
CREATE INDEX IF NOT EXISTS equipment_next_cleaning_due_idx ON equipment(next_cleaning_due);
CREATE INDEX IF NOT EXISTS cleaning_supplies_user_id_idx ON cleaning_supplies(user_id);
CREATE INDEX IF NOT EXISTS cleaning_logs_equipment_id_idx ON cleaning_logs(equipment_id);
CREATE INDEX IF NOT EXISTS cleaning_logs_user_id_idx ON cleaning_logs(user_id);
CREATE INDEX IF NOT EXISTS cleaning_logs_cleaned_at_idx ON cleaning_logs(cleaned_at DESC);
