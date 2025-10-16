/*
  # Fix Validate and Log Cleaning Function

  1. Changes
    - Drop existing function with incorrect signature
    - Recreate with correct return type and column names matching cleaning_logs table

  2. Updates
    - Uses streak_before and streak_after columns (not streak_at_time)
    - Returns proper structure with success, message, new_streak, best_streak
*/

-- Drop the existing function if it exists
DROP FUNCTION IF EXISTS validate_and_log_cleaning(uuid, uuid, text);

-- Recreate function to validate and log cleaning
CREATE OR REPLACE FUNCTION validate_and_log_cleaning(
  p_equipment_id UUID,
  p_user_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE(
  success BOOLEAN,
  message TEXT,
  new_streak INTEGER,
  best_streak INTEGER
) AS $$
DECLARE
  v_equipment RECORD;
  v_can_clean BOOLEAN;
  v_time_since_last_clean INTERVAL;
  v_new_streak INTEGER;
  v_new_best_streak INTEGER;
  v_old_streak INTEGER;
  v_grace_period_hours INTEGER := 48;
BEGIN
  -- Get equipment details
  SELECT * INTO v_equipment
  FROM equipment
  WHERE id = p_equipment_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, 'Equipment not found'::TEXT, 0, 0;
    RETURN;
  END IF;

  -- Check if equipment was cleaned in the last 24 hours
  IF v_equipment.last_cleaned_at IS NOT NULL THEN
    v_time_since_last_clean := NOW() - v_equipment.last_cleaned_at;

    IF v_time_since_last_clean < INTERVAL '24 hours' THEN
      RETURN QUERY SELECT
        FALSE,
        'Equipment was cleaned within the last 24 hours. Please wait before cleaning again.'::TEXT,
        v_equipment.current_streak,
        v_equipment.best_streak;
      RETURN;
    END IF;
  END IF;

  -- Store old streak for logging
  v_old_streak := v_equipment.current_streak;

  -- Calculate new streak
  IF v_equipment.last_cleaned_at IS NULL THEN
    -- First time cleaning
    v_new_streak := 1;
  ELSIF v_time_since_last_clean <= (v_equipment.cleaning_frequency_days || ' days')::INTERVAL + (v_grace_period_hours || ' hours')::INTERVAL THEN
    -- Within cleaning frequency + grace period, increment streak
    v_new_streak := v_equipment.current_streak + 1;
  ELSE
    -- Missed the window, reset streak
    v_new_streak := 1;
  END IF;

  -- Update best streak if current exceeds it
  v_new_best_streak := GREATEST(v_equipment.best_streak, v_new_streak);

  -- Update equipment
  UPDATE equipment
  SET
    last_cleaned_at = NOW(),
    current_streak = v_new_streak,
    best_streak = v_new_best_streak,
    next_cleaning_due = NOW() + (cleaning_frequency_days || ' days')::INTERVAL
  WHERE id = p_equipment_id;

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
    NOW(),
    p_notes,
    v_old_streak,
    v_new_streak
  );

  -- Return success
  RETURN QUERY SELECT
    TRUE,
    'Cleaning logged successfully'::TEXT,
    v_new_streak,
    v_new_best_streak;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
