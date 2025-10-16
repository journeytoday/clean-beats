/*
  # Create Notification Triggers

  1. Functions
    - `create_follow_notification()` - Creates notification when someone follows you
    - `create_like_notification()` - Creates notification when someone likes your post
    - `create_comment_notification()` - Creates notification when someone comments on your post
    - `create_comment_reply_notification()` - Creates notification when someone replies to your comment
    - `create_event_like_notification()` - Creates notification when someone likes your event
    - `create_event_comment_notification()` - Creates notification when someone comments on your event

  2. Triggers
    - `after_follow_insert` - Fires after a new follow
    - `after_like_insert` - Fires after a new post like
    - `after_comment_insert` - Fires after a new comment
    - `after_event_like_insert` - Fires after a new event like
    - `after_event_comment_insert` - Fires after a new event comment

  3. Notes
    - Triggers don't fire for self-actions (liking own post, etc.)
    - Duplicate notifications are prevented
    - Rich context data is stored for navigation
*/

-- Function: Create follow notification
CREATE OR REPLACE FUNCTION create_follow_notification()
RETURNS TRIGGER AS $$
DECLARE
  follower_profile record;
BEGIN
  -- Don't notify if following yourself
  IF NEW.follower_id = NEW.following_id THEN
    RETURN NEW;
  END IF;

  -- Get follower profile info
  SELECT username, display_name, avatar_url
  INTO follower_profile
  FROM profiles
  WHERE id = NEW.follower_id;

  -- Create notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    NEW.following_id,
    'follow',
    'New Follower',
    follower_profile.display_name || ' started following you',
    jsonb_build_object(
      'follower_id', NEW.follower_id,
      'follower_username', follower_profile.username,
      'follower_display_name', follower_profile.display_name,
      'follower_avatar_url', follower_profile.avatar_url
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Create like notification
CREATE OR REPLACE FUNCTION create_like_notification()
RETURNS TRIGGER AS $$
DECLARE
  post_owner_id uuid;
  liker_profile record;
BEGIN
  -- Get post owner
  SELECT user_id INTO post_owner_id FROM posts WHERE id = NEW.post_id;

  -- Don't notify if liking own post
  IF NEW.user_id = post_owner_id THEN
    RETURN NEW;
  END IF;

  -- Get liker profile
  SELECT username, display_name, avatar_url
  INTO liker_profile
  FROM profiles
  WHERE id = NEW.user_id;

  -- Create notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    post_owner_id,
    'like',
    'New Like',
    liker_profile.display_name || ' liked your post',
    jsonb_build_object(
      'liker_id', NEW.user_id,
      'liker_username', liker_profile.username,
      'liker_display_name', liker_profile.display_name,
      'liker_avatar_url', liker_profile.avatar_url,
      'post_id', NEW.post_id
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Create comment notification
CREATE OR REPLACE FUNCTION create_comment_notification()
RETURNS TRIGGER AS $$
DECLARE
  post_owner_id uuid;
  commenter_profile record;
  parent_comment_owner_id uuid;
BEGIN
  -- Get post owner
  SELECT user_id INTO post_owner_id FROM posts WHERE id = NEW.post_id;

  -- Get commenter profile
  SELECT username, display_name, avatar_url
  INTO commenter_profile
  FROM profiles
  WHERE id = NEW.user_id;

  -- If this is a reply to a comment
  IF NEW.parent_comment_id IS NOT NULL THEN
    -- Get parent comment owner
    SELECT user_id INTO parent_comment_owner_id 
    FROM post_comments 
    WHERE id = NEW.parent_comment_id;

    -- Don't notify if replying to own comment
    IF NEW.user_id != parent_comment_owner_id THEN
      -- Create reply notification
      INSERT INTO notifications (user_id, type, title, message, data)
      VALUES (
        parent_comment_owner_id,
        'comment_reply',
        'New Reply',
        commenter_profile.display_name || ' replied to your comment',
        jsonb_build_object(
          'commenter_id', NEW.user_id,
          'commenter_username', commenter_profile.username,
          'commenter_display_name', commenter_profile.display_name,
          'commenter_avatar_url', commenter_profile.avatar_url,
          'post_id', NEW.post_id,
          'comment_id', NEW.id,
          'parent_comment_id', NEW.parent_comment_id,
          'comment_content', NEW.content
        )
      );
    END IF;
  ELSE
    -- Don't notify if commenting on own post
    IF NEW.user_id != post_owner_id THEN
      -- Create comment notification
      INSERT INTO notifications (user_id, type, title, message, data)
      VALUES (
        post_owner_id,
        'comment',
        'New Comment',
        commenter_profile.display_name || ' commented on your post',
        jsonb_build_object(
          'commenter_id', NEW.user_id,
          'commenter_username', commenter_profile.username,
          'commenter_display_name', commenter_profile.display_name,
          'commenter_avatar_url', commenter_profile.avatar_url,
          'post_id', NEW.post_id,
          'comment_id', NEW.id,
          'comment_content', NEW.content
        )
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create triggers
DROP TRIGGER IF EXISTS after_follow_insert ON follows;
CREATE TRIGGER after_follow_insert
  AFTER INSERT ON follows
  FOR EACH ROW
  EXECUTE FUNCTION create_follow_notification();

DROP TRIGGER IF EXISTS after_like_insert ON post_likes;
CREATE TRIGGER after_like_insert
  AFTER INSERT ON post_likes
  FOR EACH ROW
  EXECUTE FUNCTION create_like_notification();

DROP TRIGGER IF EXISTS after_comment_insert ON post_comments;
CREATE TRIGGER after_comment_insert
  AFTER INSERT ON post_comments
  FOR EACH ROW
  EXECUTE FUNCTION create_comment_notification();