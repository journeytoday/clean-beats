/*
  # Create Test Notifications Function

  1. New Functions
    - `create_test_notifications()` - Creates sample notifications for testing
    
  2. Purpose
    - Allows users to generate test notifications to see how they appear
    - Creates various notification types with realistic data
    - Useful for testing the notifications UI
*/

CREATE OR REPLACE FUNCTION create_test_notifications(target_user_id uuid)
RETURNS void AS $$
DECLARE
  test_profile record;
BEGIN
  -- Get user's profile info
  SELECT username, display_name, avatar_url
  INTO test_profile
  FROM profiles
  WHERE id = target_user_id;

  -- Create a follow notification
  INSERT INTO notifications (user_id, type, title, message, data, created_at)
  VALUES (
    target_user_id,
    'follow',
    'New Follower',
    'test_user started following you',
    jsonb_build_object(
      'follower_id', target_user_id,
      'follower_username', 'test_user',
      'follower_display_name', 'Test User',
      'follower_avatar_url', test_profile.avatar_url
    ),
    now() - interval '5 minutes'
  );

  -- Create a like notification
  INSERT INTO notifications (user_id, type, title, message, data, created_at)
  VALUES (
    target_user_id,
    'like',
    'New Like',
    'jane_doe liked your post',
    jsonb_build_object(
      'liker_id', target_user_id,
      'liker_username', 'jane_doe',
      'liker_display_name', 'Jane Doe',
      'liker_avatar_url', test_profile.avatar_url,
      'post_id', gen_random_uuid()
    ),
    now() - interval '1 hour'
  );

  -- Create a comment notification
  INSERT INTO notifications (user_id, type, title, message, data, created_at)
  VALUES (
    target_user_id,
    'comment',
    'New Comment',
    'john_smith commented on your post',
    jsonb_build_object(
      'commenter_id', target_user_id,
      'commenter_username', 'john_smith',
      'commenter_display_name', 'John Smith',
      'commenter_avatar_url', test_profile.avatar_url,
      'post_id', gen_random_uuid(),
      'comment_id', gen_random_uuid(),
      'comment_content', 'This is an amazing post! I love the content you shared here.'
    ),
    now() - interval '3 hours'
  );

  -- Create a comment reply notification
  INSERT INTO notifications (user_id, type, title, message, data, created_at)
  VALUES (
    target_user_id,
    'comment_reply',
    'New Reply',
    'sarah_wilson replied to your comment',
    jsonb_build_object(
      'commenter_id', target_user_id,
      'commenter_username', 'sarah_wilson',
      'commenter_display_name', 'Sarah Wilson',
      'commenter_avatar_url', test_profile.avatar_url,
      'post_id', gen_random_uuid(),
      'comment_id', gen_random_uuid(),
      'parent_comment_id', gen_random_uuid(),
      'comment_content', 'I totally agree with your point! Thanks for sharing your thoughts.'
    ),
    now() - interval '1 day'
  );

  -- Create a cleaning reminder notification
  INSERT INTO notifications (user_id, type, title, message, data, created_at)
  VALUES (
    target_user_id,
    'cleaning_reminder',
    'Cleaning Reminder',
    'Time to clean your Audio-Technica ATH-M50x',
    jsonb_build_object(
      'equipment_id', gen_random_uuid(),
      'equipment_name', 'Audio-Technica ATH-M50x',
      'equipment_type', 'headphones'
    ),
    now() - interval '2 days'
  );

  -- Create another follow notification (older)
  INSERT INTO notifications (user_id, type, title, message, data, created_at)
  VALUES (
    target_user_id,
    'follow',
    'New Follower',
    'mike_jones started following you',
    jsonb_build_object(
      'follower_id', target_user_id,
      'follower_username', 'mike_jones',
      'follower_display_name', 'Mike Jones',
      'follower_avatar_url', test_profile.avatar_url
    ),
    now() - interval '1 week'
  );

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;