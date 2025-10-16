/*
  # Simplify Streak Calculation

  1. Changes
    - Streak now always increments by 1 when equipment is cleaned
    - Removed grace period and frequency window logic
    - Simpler, more predictable behavior for users

  2. Behavior
    - First cleaning: streak = 1
    - Every subsequent cleaning: streak += 1
    - 24-hour restriction still enforced
    - Best streak still tracked
*/

DROP FUNCTION IF EXISTS validate_and_log_cleaning(uuid, uuid, text);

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
  v_time_since_last_clean INTERVAL;
  v_new_streak INTEGER;
  v_new_best_streak INTEGER;
  v_old_streak INTEGER;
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

  -- Calculate new streak (always increment by 1)
  IF v_equipment.last_cleaned_at IS NULL THEN
    -- First time cleaning
    v_new_streak := 1;
  ELSE
    -- Always increment streak
    v_new_streak := v_equipment.current_streak + 1;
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
