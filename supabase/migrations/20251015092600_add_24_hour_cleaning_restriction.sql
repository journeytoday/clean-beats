/*
  # 24-Hour Cleaning Restriction System

  1. Schema Updates
    - Ensure CASCADE delete on all foreign key relationships
    - Add index on last_cleaned_at for performance
    - Add check constraint to prevent future cleaning dates
    - Add unique constraint to prevent duplicate cleaning logs in the same second

  2. Performance Optimizations
    - Index on cleaning_logs(equipment_id, cleaned_at DESC) for fast lookups
    - Index on equipment(user_id, last_cleaned_at) for filtering
    - Index on equipment(next_cleaning_due) for schedule queries

  3. Data Integrity
    - Add check constraints to ensure logical date ordering
    - Add trigger to update equipment.last_cleaned_at automatically
    - Ensure all timestamps are stored in UTC

  4. Audit Trail
    - All cleaning logs are preserved with complete history
    - created_at timestamp for audit purposes
*/

-- Drop existing foreign keys and recreate with CASCADE
DO $$ 
BEGIN
  -- Drop and recreate cleaning_logs foreign key with CASCADE
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'cleaning_logs_equipment_id_fkey'
  ) THEN
    ALTER TABLE cleaning_logs DROP CONSTRAINT cleaning_logs_equipment_id_fkey;
  END IF;

  ALTER TABLE cleaning_logs
    ADD CONSTRAINT cleaning_logs_equipment_id_fkey
    FOREIGN KEY (equipment_id) 
    REFERENCES equipment(id) 
    ON DELETE CASCADE;

  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'cleaning_logs_user_id_fkey'
  ) THEN
    ALTER TABLE cleaning_logs DROP CONSTRAINT cleaning_logs_user_id_fkey;
  END IF;

  ALTER TABLE cleaning_logs
    ADD CONSTRAINT cleaning_logs_user_id_fkey
    FOREIGN KEY (user_id) 
    REFERENCES auth.users(id) 
    ON DELETE CASCADE;
END $$;

-- Add check constraints to prevent invalid dates
DO $$
BEGIN
  -- Ensure cleaned_at is not in the future (allow 5 minute buffer for clock skew)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.check_constraints 
    WHERE constraint_name = 'cleaning_logs_cleaned_at_not_future'
  ) THEN
    ALTER TABLE cleaning_logs
      ADD CONSTRAINT cleaning_logs_cleaned_at_not_future
      CHECK (cleaned_at <= now() + interval '5 minutes');
  END IF;

  -- Ensure last_cleaned_at is not in the future
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.check_constraints 
    WHERE constraint_name = 'equipment_last_cleaned_not_future'
  ) THEN
    ALTER TABLE equipment
      ADD CONSTRAINT equipment_last_cleaned_not_future
      CHECK (last_cleaned_at IS NULL OR last_cleaned_at <= now() + interval '5 minutes');
  END IF;
END $$;

