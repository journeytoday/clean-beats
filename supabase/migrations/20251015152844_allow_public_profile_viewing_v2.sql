/*
  # Allow Public Profile Viewing

  1. Changes
    - Add policy for authenticated users to view all profiles
    - Add policy for authenticated users to view all equipment
    
  2. Security
    - Users can view any profile (for social features)
    - Users can view any equipment (for profile viewing)
    - Users can only edit their own data (existing policies maintained)
*/

-- Drop and recreate profile SELECT policy to allow viewing all profiles
DROP POLICY IF EXISTS "Users can read own profile" ON profiles;
DROP POLICY IF EXISTS "Authenticated users can view all profiles" ON profiles;

CREATE POLICY "Authenticated users can view all profiles"
  ON profiles
  FOR SELECT
  TO authenticated
  USING (true);

-- Drop and recreate equipment SELECT policy to allow viewing all equipment
DROP POLICY IF EXISTS "Users can view own equipment" ON equipment;
DROP POLICY IF EXISTS "Authenticated users can view all equipment" ON equipment;

CREATE POLICY "Authenticated users can view all equipment"
  ON equipment
  FOR SELECT
  TO authenticated
  USING (true);

-- Ensure equipment modification policies exist and are restrictive
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'equipment' 
    AND policyname = 'Users can insert own equipment'
  ) THEN
    CREATE POLICY "Users can insert own equipment"
      ON equipment
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'equipment' 
    AND policyname = 'Users can update own equipment'
  ) THEN
    CREATE POLICY "Users can update own equipment"
      ON equipment
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'equipment' 
    AND policyname = 'Users can delete own equipment'
  ) THEN
    CREATE POLICY "Users can delete own equipment"
      ON equipment
      FOR DELETE
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;