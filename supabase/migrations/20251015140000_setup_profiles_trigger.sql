/*
  # Setup Profiles Table with Auto-Creation Trigger

  1. Changes
    - Add database trigger to automatically create profile on user signup
    - Trigger inserts into 'profiles' table (not 'user_profiles')
    - Copy existing data from user_profiles to profiles
    - Add RLS policies for profiles table

  2. Security
    - Trigger runs with security definer privileges to bypass RLS
    - RLS policies allow authenticated users to view all profiles
    - Users can only update their own profiles

  3. Notes
    - Username and display_name are pulled from user metadata during signup
    - If not provided, falls back to email prefix
*/

-- Copy existing data from user_profiles to profiles if not already there
INSERT INTO public.profiles (id, username, display_name, bio, avatar_url, created_at, updated_at)
SELECT
  id,
  username,
  display_name,
  bio,
  NULL as avatar_url,
  created_at,
  updated_at
FROM public.user_profiles
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles WHERE profiles.id = user_profiles.id
)
ON CONFLICT (id) DO NOTHING;

-- Create function to auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  username_value text;
  display_name_value text;
BEGIN
  -- Get username and display_name from metadata
  username_value := COALESCE(
    NEW.raw_user_meta_data->>'username',
    split_part(NEW.email, '@', 1)
  );
  display_name_value := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    split_part(NEW.email, '@', 1)
  );

  -- Insert profile into profiles table
  INSERT INTO public.profiles (
    id,
    username,
    display_name
  )
  VALUES (
    NEW.id,
    username_value,
    display_name_value
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN unique_violation THEN
    -- If username is taken, append a random suffix
    username_value := username_value || floor(random() * 10000)::text;
    INSERT INTO public.profiles (
      id,
      username,
      display_name
    )
    VALUES (
      NEW.id,
      username_value,
      display_name_value
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
  WHEN OTHERS THEN
    -- Log error but don't prevent user creation
    RAISE WARNING 'Failed to create profile for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- Drop existing trigger if exists
DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;

-- Create trigger to call the function on user signup
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_profile();

-- Ensure RLS is enabled on profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can view profiles" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;

-- Create RLS policies for profiles table
CREATE POLICY "Anyone can view profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);
