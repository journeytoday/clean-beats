/*
  # Fix Profile Creation During Signup

  1. Changes
    - Add database trigger to automatically create profile on user signup
    - Trigger uses metadata passed during signup

  2. Security
    - Trigger runs with security definer privileges to bypass RLS
    - Only creates profile for new users automatically

  3. Notes
    - Username and display_name are pulled from user metadata
    - If not provided, falls back to email prefix
*/

-- Create function to auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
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

  -- Insert profile
  INSERT INTO public.user_profiles (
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
    INSERT INTO public.user_profiles (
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
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Create trigger to call the function on user signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
