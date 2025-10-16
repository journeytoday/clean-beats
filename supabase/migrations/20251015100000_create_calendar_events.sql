/*
  # Calendar Events System

  1. New Tables
    - `calendar_events`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key to auth.users)
      - `title` (text) - Event name/title
      - `event_type` (text) - gig, show, jam, rehearsal, recording, other
      - `event_date` (date) - Date of the event
      - `event_time` (time) - Optional time of the event
      - `location` (text) - Optional event location
      - `notes` (text) - Optional additional notes
      - `duration_minutes` (integer) - Optional event duration
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS on `calendar_events` table
    - Add policies for authenticated users to manage their own events

  3. Important Notes
    - Cleaning events are NOT stored in this table - they are generated dynamically from equipment data
    - Event types are validated at application level
    - Indexes added for performance on user_id and event_date queries
*/

-- Calendar events table
CREATE TABLE IF NOT EXISTS calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('gig', 'show', 'jam', 'rehearsal', 'recording', 'other')),
  event_date date NOT NULL,
  event_time time,
  location text,
  notes text,
  duration_minutes integer,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own events"
  ON calendar_events FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own events"
  ON calendar_events FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own events"
  ON calendar_events FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own events"
  ON calendar_events FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS calendar_events_user_id_idx ON calendar_events(user_id);
CREATE INDEX IF NOT EXISTS calendar_events_date_idx ON calendar_events(event_date);
CREATE INDEX IF NOT EXISTS calendar_events_user_date_idx ON calendar_events(user_id, event_date);
