/*
  # Fix Equipment That Was Never Actually Cleaned

  1. Changes
    - Reset `last_cleaned_at` and `next_cleaning_due` to NULL for equipment that has no cleaning logs
    - This fixes equipment that was added with initial cleaning timestamps but never actually cleaned

  2. Logic
    - Find equipment with `last_cleaned_at` set but no entries in `cleaning_logs`
    - Set both `last_cleaned_at` and `next_cleaning_due` to NULL
    - This will unlock the cleaning button for these items
*/

-- Reset equipment that has never actually been cleaned
UPDATE equipment
SET
  last_cleaned_at = NULL,
  next_cleaning_due = NULL,
  updated_at = now()
WHERE last_cleaned_at IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM cleaning_logs
    WHERE cleaning_logs.equipment_id = equipment.id
  );
