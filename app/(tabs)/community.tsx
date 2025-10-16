import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Search, Users, MessageSquare, Calendar, Heart, MapPin, Clock, TrendingUp, X, Trash2, Send, CornerDownRight, Plus, Image as ImageIcon } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
};

type Equipment = {
  id: string;
  name: string;
  type: string;
  icon: string;
};

type Post = {
  id: string;
  user_id: string;
  content: string | null;
  photo_url: string | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
  is_liked?: boolean;
  profile?: Profile;
};

type Event = {
  id: string;
  user_id: string;
  title: string;
  event_type: string;
  event_date: string;
  event_time: string | null;
  location: string | null;
  notes: string | null;
  duration_minutes: number | null;
  created_at: string;
  profile?: Profile;
};

type Comment = {
  id: string;
  post_id: string;
  user_id: string;
  parent_comment_id: string | null;
  content: string;
  likes_count: number;
  created_at: string;
  profile?: Profile;
  replies?: Comment[];
};

type FeedItem = {
  type: 'post' | 'event';
  data: Post | Event;
  timestamp: string;
};

export default function CommunityScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'all' | 'posts' | 'events'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [userSearchResults, setUserSearchResults] = useState<Profile[]>([]);
  const [showUserResults, setShowUserResults] = useState(false);
  const [selectedUserProfile, setSelectedUserProfile] = useState<Profile | null>(null);
  const [showUserProfileModal, setShowUserProfileModal] = useState(false);
  const [userProfileFollowing, setUserProfileFollowing] = useState(false);
  const [followStatusMap, setFollowStatusMap] = useState<Record<string, boolean>>({});
  const [userProfileEquipment, setUserProfileEquipment] = useState<Equipment[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    show: boolean;
    type: 'post' | 'event' | 'comment';
    id: string;
  }>({ show: false, type: 'post', id: '' });
  const [showCreatePostModal, setShowCreatePostModal] = useState(false);
  const [newPost, setNewPost] = useState({ content: '', photo_url: '' });

  useEffect(() => {
    if (session) {
      loadFeed();
    }
  }, [session]);

  useEffect(() => {
    const searchUsers = async () => {
      if (searchQuery.trim().length > 0) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .or(`username.ilike.%${searchQuery}%,display_name.ilike.%${searchQuery}%`)
          .limit(5);

        if (data) {
          setUserSearchResults(data);
          setShowUserResults(true);

          const statusMap: Record<string, boolean> = {};
          for (const user of data) {
            const following = await checkIfFollowing(user.id);
            statusMap[user.id] = following;
          }
          setFollowStatusMap(statusMap);
        }
      } else {
        setUserSearchResults([]);
        setShowUserResults(false);
      }
    };

    const timeoutId = setTimeout(searchUsers, 300);
    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  const loadFeed = async () => {
    if (!session) return;

    try {
      const followingIds = await getFollowingIds();
      const allUserIds = [session.user.id, ...followingIds];

      const [postsData, eventsData] = await Promise.all([
        loadPosts(allUserIds),
        loadEvents(allUserIds),
      ]);

      const combined: FeedItem[] = [
        ...postsData.map((post) => ({
          type: 'post' as const,
          data: post,
          timestamp: post.created_at,
        })),
        ...eventsData.map((event) => ({
          type: 'event' as const,
          data: event,
          timestamp: event.created_at,
        })),
      ];

      combined.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setFeedItems(combined);
    } catch (error) {
      console.error('Error loading feed:', error);
    } finally {
      setLoading(false);
    }
  };

  const getFollowingIds = async (): Promise<string[]> => {
    const { data } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', session?.user.id);

    return data?.map((f) => f.following_id) || [];
  };

  const loadPosts = async (userIds: string[]): Promise<Post[]> => {
    const { data: posts } = await supabase
      .from('posts')
      .select('*')
      .in('user_id', userIds)
      .order('created_at', { ascending: false });

    if (!posts) return [];

    const postsWithProfiles = await Promise.all(
      posts.map(async (post) => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', post.user_id)
          .single();

        const { data: likeData } = await supabase
          .from('post_likes')
          .select('id')
          .eq('post_id', post.id)
          .eq('user_id', session?.user.id)
          .maybeSingle();

        return {
          ...post,
          profile,
          is_liked: !!likeData,
        };
      })
    );

    return postsWithProfiles;
  };

  const loadEvents = async (userIds: string[]): Promise<Event[]> => {
    const { data: events } = await supabase
      .from('calendar_events')
      .select('*')
      .in('user_id', userIds)
      .order('event_date', { ascending: false });

    if (!events) return [];

    const eventsWithProfiles = await Promise.all(
      events.map(async (event) => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', event.user_id)
          .single();

        return {
          ...event,
          profile,
        };
      })
    );

    return eventsWithProfiles;
  };

  const handleLikePost = async (postId: string, isLiked: boolean) => {
    if (isLiked) {
      await supabase
        .from('post_likes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', session?.user.id);
    } else {
      await supabase.from('post_likes').insert({
        post_id: postId,
        user_id: session?.user.id,
      });
    }

    await loadFeed();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFeed();
    setRefreshing(false);
  };

  const loadComments = async (postId: string) => {
    const { data: commentsData } = await supabase
      .from('post_comments')
      .select('*')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    if (!commentsData) return;

    const commentsWithProfiles = await Promise.all(
      commentsData.map(async (comment) => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', comment.user_id)
          .single();

        return {
          ...comment,
          profile,
        };
      })
    );

    const topLevelComments = commentsWithProfiles.filter((c) => !c.parent_comment_id);
    const repliesMap = commentsWithProfiles.filter((c) => c.parent_comment_id);

    const buildCommentTree = (comment: Comment): Comment => {
      const replies = repliesMap.filter((r) => r.parent_comment_id === comment.id);
      return {
        ...comment,
        replies: replies.map(buildCommentTree),
      };
    };

    setComments(topLevelComments.map(buildCommentTree));
  };

  const handleAddComment = async () => {
    if (!newComment.trim() || !selectedPost) return;

    const { error } = await supabase.from('post_comments').insert({
      post_id: selectedPost.id,
      user_id: session?.user.id,
      content: newComment.trim(),
      parent_comment_id: null,
    });

    if (!error) {
      setNewComment('');

      // Update local state immediately for better UX
      setFeedItems((prev) =>
        prev.map((item) => {
          if (item.type === 'post' && item.data.id === selectedPost.id) {
            return {
              ...item,
              data: { ...item.data, comments_count: item.data.comments_count + 1 },
            };
          }
          return item;
        })
      );

      await loadComments(selectedPost.id);
      await loadFeed();
    }
  };

  const handleAddReply = async (parentCommentId: string) => {
    if (!replyText.trim() || !selectedPost) return;

    const { error } = await supabase.from('post_comments').insert({
      post_id: selectedPost.id,
      user_id: session?.user.id,
      content: replyText.trim(),
      parent_comment_id: parentCommentId,
    });

    if (!error) {
      setReplyText('');
      setReplyingTo(null);

      // Update local state immediately for better UX
      setFeedItems((prev) =>
        prev.map((item) => {
          if (item.type === 'post' && item.data.id === selectedPost.id) {
            return {
              ...item,
              data: { ...item.data, comments_count: item.data.comments_count + 1 },
            };
          }
          return item;
        })
      );

      await loadComments(selectedPost.id);
      await loadFeed();
    }
  };

  const handleDeletePost = async (postId: string) => {
    setDeleteConfirm({ show: true, type: 'post', id: postId });
  };

  const handleDeleteEvent = async (eventId: string) => {
    setDeleteConfirm({ show: true, type: 'event', id: eventId });
  };

  const handleDeleteComment = async (commentId: string) => {
    setDeleteConfirm({ show: true, type: 'comment', id: commentId });
  };

  const confirmDelete = async () => {
    const { type, id } = deleteConfirm;

    if (type === 'post') {
      await supabase.from('posts').delete().eq('id', id);
      await loadFeed();
    } else if (type === 'event') {
      await supabase.from('calendar_events').delete().eq('id', id);
      await loadFeed();
    } else if (type === 'comment') {
      await supabase.from('post_comments').delete().eq('id', id);
      if (selectedPost) {
        // Update local state immediately for better UX
        setFeedItems((prev) =>
          prev.map((item) => {
            if (item.type === 'post' && item.data.id === selectedPost.id) {
              return {
                ...item,
                data: { ...item.data, comments_count: Math.max(0, item.data.comments_count - 1) },
              };
            }
            return item;
          })
        );

        await loadComments(selectedPost.id);
        await loadFeed();
      }
    }

    setDeleteConfirm({ show: false, type: 'post', id: '' });
  };

  const openCommentsModal = async (post: Post) => {
    setSelectedPost(post);
    setShowCommentsModal(true);
    await loadComments(post.id);
  };

  const checkIfFollowing = async (userId: string): Promise<boolean> => {
    const { data } = await supabase
      .from('follows')
      .select('id')
      .eq('follower_id', session?.user.id)
      .eq('following_id', userId)
      .maybeSingle();

    return !!data;
  };

  const handleFollowToggle = async (userId: string) => {
    const isFollowing = followStatusMap[userId] || false;

    if (isFollowing) {
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', session?.user.id)
        .eq('following_id', userId);
    } else {
      await supabase.from('follows').insert({
        follower_id: session?.user.id,
        following_id: userId,
      });
    }

    setFollowStatusMap((prev) => ({
      ...prev,
      [userId]: !isFollowing,
    }));
  };

  const openUserProfile = async (user: Profile) => {
    if (user.id === session?.user.id) {
      router.push('/(tabs)/profile');
    } else {
      router.push(`/profile/${user.id}`);
    }
  };

  const pickPostImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setNewPost({ ...newPost, photo_url: result.assets[0].uri });
    }
  };

  const handleCreatePost = async () => {
    if (!newPost.content.trim() && !newPost.photo_url) {
      Alert.alert('Error', 'Please add content or photo');
      return;
    }

    const { error } = await supabase.from('posts').insert({
      user_id: session?.user.id,
      content: newPost.content.trim() || null,
      photo_url: newPost.photo_url || null,
    });

    if (error) {
      Alert.alert('Error', 'Failed to create post: ' + error.message);
      return;
    }

    setShowCreatePostModal(false);
    setNewPost({ content: '', photo_url: '' });
    await loadFeed();
  };

  const getFilteredItems = () => {
    let filtered = feedItems;

    if (activeTab === 'posts') {
      filtered = feedItems.filter((item) => item.type === 'post');
    } else if (activeTab === 'events') {
      filtered = feedItems.filter((item) => item.type === 'event');
    }

    if (searchQuery) {
      filtered = filtered.filter((item) => {
        if (item.type === 'post') {
          const post = item.data as Post;
          return (
            post.content?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            post.profile?.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            post.profile?.username.toLowerCase().includes(searchQuery.toLowerCase())
          );
        } else {
          const event = item.data as Event;
          return (
            event.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            event.location?.toLowerCase().includes(searchQuery.toLowerCase()) ||
            event.profile?.display_name.toLowerCase().includes(searchQuery.toLowerCase())
          );
        }
      });
    }

    return filtered;
  };

  const renderUserResult = (user: Profile) => {
    const isFollowing = followStatusMap[user.id] || false;

    return (
      <View key={user.id} style={styles.userResultCard}>
        <TouchableOpacity style={styles.userResultInfo} onPress={() => openUserProfile(user)}>
          {user.avatar_url ? (
            <Image source={{ uri: user.avatar_url }} style={styles.userResultAvatar} />
          ) : (
            <View style={styles.userResultAvatarPlaceholder}>
              <Text style={styles.userResultAvatarPlaceholderText}>
                {user.display_name?.charAt(0)?.toUpperCase()}
              </Text>
            </View>
          )}
          <View style={styles.userResultDetails}>
            <Text style={styles.userResultName}>{user.display_name}</Text>
            <Text style={styles.userResultUsername}>@{user.username}</Text>
          </View>
        </TouchableOpacity>
        {user.id !== session?.user.id && (
          <TouchableOpacity
            style={[styles.followButton, isFollowing && styles.followButtonActive]}
            onPress={() => handleFollowToggle(user.id)}
          >
            <Text style={[styles.followButtonText, isFollowing && styles.followButtonTextActive]}>
              {isFollowing ? 'Following' : 'Follow'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderPostCard = (post: Post) => (
    <View key={post.id} style={styles.card}>
      <View style={styles.cardHeader}>
        <TouchableOpacity
          style={styles.authorInfo}
          onPress={() => post.profile && openUserProfile(post.profile)}
        >
          {post.profile?.avatar_url ? (
            <Image source={{ uri: post.profile.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarPlaceholderText}>
                {post.profile?.display_name?.charAt(0)?.toUpperCase()}
              </Text>
            </View>
          )}
          <View>
            <Text style={styles.authorName}>{post.profile?.display_name}</Text>
            <Text style={styles.authorUsername}>@{post.profile?.username}</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.cardHeaderActions}>
          <Text style={styles.timestamp}>
            {new Date(post.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            })}
          </Text>
          {post.user_id === session?.user.id && (
            <TouchableOpacity onPress={() => handleDeletePost(post.id)} style={styles.deleteButton}>
              <Trash2 size={18} color="#EF4444" strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {post.photo_url && (
        <Image source={{ uri: post.photo_url }} style={styles.postImage} resizeMode="cover" />
      )}

      {post.content && <Text style={styles.postContent}>{post.content}</Text>}

      <View style={styles.cardActions}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleLikePost(post.id, post.is_liked || false)}
        >
          <Heart
            size={20}
            color={post.is_liked ? '#EF4444' : '#9CA3AF'}
            fill={post.is_liked ? '#EF4444' : 'none'}
            strokeWidth={2}
          />
          <Text style={[styles.actionText, post.is_liked && styles.actionTextLiked]}>
            {post.likes_count}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={() => openCommentsModal(post)}>
          <MessageSquare size={20} color="#9CA3AF" strokeWidth={2} />
          <Text style={styles.actionText}>{post.comments_count}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderEventCard = (event: Event) => {
    const eventDate = new Date(event.event_date);
    const eventTypeColors: Record<string, string> = {
      gig: '#10B981',
      show: '#F59E0B',
      jam: '#8B5CF6',
      rehearsal: '#3B82F6',
      recording: '#EF4444',
      other: '#6B7280',
    };

    return (
      <View key={event.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <TouchableOpacity
            style={styles.authorInfo}
            onPress={() => event.profile && openUserProfile(event.profile)}
          >
            {event.profile?.avatar_url ? (
              <Image source={{ uri: event.profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarPlaceholderText}>
                  {event.profile?.display_name?.charAt(0)?.toUpperCase()}
                </Text>
              </View>
            )}
            <View>
              <Text style={styles.authorName}>{event.profile?.display_name}</Text>
              <Text style={styles.authorUsername}>@{event.profile?.username}</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.eventHeaderRight}>
            <View
              style={[
                styles.eventTypeBadge,
                { backgroundColor: eventTypeColors[event.event_type] || '#6B7280' },
              ]}
            >
              <Text style={styles.eventTypeBadgeText}>{event.event_type}</Text>
            </View>
            {event.user_id === session?.user.id && (
              <TouchableOpacity onPress={() => handleDeleteEvent(event.id)} style={styles.deleteButton}>
                <Trash2 size={18} color="#EF4444" strokeWidth={2} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <Text style={styles.eventTitle}>{event.title}</Text>

        <View style={styles.eventDetails}>
          <View style={styles.eventDetailItem}>
            <Calendar size={16} color="#9CA3AF" strokeWidth={2} />
            <Text style={styles.eventDetailText}>
              {eventDate.toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </Text>
          </View>

          {event.event_time && (
            <View style={styles.eventDetailItem}>
              <Clock size={16} color="#9CA3AF" strokeWidth={2} />
              <Text style={styles.eventDetailText}>{event.event_time}</Text>
            </View>
          )}

          {event.location && (
            <View style={styles.eventDetailItem}>
              <MapPin size={16} color="#9CA3AF" strokeWidth={2} />
              <Text style={styles.eventDetailText}>{event.location}</Text>
            </View>
          )}
        </View>

        {event.notes && <Text style={styles.eventNotes}>{event.notes}</Text>}

        <TouchableOpacity style={styles.goingButton}>
          <Text style={styles.goingButtonText}>Going</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const filteredItems = getFilteredItems();

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Community</Text>
        <TrendingUp size={24} color="#7C3AED" strokeWidth={2} />
      </View>

      <View style={styles.searchContainer}>
        <Search size={20} color="#9CA3AF" strokeWidth={2} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search users, posts, and events..."
          placeholderTextColor="#6B7280"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {showUserResults && userSearchResults.length > 0 && (
        <View style={styles.userResultsContainer}>
          <Text style={styles.userResultsTitle}>Users</Text>
          {userSearchResults.map((user) => renderUserResult(user))}
        </View>
      )}

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'all' && styles.tabActive]}
          onPress={() => setActiveTab('all')}
        >
          <Users size={20} color={activeTab === 'all' ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>All</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'posts' && styles.tabActive]}
          onPress={() => setActiveTab('posts')}
        >
          <MessageSquare
            size={20}
            color={activeTab === 'posts' ? '#FFFFFF' : '#9CA3AF'}
            strokeWidth={2}
          />
          <Text style={[styles.tabText, activeTab === 'posts' && styles.tabTextActive]}>
            Posts
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'events' && styles.tabActive]}
          onPress={() => setActiveTab('events')}
        >
          <Calendar
            size={20}
            color={activeTab === 'events' ? '#FFFFFF' : '#9CA3AF'}
            strokeWidth={2}
          />
          <Text style={[styles.tabText, activeTab === 'events' && styles.tabTextActive]}>
            Events
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#7C3AED" />
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7C3AED" />
          }
        >
          {filteredItems.length === 0 ? (
            <View style={styles.emptyState}>
              <Users size={48} color="#6B7280" strokeWidth={2} />
              <Text style={styles.emptyStateText}>No content yet</Text>
              <Text style={styles.emptyStateSubtext}>
                {activeTab === 'all'
                  ? 'Follow some users to see their posts and events'
                  : `No ${activeTab} to show`}
              </Text>
            </View>
          ) : (
            filteredItems.map((item) => {
              if (item.type === 'post') {
                return renderPostCard(item.data as Post);
              } else {
                return renderEventCard(item.data as Event);
              }
            })
          )}
        </ScrollView>
      )}

      <Modal
        visible={showCommentsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCommentsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.commentsModal}>
            <View style={styles.commentsHeader}>
              <Text style={styles.commentsTitle}>Comments</Text>
              <TouchableOpacity onPress={() => setShowCommentsModal(false)}>
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.commentsScrollView} showsVerticalScrollIndicator={false}>
              {comments.length === 0 ? (
                <View style={styles.emptyComments}>
                  <MessageSquare size={48} color="#6B7280" strokeWidth={2} />
                  <Text style={styles.emptyCommentsText}>No comments yet</Text>
                  <Text style={styles.emptyCommentsSubtext}>Be the first to comment!</Text>
                </View>
              ) : (
                comments.map((comment) => (
                  <View key={comment.id}>
                    <View style={styles.commentItem}>
                      <TouchableOpacity onPress={() => comment.profile && openUserProfile(comment.profile)}>
                        {comment.profile?.avatar_url ? (
                          <Image source={{ uri: comment.profile.avatar_url }} style={styles.commentAvatar} />
                        ) : (
                          <View style={styles.commentAvatarPlaceholder}>
                            <Text style={styles.commentAvatarPlaceholderText}>
                              {comment.profile?.display_name?.charAt(0)?.toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </TouchableOpacity>
                      <View style={styles.commentContent}>
                        <TouchableOpacity onPress={() => comment.profile && openUserProfile(comment.profile)}>
                          <View style={styles.commentMeta}>
                            <Text style={styles.commentAuthor}>{comment.profile?.display_name}</Text>
                            <Text style={styles.commentTime}>
                              {new Date(comment.created_at).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </Text>
                          </View>
                        </TouchableOpacity>
                        <Text style={styles.commentText}>{comment.content}</Text>
                        <View style={styles.commentActions}>
                          <TouchableOpacity
                            style={styles.replyButton}
                            onPress={() => setReplyingTo(comment.id)}
                          >
                            <CornerDownRight size={14} color="#7C3AED" strokeWidth={2} />
                            <Text style={styles.replyButtonText}>Reply</Text>
                          </TouchableOpacity>
                          {comment.user_id === session?.user.id && (
                            <TouchableOpacity onPress={() => handleDeleteComment(comment.id)}>
                              <Trash2 size={14} color="#EF4444" strokeWidth={2} />
                            </TouchableOpacity>
                          )}
                        </View>

                        {replyingTo === comment.id && (
                          <View style={styles.replyInputContainer}>
                            <TextInput
                              style={styles.replyInput}
                              placeholder="Write a reply..."
                              placeholderTextColor="#6B7280"
                              value={replyText}
                              onChangeText={setReplyText}
                              multiline
                            />
                            <View style={styles.replyInputActions}>
                              <TouchableOpacity
                                style={styles.cancelReplyButton}
                                onPress={() => {
                                  setReplyingTo(null);
                                  setReplyText('');
                                }}
                              >
                                <Text style={styles.cancelReplyButtonText}>Cancel</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.sendReplyButton}
                                onPress={() => handleAddReply(comment.id)}
                              >
                                <Send size={16} color="#FFFFFF" strokeWidth={2} />
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}

                        {comment.replies && comment.replies.length > 0 && (
                          <View style={styles.repliesContainer}>
                            {comment.replies.map((reply) => (
                              <View key={reply.id} style={styles.replyItem}>
                                <TouchableOpacity onPress={() => reply.profile && openUserProfile(reply.profile)}>
                                  {reply.profile?.avatar_url ? (
                                    <Image
                                      source={{ uri: reply.profile.avatar_url }}
                                      style={styles.replyAvatar}
                                    />
                                  ) : (
                                    <View style={styles.replyAvatarPlaceholder}>
                                      <Text style={styles.replyAvatarPlaceholderText}>
                                        {reply.profile?.display_name?.charAt(0)?.toUpperCase()}
                                      </Text>
                                    </View>
                                  )}
                                </TouchableOpacity>
                                <View style={styles.replyContent}>
                                  <TouchableOpacity onPress={() => reply.profile && openUserProfile(reply.profile)}>
                                    <View style={styles.replyMeta}>
                                      <Text style={styles.replyAuthor}>{reply.profile?.display_name}</Text>
                                      <Text style={styles.replyTime}>
                                        {new Date(reply.created_at).toLocaleDateString('en-US', {
                                          month: 'short',
                                          day: 'numeric',
                                        })}
                                      </Text>
                                    </View>
                                  </TouchableOpacity>
                                  <Text style={styles.replyText}>{reply.content}</Text>
                                  <View style={styles.replyActions}>
                                    <TouchableOpacity
                                      style={styles.replyButton}
                                      onPress={() => setReplyingTo(reply.id)}
                                    >
                                      <CornerDownRight size={12} color="#7C3AED" strokeWidth={2} />
                                      <Text style={styles.replyButtonText}>Reply</Text>
                                    </TouchableOpacity>
                                    {reply.user_id === session?.user.id && (
                                      <TouchableOpacity onPress={() => handleDeleteComment(reply.id)}>
                                        <Trash2 size={12} color="#EF4444" strokeWidth={2} />
                                      </TouchableOpacity>
                                    )}
                                  </View>

                                  {replyingTo === reply.id && (
                                    <View style={styles.replyInputContainer}>
                                      <TextInput
                                        style={styles.replyInput}
                                        placeholder="Write a reply..."
                                        placeholderTextColor="#6B7280"
                                        value={replyText}
                                        onChangeText={setReplyText}
                                        multiline
                                      />
                                      <View style={styles.replyInputActions}>
                                        <TouchableOpacity
                                          style={styles.cancelReplyButton}
                                          onPress={() => {
                                            setReplyingTo(null);
                                            setReplyText('');
                                          }}
                                        >
                                          <Text style={styles.cancelReplyButtonText}>Cancel</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                          style={styles.sendReplyButton}
                                          onPress={() => handleAddReply(comment.id)}
                                        >
                                          <Send size={16} color="#FFFFFF" strokeWidth={2} />
                                        </TouchableOpacity>
                                      </View>
                                    </View>
                                  )}
                                </View>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>

            <View style={styles.commentInputContainer}>
              <TextInput
                style={styles.commentInput}
                placeholder="Write a comment..."
                placeholderTextColor="#6B7280"
                value={newComment}
                onChangeText={setNewComment}
                multiline
              />
              <TouchableOpacity style={styles.commentSendButton} onPress={handleAddComment}>
                <Send size={20} color="#FFFFFF" strokeWidth={2} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={deleteConfirm.show}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteConfirm({ show: false, type: 'post', id: '' })}
      >
        <View style={styles.deleteModalOverlay}>
          <View style={styles.deleteConfirmModal}>
            <Text style={styles.deleteConfirmTitle}>
              Delete {deleteConfirm.type === 'post' ? 'Post' : deleteConfirm.type === 'event' ? 'Event' : 'Comment'}?
            </Text>
            <Text style={styles.deleteConfirmMessage}>
              This action cannot be undone.
            </Text>
            <View style={styles.deleteConfirmButtons}>
              <TouchableOpacity
                style={styles.deleteConfirmCancelButton}
                onPress={() => setDeleteConfirm({ show: false, type: 'post', id: '' })}
              >
                <Text style={styles.deleteConfirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteConfirmDeleteButton}
                onPress={confirmDelete}
              >
                <Text style={styles.deleteConfirmDeleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showUserProfileModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUserProfileModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.userProfileModal}>
            <TouchableOpacity
              style={styles.userProfileCloseButton}
              onPress={() => setShowUserProfileModal(false)}
            >
              <X size={24} color="#9CA3AF" strokeWidth={2} />
            </TouchableOpacity>

            {selectedUserProfile && (
              <>
                <View style={styles.userProfileHeader}>
                  {selectedUserProfile.avatar_url ? (
                    <Image
                      source={{ uri: selectedUserProfile.avatar_url }}
                      style={styles.userProfileAvatar}
                    />
                  ) : (
                    <View style={styles.userProfileAvatarPlaceholder}>
                      <Text style={styles.userProfileAvatarPlaceholderText}>
                        {selectedUserProfile.display_name?.charAt(0)?.toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.userProfileDisplayName}>
                    {selectedUserProfile.display_name}
                  </Text>
                  <Text style={styles.userProfileUsername}>@{selectedUserProfile.username}</Text>
                </View>

                {selectedUserProfile.id !== session?.user.id && (
                  <TouchableOpacity
                    style={[
                      styles.userProfileFollowButton,
                      userProfileFollowing && styles.userProfileFollowButtonActive,
                    ]}
                    onPress={async () => {
                      await handleFollowToggle(selectedUserProfile.id);
                      setUserProfileFollowing(!userProfileFollowing);
                    }}
                  >
                    <Text
                      style={[
                        styles.userProfileFollowButtonText,
                        userProfileFollowing && styles.userProfileFollowButtonTextActive,
                      ]}
                    >
                      {userProfileFollowing ? 'Following' : 'Follow'}
                    </Text>
                  </TouchableOpacity>
                )}

                {userProfileEquipment.length > 0 && (
                  <View style={styles.userProfileEquipmentSection}>
                    <Text style={styles.userProfileEquipmentTitle}>Equipment</Text>
                    <View style={styles.userProfileEquipmentGrid}>
                      {userProfileEquipment.map((equipment) => (
                        <View key={equipment.id} style={styles.userProfileEquipmentItem}>
                          <Text style={styles.userProfileEquipmentIcon}>{equipment.icon}</Text>
                          <Text style={styles.userProfileEquipmentName} numberOfLines={1}>
                            {equipment.name}
                          </Text>
                          <Text style={styles.userProfileEquipmentType}>{equipment.type}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.userProfileActions}>
                  <TouchableOpacity
                    style={styles.userProfileActionButton}
                    onPress={() => {
                      setShowUserProfileModal(false);
                      setSearchQuery('');
                      setShowUserResults(false);
                    }}
                  >
                    <Text style={styles.userProfileActionButtonText}>View Posts</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCreatePostModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreatePostModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.createPostModal}>
            <View style={styles.createPostHeader}>
              <Text style={styles.createPostTitle}>Create Post</Text>
              <TouchableOpacity onPress={() => setShowCreatePostModal(false)}>
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.createPostBody} showsVerticalScrollIndicator={false}>
              <TextInput
                style={styles.createPostTextArea}
                value={newPost.content}
                onChangeText={(text) => setNewPost({ ...newPost, content: text })}
                placeholder="What's on your mind?"
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={6}
              />

              {newPost.photo_url && (
                <View style={styles.postImagePreview}>
                  <Image source={{ uri: newPost.photo_url }} style={styles.postImagePreviewImage} />
                  <TouchableOpacity
                    style={styles.removeImageButton}
                    onPress={() => setNewPost({ ...newPost, photo_url: '' })}
                  >
                    <X size={20} color="#FFFFFF" strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              )}

              <TouchableOpacity style={styles.addImageButton} onPress={pickPostImage}>
                <ImageIcon size={20} color="#7C3AED" strokeWidth={2} />
                <Text style={styles.addImageText}>Add Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.createPostButton} onPress={handleCreatePost}>
                <Text style={styles.createPostButtonText}>Post</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <TouchableOpacity style={styles.fab} onPress={() => setShowCreatePostModal(true)}>
        <Plus size={24} color="#FFFFFF" strokeWidth={2} />
      </TouchableOpacity>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    marginHorizontal: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 12,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#FFFFFF',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#1F2937',
    marginHorizontal: 20,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#7C3AED',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  card: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    marginBottom: 16,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  authorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPlaceholderText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  authorName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  authorUsername: {
    fontSize: 12,
    color: '#60A5FA',
  },
  timestamp: {
    fontSize: 12,
    color: '#6B7280',
  },
  postImage: {
    width: '100%',
    height: 300,
  },
  postContent: {
    fontSize: 14,
    color: '#D1D5DB',
    lineHeight: 20,
    padding: 16,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '600',
  },
  actionTextLiked: {
    color: '#EF4444',
  },
  eventTypeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  eventTypeBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  eventTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  eventDetails: {
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 12,
  },
  eventDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eventDetailText: {
    fontSize: 14,
    color: '#D1D5DB',
  },
  eventNotes: {
    fontSize: 14,
    color: '#9CA3AF',
    lineHeight: 20,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  goingButton: {
    backgroundColor: '#7C3AED',
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  goingButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  emptyState: {
    paddingTop: 80,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#9CA3AF',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  cardHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deleteButton: {
    padding: 4,
  },
  eventHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  commentsModal: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingBottom: 20,
  },
  commentsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  commentsTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  commentsScrollView: {
    maxHeight: '70%',
    paddingHorizontal: 20,
  },
  emptyComments: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyCommentsText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#9CA3AF',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyCommentsSubtext: {
    fontSize: 14,
    color: '#6B7280',
  },
  commentItem: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  commentAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  commentAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarPlaceholderText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  commentContent: {
    flex: 1,
  },
  commentMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  commentAuthor: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  commentTime: {
    fontSize: 12,
    color: '#6B7280',
  },
  commentText: {
    fontSize: 14,
    color: '#D1D5DB',
    lineHeight: 20,
    marginBottom: 8,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  replyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  replyButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#7C3AED',
  },
  replyInputContainer: {
    marginTop: 12,
    gap: 8,
  },
  replyInput: {
    backgroundColor: '#111827',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#FFFFFF',
    minHeight: 60,
  },
  replyInputActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cancelReplyButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#374151',
  },
  cancelReplyButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  sendReplyButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  repliesContainer: {
    marginTop: 12,
    marginLeft: 20,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: '#374151',
  },
  replyItem: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  replyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  replyAvatarPlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  replyAvatarPlaceholderText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  replyContent: {
    flex: 1,
  },
  replyMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  replyAuthor: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  replyTime: {
    fontSize: 11,
    color: '#6B7280',
  },
  replyText: {
    fontSize: 13,
    color: '#D1D5DB',
    lineHeight: 18,
    marginBottom: 6,
  },
  replyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  commentInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  commentInput: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: '#FFFFFF',
    maxHeight: 100,
  },
  commentSendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userResultsContainer: {
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 12,
  },
  userResultsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9CA3AF',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  userResultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  userResultInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  userResultAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  userResultAvatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userResultAvatarPlaceholderText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  userResultDetails: {
    flex: 1,
  },
  userResultName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  userResultUsername: {
    fontSize: 13,
    color: '#60A5FA',
  },
  followButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#7C3AED',
  },
  followButtonActive: {
    backgroundColor: '#374151',
  },
  followButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  followButtonTextActive: {
    color: '#9CA3AF',
  },
  userProfileModal: {
    backgroundColor: '#1F2937',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 20,
    position: 'relative',
  },
  userProfileCloseButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    padding: 4,
  },
  userProfileHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  userProfileAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 16,
  },
  userProfileAvatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  userProfileAvatarPlaceholderText: {
    fontSize: 40,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  userProfileDisplayName: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  userProfileUsername: {
    fontSize: 16,
    color: '#60A5FA',
  },
  userProfileFollowButton: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  userProfileFollowButtonActive: {
    backgroundColor: '#374151',
  },
  userProfileFollowButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  userProfileFollowButtonTextActive: {
    color: '#9CA3AF',
  },
  userProfileActions: {
    flexDirection: 'row',
    gap: 12,
  },
  userProfileActionButton: {
    flex: 1,
    backgroundColor: '#374151',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  userProfileActionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  userProfileEquipmentSection: {
    width: '100%',
    marginBottom: 16,
  },
  userProfileEquipmentTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  userProfileEquipmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  userProfileEquipmentItem: {
    backgroundColor: '#374151',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    minWidth: 90,
    maxWidth: 100,
  },
  userProfileEquipmentIcon: {
    fontSize: 32,
    marginBottom: 6,
  },
  userProfileEquipmentName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 2,
  },
  userProfileEquipmentType: {
    fontSize: 10,
    color: '#9CA3AF',
    textTransform: 'capitalize',
  },
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteConfirmModal: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 24,
    width: '90%',
    maxWidth: 400,
  },
  deleteConfirmTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  deleteConfirmMessage: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 24,
  },
  deleteConfirmButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  deleteConfirmCancelButton: {
    flex: 1,
    backgroundColor: '#374151',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteConfirmCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  deleteConfirmDeleteButton: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteConfirmDeleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  fab: {
    position: 'absolute',
    bottom: 80,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  createPostModal: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  createPostHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  createPostTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  createPostBody: {
    padding: 20,
  },
  createPostTextArea: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#FFFFFF',
    minHeight: 150,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#374151',
  },
  postImagePreview: {
    position: 'relative',
    marginTop: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },
  postImagePreviewImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  removeImageButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#111827',
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
    borderWidth: 2,
    borderColor: '#7C3AED',
    borderStyle: 'dashed',
  },
  addImageText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7C3AED',
  },
  createPostButton: {
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  createPostButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
