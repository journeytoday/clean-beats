/*
  # Fix Cleaning Restriction Logic

  1. Problem
    - Frontend allows cleaning on calendar day basis (can clean after midnight on next day)
    - Backend requires exactly 24 hours to pass
    - This mismatch causes "can clean" button to show but cleaning fails

  2. Solution
    - Update backend logic to match frontend calendar-day logic
    - Equipment can be cleaned if current date >= next due date (at calendar day level)
    - This aligns with user expectations and UI behavior

  3. Example
    - Cleaned: Oct 15 11:56 AM (frequency = 1 day)
    - Next due: Oct 16 00:00
    - Can clean: Anytime on or after Oct 16 (not requiring 24 full hours)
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
  v_last_cleaned_day DATE;
  v_lock_until_day DATE;
  v_current_day DATE;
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

  -- Check if equipment was cleaned recently (calendar day logic)
  IF v_equipment.last_cleaned_at IS NOT NULL THEN
    -- Get the calendar day of last cleaning (set time to 00:00:00)
    v_last_cleaned_day := DATE(v_equipment.last_cleaned_at);

    -- Calculate the day before next due day (user can clean on this day at 00:00)
    -- Example: cleaned Oct 15, frequency=1, next_due=Oct 16, lock_until=Oct 15 23:59:59
    -- So user can clean anytime on Oct 16 or later
    v_lock_until_day := v_last_cleaned_day + v_equipment.cleaning_frequency_days - 1;

    -- Get current calendar day
    v_current_day := CURRENT_DATE;

    -- If current day is still the lock day, block cleaning
    IF v_current_day <= v_lock_until_day THEN
      RETURN QUERY SELECT
        FALSE,
        'Equipment was cleaned recently. Try again tomorrow.'::TEXT,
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
    next_cleaning_due = (CURRENT_DATE + cleaning_frequency_days)::TIMESTAMP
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
