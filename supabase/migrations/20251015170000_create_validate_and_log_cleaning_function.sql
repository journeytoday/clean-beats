/*
  # Create Validate and Log Cleaning Function

  1. New Functions
    - `validate_and_log_cleaning()` - Validates 24-hour restriction and logs cleaning
    - Handles streak calculation
    - Creates cleaning log entry
    - Updates equipment last_cleaned_at and streaks

  2. Behavior
    - Checks if 24 hours have passed since last cleaning
    - Calculates streak (increments if within grace period, resets if overdue)
    - Updates equipment table with new streak and last_cleaned timestamp
    - Inserts record into cleaning_logs table
    - Returns success status and new streak value
*/

-- Function to validate and log cleaning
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
    RETURN QUERY SELECT FALSE, 'Equipment not found', 0, 0;
    RETURN;
  END IF;

  -- Check if equipment was cleaned in the last 24 hours
  IF v_equipment.last_cleaned_at IS NOT NULL THEN
    v_time_since_last_clean := NOW() - v_equipment.last_cleaned_at;

    IF v_time_since_last_clean < INTERVAL '24 hours' THEN
      RETURN QUERY SELECT
        FALSE,
        'Equipment was cleaned within the last 24 hours. Please wait before cleaning again.',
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
    'Cleaning logged successfully',
    v_new_streak,
    v_new_best_streak;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
