/*
  # Auto-update Post Comments Count

  1. New Functions
    - `increment_post_comments_count()` - Increments comments_count when a comment is added
    - `decrement_post_comments_count()` - Decrements comments_count when a comment is deleted

  2. Triggers
    - `after_comment_insert_update_count` - Fires after INSERT on post_comments
    - `after_comment_delete_update_count` - Fires after DELETE on post_comments

  3. Behavior
    - Any comment (top-level or reply) increments the post's comments_count by 1
    - Any comment deletion decrements the post's comments_count by 1
    - Ensures accurate comment counts on all posts
*/

-- Function to increment comments count
CREATE OR REPLACE FUNCTION increment_post_comments_count()
RETURNS TRIGGER AS $$
BEGIN
  -- Increment the comments_count for the post
  UPDATE posts
  SET comments_count = comments_count + 1
  WHERE id = NEW.post_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to decrement comments count
CREATE OR REPLACE FUNCTION decrement_post_comments_count()
RETURNS TRIGGER AS $$
BEGIN
  -- Decrement the comments_count for the post (minimum 0)
  UPDATE posts
  SET comments_count = GREATEST(comments_count - 1, 0)
  WHERE id = OLD.post_id;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for incrementing count on comment insert
DROP TRIGGER IF EXISTS after_comment_insert_update_count ON post_comments;
CREATE TRIGGER after_comment_insert_update_count
  AFTER INSERT ON post_comments
  FOR EACH ROW
  EXECUTE FUNCTION increment_post_comments_count();

-- Trigger for decrementing count on comment delete
DROP TRIGGER IF EXISTS after_comment_delete_update_count ON post_comments;
CREATE TRIGGER after_comment_delete_update_count
  AFTER DELETE ON post_comments
  FOR EACH ROW
  EXECUTE FUNCTION decrement_post_comments_count();
