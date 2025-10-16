/*
  # Allow Public Equipment Viewing

  1. Changes
    - Add policy to allow viewing equipment marked as show_on_profile for all authenticated users
    - This enables users to see other users' public equipment on their profiles

  2. Security
    - Only equipment with show_on_profile = true is visible to other users
    - Users can still only edit their own equipment
*/

-- Allow all authenticated users to view equipment marked as show_on_profile
CREATE POLICY "Users can view public equipment"
  ON equipment FOR SELECT
  TO authenticated
  USING (show_on_profile = true);