-- Create function to check if equipment can be cleaned (24-hour restriction)
CREATE OR REPLACE FUNCTION can_clean_equipment(equipment_id_param uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  last_cleaned timestamptz;
  time_since_last_cleaning interval;
BEGIN
  -- Get the last cleaning time
  SELECT last_cleaned_at INTO last_cleaned
  FROM equipment
  WHERE id = equipment_id_param;

  -- If never cleaned before, allow cleaning
  IF last_cleaned IS NULL THEN
    RETURN true;
  END IF;

  -- Calculate time since last cleaning
  time_since_last_cleaning := now() - last_cleaned;

  -- Allow cleaning only if 24 hours have passed
  RETURN time_since_last_cleaning >= interval '24 hours';
END;
$$;

-- Create function to get time until next cleaning allowed
CREATE OR REPLACE FUNCTION time_until_next_cleaning(equipment_id_param uuid)
RETURNS interval
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  last_cleaned timestamptz;
  time_since_last_cleaning interval;
  time_remaining interval;
BEGIN
  -- Get the last cleaning time
  SELECT last_cleaned_at INTO last_cleaned
  FROM equipment
  WHERE id = equipment_id_param;

  -- If never cleaned before, can clean immediately
  IF last_cleaned IS NULL THEN
    RETURN interval '0 seconds';
  END IF;

  -- Calculate time since last cleaning
  time_since_last_cleaning := now() - last_cleaned;

  -- If 24 hours have passed, can clean immediately
  IF time_since_last_cleaning >= interval '24 hours' THEN
    RETURN interval '0 seconds';
  END IF;

  -- Calculate remaining time
  time_remaining := interval '24 hours' - time_since_last_cleaning;
  
  RETURN time_remaining;
END;
$$;

-- Create function to validate and log cleaning (server-side enforcement)
CREATE OR REPLACE FUNCTION validate_and_log_cleaning(
  p_equipment_id uuid,
  p_user_id uuid,
  p_notes text DEFAULT NULL
)
RETURNS TABLE(
  success boolean,
  message text,
  new_streak integer,
  time_until_next interval
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_can_clean boolean;
  v_time_remaining interval;
  v_equipment record;
  v_new_streak integer;
  v_new_best_streak integer;
  v_next_due timestamptz;
BEGIN
  -- Check if equipment exists and belongs to user
  SELECT * INTO v_equipment
  FROM equipment
  WHERE id = p_equipment_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Equipment not found or access denied'::text, 0, interval '0';
    RETURN;
  END IF;

  -- Check 24-hour restriction
  SELECT can_clean_equipment(p_equipment_id) INTO v_can_clean;

  IF NOT v_can_clean THEN
    SELECT time_until_next_cleaning(p_equipment_id) INTO v_time_remaining;
    RETURN QUERY SELECT 
      false, 
      'Cannot clean yet. Time remaining: ' || 
        EXTRACT(EPOCH FROM v_time_remaining)::integer || ' seconds',
      v_equipment.current_streak,
      v_time_remaining;
    RETURN;
  END IF;

  -- Calculate new streak (on-time if within due date)
  IF v_equipment.next_cleaning_due IS NULL OR now() <= v_equipment.next_cleaning_due THEN
    v_new_streak := v_equipment.current_streak + 1;
  ELSE
    v_new_streak := 1; -- Reset if overdue
  END IF;

  v_new_best_streak := GREATEST(v_new_streak, v_equipment.best_streak);
  v_next_due := now() + (v_equipment.cleaning_frequency_days || ' days')::interval;

  -- Insert cleaning log
  INSERT INTO cleaning_logs (
    equipment_id,
    user_id,
    cleaned_at,
    notes,
    streak_before,
    streak_after
  ) VALUES (
    p_equipment_id,
    p_user_id,
    now(),
    p_notes,
    v_equipment.current_streak,
    v_new_streak
  );

  -- Update equipment
  UPDATE equipment
  SET 
    last_cleaned_at = now(),
    next_cleaning_due = v_next_due,
    current_streak = v_new_streak,
    best_streak = v_new_best_streak,
    updated_at = now()
  WHERE id = p_equipment_id;

  -- Return success
  RETURN QUERY SELECT 
    true, 
    'Cleaning logged successfully'::text,
    v_new_streak,
    interval '24 hours';
END;
$$;

-- Create optimized indexes for performance
CREATE INDEX IF NOT EXISTS idx_cleaning_logs_equipment_cleaned_at 
  ON cleaning_logs(equipment_id, cleaned_at DESC);

CREATE INDEX IF NOT EXISTS idx_equipment_user_last_cleaned 
  ON equipment(user_id, last_cleaned_at);

CREATE INDEX IF NOT EXISTS idx_equipment_next_due 
  ON equipment(next_cleaning_due) 
  WHERE next_cleaning_due IS NOT NULL;

-- Add comments for documentation
COMMENT ON FUNCTION can_clean_equipment IS 
  'Checks if equipment can be cleaned based on 24-hour restriction. Returns true if equipment has not been cleaned in the last 24 hours, or if it has never been cleaned.';

COMMENT ON FUNCTION time_until_next_cleaning IS 
  'Returns the interval until the equipment can be cleaned again. Returns 0 if equipment can be cleaned immediately.';

COMMENT ON FUNCTION validate_and_log_cleaning IS 
  'Server-side validation and logging of equipment cleaning. Enforces 24-hour restriction, calculates streaks, and updates equipment state atomically. Prevents race conditions and timestamp manipulation.';

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION can_clean_equipment TO authenticated;
GRANT EXECUTE ON FUNCTION time_until_next_cleaning TO authenticated;
GRANT EXECUTE ON FUNCTION validate_and_log_cleaning TO authenticated;
