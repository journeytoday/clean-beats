import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Modal,
  Alert,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Settings, Music2, Grid3x2 as Grid3X3, Camera, Heart, X, Trash2, MessageSquare, Send, CornerDownRight, Edit3 } from 'lucide-react-native';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';

type UserProfile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

type Equipment = {
  id: string;
  name: string;
  type: string;
  icon: string;
  cleaning_frequency_days: number;
  last_cleaned_at: string | null;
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
};

type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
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

export default function ProfileScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [followersCount, setFollowersCount] = useState<number>(0);
  const [followingCount, setFollowingCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'posts' | 'equipment'>('posts');
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPostDetailModal, setShowPostDetailModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{
    show: boolean;
    type: 'post' | 'comment';
    id: string;
  }>({ show: false, type: 'post', id: '' });

  const [editForm, setEditForm] = useState({
    display_name: '',
    username: '',
    bio: '',
    avatar_url: '',
  });

  useEffect(() => {
    if (session) {
      console.log('Session changed, reloading profile...');
      setProfile(null);
      setPosts([]);
      setEquipment([]);
      loadProfile();
      loadEquipment();
      loadPosts();
      loadFollowCounts();
    } else {
      console.log('No session available');
      setProfile(null);
      setPosts([]);
      setEquipment([]);
      setFollowersCount(0);
      setFollowingCount(0);
    }
  }, [session?.user.id]);

  const loadProfile = async () => {
    if (!session?.user.id) {
      console.log('No session user ID available');
      return;
    }

    console.log('Loading profile for user ID:', session.user.id);
    console.log('User email:', session.user.email);

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (data) {
      console.log('Profile loaded:', data);
      setProfile(data);
      setEditForm({
        display_name: data.display_name || '',
        username: data.username || '',
        bio: data.bio || '',
        avatar_url: data.avatar_url || '',
      });
    } else if (error) {
      console.error('Error loading profile:', error);
      console.log('Profile not found - user should sign up properly to create profile');
    }
  };

  const loadEquipment = async () => {
    const { data } = await supabase
      .from('equipment')
      .select('*')
      .eq('user_id', session?.user.id)
      .eq('show_on_profile', true)
      .order('name');

    if (data) {
      setEquipment(data);
    }
  };

  const loadPosts = async () => {
    const { data } = await supabase
      .from('posts')
      .select('*')
      .eq('user_id', session?.user.id)
      .order('created_at', { ascending: false });

    if (data) {
      const postsWithLikes = await Promise.all(
        data.map(async (post) => {
          const { data: likeData } = await supabase
            .from('post_likes')
            .select('id')
            .eq('post_id', post.id)
            .eq('user_id', session?.user.id)
            .maybeSingle();

          return { ...post, is_liked: !!likeData };
        })
      );
      setPosts(postsWithLikes);
    }
  };

  const loadFollowCounts = async () => {
    if (!session?.user.id) return;

    const { count: followersCount } = await supabase
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq('following_id', session.user.id);

    const { count: followingCount } = await supabase
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq('follower_id', session.user.id);

    setFollowersCount(followersCount || 0);
    setFollowingCount(followingCount || 0);
  };

  const handleUpdateProfile = async () => {
    if (!editForm.username.trim()) {
      Alert.alert('Error', 'Username is required');
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        username: editForm.username,
        display_name: editForm.display_name,
        bio: editForm.bio,
        avatar_url: editForm.avatar_url,
      })
      .eq('id', session?.user.id);

    if (error) {
      if (error.code === '23505') {
        Alert.alert('Error', 'Username already taken');
      } else {
        Alert.alert('Error', 'Failed to update profile');
      }
      return;
    }

    setShowEditModal(false);
    await loadProfile();
  };

  const pickProfileImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setEditForm({ ...editForm, avatar_url: result.assets[0].uri });
    }
  };

  const updateProfilePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const newPhotoUrl = result.assets[0].uri;

      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: newPhotoUrl })
        .eq('id', session?.user.id);

      if (!error) {
        setProfile((prev) => prev ? { ...prev, avatar_url: newPhotoUrl } : null);
        setEditForm((prev) => ({ ...prev, avatar_url: newPhotoUrl }));
      }
    }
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

    await loadPosts();

    if (selectedPost && selectedPost.id === postId) {
      const updatedPost = posts.find(p => p.id === postId);
      if (updatedPost) {
        setSelectedPost(updatedPost);
      }
    }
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
      await loadComments(selectedPost.id);
      await loadPosts();
    }
  };

  const handleAddReply = async (parentId: string) => {
    if (!replyText.trim() || !selectedPost) return;

    const { error } = await supabase.from('post_comments').insert({
      post_id: selectedPost.id,
      user_id: session?.user.id,
      content: replyText.trim(),
      parent_comment_id: parentId,
    });

    if (!error) {
      setReplyText('');
      setReplyingTo(null);
      await loadComments(selectedPost.id);
      await loadPosts();
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setDeleteConfirm({ show: true, type: 'comment', id: commentId });
  };

  const handleDeletePost = async (postId: string) => {
    setDeleteConfirm({ show: true, type: 'post', id: postId });
  };

  const confirmDelete = async () => {
    const { type, id } = deleteConfirm;

    if (type === 'post') {
      await supabase.from('posts').delete().eq('id', id);
      setShowPostDetailModal(false);
      await loadProfile();
      await loadPosts();
    } else if (type === 'comment') {
      await supabase.from('post_comments').delete().eq('id', id);
      if (selectedPost) {
        await loadComments(selectedPost.id);
        await loadPosts();
      }
    }

    setDeleteConfirm({ show: false, type: 'post', id: '' });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadProfile(), loadEquipment(), loadPosts(), loadFollowCounts()]);
    setRefreshing(false);
  };

  const getEquipmentStats = () => {
    const now = new Date();
    const upToDate = equipment.filter((e) => {
      if (!e.last_cleaned_at) return false;
      const lastCleaned = new Date(e.last_cleaned_at);
      const daysSince = Math.floor((now.getTime() - lastCleaned.getTime()) / (1000 * 60 * 60 * 24));
      return daysSince < e.cleaning_frequency_days;
    }).length;

    const overdue = equipment.filter((e) => {
      if (!e.last_cleaned_at) return true;
      const lastCleaned = new Date(e.last_cleaned_at);
      const daysSince = Math.floor((now.getTime() - lastCleaned.getTime()) / (1000 * 60 * 60 * 24));
      return daysSince >= e.cleaning_frequency_days;
    }).length;

    return { total: equipment.length, upToDate, overdue };
  };

  const stats = getEquipmentStats();

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
        <TouchableOpacity onPress={() => router.push('/settings')}>
          <Settings size={24} color="#FFFFFF" strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7C3AED" />}
      >
        <View style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <TouchableOpacity onPress={updateProfilePhoto} style={styles.profileImageContainer}>
              {profile?.avatar_url ? (
                <Image source={{ uri: profile.avatar_url }} style={styles.profileImage} />
              ) : (
                <View style={styles.profileImagePlaceholder}>
                  <Text style={styles.profileImagePlaceholderText}>
                    {profile?.display_name?.charAt(0)?.toUpperCase() || '?'}
                  </Text>
                </View>
              )}
              <View style={styles.editBadge}>
                <Camera size={16} color="#FFFFFF" strokeWidth={2} />
              </View>
            </TouchableOpacity>

            <View style={styles.profileInfo}>
              <Text style={styles.displayName}>{profile?.display_name || 'Loading...'}</Text>
              <Text style={styles.username}>@{profile?.username || 'loading'}</Text>

              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{posts.length}</Text>
                  <Text style={styles.statLabel}>Posts</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{followersCount}</Text>
                  <Text style={styles.statLabel}>Followers</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{followingCount}</Text>
                  <Text style={styles.statLabel}>Following</Text>
                </View>
              </View>

              {profile?.bio && <Text style={styles.bio}>{profile.bio}</Text>}

              <TouchableOpacity style={styles.editButton} onPress={() => setShowEditModal(true)}>
                <Edit3 size={16} color="#FFFFFF" strokeWidth={2} />
                <Text style={styles.editButtonText}>Edit Profile</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'posts' && styles.tabActive]}
            onPress={() => setActiveTab('posts')}
          >
            <Grid3X3 size={20} color={activeTab === 'posts' ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
            <Text style={[styles.tabText, activeTab === 'posts' && styles.tabTextActive]}>Posts</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'equipment' && styles.tabActive]}
            onPress={() => setActiveTab('equipment')}
          >
            <Music2 size={20} color={activeTab === 'equipment' ? '#FFFFFF' : '#9CA3AF'} strokeWidth={2} />
            <Text style={[styles.tabText, activeTab === 'equipment' && styles.tabTextActive]}>Equipment</Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'posts' && (
          <View style={styles.tabContent}>
            {posts.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>No posts yet</Text>
                <Text style={styles.emptyStateSubtext}>Go to Community tab to create posts!</Text>
              </View>
            ) : (
              <View style={styles.gridContainer}>
                {posts.map((post) => (
                  <TouchableOpacity
                    key={post.id}
                    style={styles.gridItem}
                    onPress={async () => {
                      setSelectedPost(post);
                      setShowPostDetailModal(true);
                      await loadComments(post.id);
                    }}
                  >
                    {post.photo_url ? (
                      <Image source={{ uri: post.photo_url }} style={styles.gridImage} resizeMode="cover" />
                    ) : (
                      <View style={styles.gridImagePlaceholder}>
                        <Text style={styles.gridImagePlaceholderText}>{post.content?.substring(0, 50)}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {activeTab === 'equipment' && (
          <View style={styles.tabContent}>
            <View style={styles.equipmentStats}>
              <View style={styles.equipmentStatItem}>
                <Text style={styles.equipmentStatNumber}>{stats.total}</Text>
                <Text style={styles.equipmentStatLabel}>Total Items</Text>
              </View>
              <View style={styles.equipmentStatItem}>
                <Text style={[styles.equipmentStatNumber, { color: '#10B981' }]}>{stats.upToDate}</Text>
                <Text style={styles.equipmentStatLabel}>Up to Date</Text>
              </View>
              <View style={styles.equipmentStatItem}>
                <Text style={[styles.equipmentStatNumber, { color: '#EF4444' }]}>{stats.overdue}</Text>
                <Text style={styles.equipmentStatLabel}>Overdue</Text>
              </View>
            </View>

            {equipment.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>No equipment shared</Text>
                <Text style={styles.emptyStateSubtext}>
                  Go to Equipment tab to add items to your profile
                </Text>
              </View>
            ) : (
              equipment.map((item) => (
                <View key={item.id} style={styles.equipmentCard}>
                  <Text style={styles.equipmentIcon}>{item.icon}</Text>
                  <View style={styles.equipmentInfo}>
                    <Text style={styles.equipmentName}>{item.name}</Text>
                    <Text style={styles.equipmentType}>{item.type.charAt(0).toUpperCase() + item.type.slice(1)}</Text>
                    <View style={styles.equipmentMeta}>
                      <Text style={styles.equipmentMetaText}>
                        🔄 Every {item.cleaning_frequency_days}d
                      </Text>
                      {item.last_cleaned_at && (
                        <Text style={styles.equipmentMetaText}>
                          🔥 Last: {new Date(item.last_cleaned_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      <Modal visible={showEditModal} transparent animationType="slide" onRequestClose={() => setShowEditModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)}>
                <X size={24} color="#9CA3AF" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <TouchableOpacity onPress={pickProfileImage} style={styles.modalImagePicker}>
                {editForm.avatar_url ? (
                  <Image source={{ uri: editForm.avatar_url }} style={styles.modalImage} />
                ) : (
                  <View style={styles.modalImagePlaceholder}>
                    <Camera size={32} color="#9CA3AF" strokeWidth={2} />
                    <Text style={styles.modalImageText}>Add Profile Photo</Text>
                  </View>
                )}
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={editForm.display_name}
                onChangeText={(text) => setEditForm({ ...editForm, display_name: text })}
                placeholder="Your name"
                placeholderTextColor="#6B7280"
              />

              <Text style={styles.inputLabel}>Username</Text>
              <TextInput
                style={styles.input}
                value={editForm.username}
                onChangeText={(text) => setEditForm({ ...editForm, username: text.toLowerCase().replace(/\s/g, '') })}
                placeholder="username"
                placeholderTextColor="#6B7280"
                autoCapitalize="none"
              />

              <Text style={styles.inputLabel}>Bio</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={editForm.bio}
                onChangeText={(text) => setEditForm({ ...editForm, bio: text })}
                placeholder="Tell us about yourself"
                placeholderTextColor="#6B7280"
                multiline
                numberOfLines={4}
              />

              <TouchableOpacity style={styles.saveButton} onPress={handleUpdateProfile}>
                <Text style={styles.saveButtonText}>Save Changes</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showPostDetailModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPostDetailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.postDetailModal}>
            <View style={styles.postDetailHeader}>
              <Text style={styles.postDetailTitle}>Post</Text>
              <View style={styles.postDetailHeaderActions}>
                {selectedPost?.user_id === session?.user.id && (
                  <TouchableOpacity
                    style={styles.postDetailActionButton}
                    onPress={() => selectedPost && handleDeletePost(selectedPost.id)}
                  >
                    <Trash2 size={20} color="#EF4444" strokeWidth={2} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.postDetailActionButton}
                  onPress={() => setShowPostDetailModal(false)}
                >
                  <X size={20} color="#9CA3AF" strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={styles.postDetailBody} showsVerticalScrollIndicator={false}>
              <View style={styles.postDetailAuthorSection}>
                <View style={styles.postDetailAuthor}>
                  {profile?.avatar_url ? (
                    <Image source={{ uri: profile.avatar_url }} style={styles.postDetailAuthorImage} />
                  ) : (
                    <View style={styles.postDetailAuthorPlaceholder}>
                      <Text style={styles.postDetailAuthorPlaceholderText}>
                        {profile?.display_name?.charAt(0)?.toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <View>
                    <Text style={styles.postDetailAuthorName}>{profile?.display_name}</Text>
                    <Text style={styles.postDetailDate}>
                      {selectedPost &&
                        new Date(selectedPost.created_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                    </Text>
                  </View>
                </View>
              </View>

              {selectedPost?.photo_url && (
                <Image source={{ uri: selectedPost.photo_url }} style={styles.postDetailImage} resizeMode="cover" />
              )}

              <View style={styles.postDetailContent}>
                {selectedPost?.content && (
                  <Text style={styles.postDetailText}>{selectedPost.content}</Text>
                )}

                <View style={styles.postDetailActionsRow}>
                  <TouchableOpacity
                    style={styles.postDetailActionIcon}
                    onPress={() => selectedPost && handleLikePost(selectedPost.id, selectedPost.is_liked || false)}
                  >
                    <Heart
                      size={24}
                      color={selectedPost?.is_liked ? '#EF4444' : '#9CA3AF'}
                      fill={selectedPost?.is_liked ? '#EF4444' : 'none'}
                      strokeWidth={2}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.postDetailActionIcon}>
                    <MessageSquare size={24} color="#9CA3AF" strokeWidth={2} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.postDetailLikes}>{selectedPost?.likes_count || 0} {selectedPost?.likes_count === 1 ? 'like' : 'likes'}</Text>

                <Text style={styles.postDetailCommentsTitle}>{selectedPost?.comments_count || 0} Comments</Text>

                <View style={styles.commentsSection}>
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
                          {comment.profile?.avatar_url ? (
                            <Image source={{ uri: comment.profile.avatar_url }} style={styles.commentAvatar} />
                          ) : (
                            <View style={styles.commentAvatarPlaceholder}>
                              <Text style={styles.commentAvatarPlaceholderText}>
                                {comment.profile?.display_name?.charAt(0)?.toUpperCase()}
                              </Text>
                            </View>
                          )}
                          <View style={styles.commentContent}>
                            <View style={styles.commentMeta}>
                              <Text style={styles.commentAuthor}>{comment.profile?.display_name}</Text>
                              <Text style={styles.commentTime}>
                                {new Date(comment.created_at).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </Text>
                            </View>
                            <Text style={styles.commentText}>{comment.content}</Text>
                            <View style={styles.commentActions}>
                              <TouchableOpacity
                                style={styles.replyButton}
                                onPress={() => setReplyingTo(comment.id)}
                              >
                                <CornerDownRight size={12} color="#7C3AED" strokeWidth={2} />
                                <Text style={styles.replyButtonText}>Reply</Text>
                              </TouchableOpacity>
                              {comment.user_id === session?.user.id && (
                                <TouchableOpacity onPress={() => handleDeleteComment(comment.id)}>
                                  <Trash2 size={12} color="#EF4444" strokeWidth={2} />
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
                                    <View style={styles.replyContent}>
                                      <View style={styles.replyMeta}>
                                        <Text style={styles.replyAuthor}>{reply.profile?.display_name}</Text>
                                        <Text style={styles.replyTime}>
                                          {new Date(reply.created_at).toLocaleDateString('en-US', {
                                            month: 'short',
                                            day: 'numeric',
                                          })}
                                        </Text>
                                      </View>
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
                </View>
              </View>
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
              Delete {deleteConfirm.type === 'post' ? 'Post' : 'Comment'}?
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
    paddingBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  profileCard: {
    backgroundColor: '#1F2937',
    marginHorizontal: 20,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
  },
  profileHeader: {
    flexDirection: 'row',
    gap: 16,
  },
  profileImageContainer: {
    position: 'relative',
  },
  profileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  profileImagePlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileImagePlaceholderText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  editBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#7C3AED',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#1F2937',
  },
  profileInfo: {
    flex: 1,
  },
  displayName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  username: {
    fontSize: 14,
    color: '#60A5FA',
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 24,
    marginBottom: 12,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statLabel: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  bio: {
    fontSize: 14,
    color: '#D1D5DB',
    lineHeight: 20,
    marginBottom: 12,
  },
  editButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '600',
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
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#7C3AED',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  tabContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  createPostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  createPostInput: {
    flex: 1,
    fontSize: 14,
    color: '#9CA3AF',
  },
  addPhotoButton: {
    padding: 8,
  },
  postCard: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    marginBottom: 16,
    overflow: 'hidden',
  },
  postHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  postAuthor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  postAuthorImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  postAuthorPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAuthorPlaceholderText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  postAuthorName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  postTime: {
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
  postActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  postAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  postActionText: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '600',
  },
  postActionTextLiked: {
    color: '#EF4444',
  },
  equipmentStats: {
    flexDirection: 'row',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    justifyContent: 'space-around',
  },
  equipmentStatItem: {
    alignItems: 'center',
  },
  equipmentStatNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: '#60A5FA',
    marginBottom: 4,
  },
  equipmentStatLabel: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  equipmentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#1F2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  equipmentIcon: {
    fontSize: 36,
  },
  equipmentInfo: {
    flex: 1,
  },
  equipmentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  equipmentType: {
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 6,
  },
  equipmentMeta: {
    flexDirection: 'row',
    gap: 12,
  },
  equipmentMetaText: {
    fontSize: 12,
    color: '#6B7280',
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#9CA3AF',
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalBody: {
    padding: 20,
  },
  modalImagePicker: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  modalImagePlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalImageText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D1D5DB',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#111827',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#374151',
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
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
  saveButton: {
    backgroundColor: '#7C3AED',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  gridItem: {
    width: '32.666%',
    aspectRatio: 1,
    backgroundColor: '#111827',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridImagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  gridImagePlaceholderText: {
    fontSize: 10,
    color: '#9CA3AF',
    textAlign: 'center',
  },
  postDetailModal: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    flex: 1,
    marginTop: 'auto',
  },
  postDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  postDetailTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  postDetailHeaderActions: {
    flexDirection: 'row',
    gap: 12,
  },
  postDetailAuthorSection: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  postDetailAuthor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  postDetailAuthorImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  postDetailAuthorPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postDetailAuthorPlaceholderText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  postDetailAuthorName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  postDetailDate: {
    fontSize: 12,
    color: '#6B7280',
  },
  postDetailActionButton: {
    padding: 8,
  },
  postDetailBody: {
    flex: 1,
  },
  postDetailImage: {
    width: '100%',
    height: 400,
  },
  postDetailContent: {
    padding: 16,
  },
  postDetailActionsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 12,
  },
  postDetailActionIcon: {
    padding: 4,
  },
  postDetailLikes: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  postDetailText: {
    fontSize: 15,
    color: '#D1D5DB',
    lineHeight: 22,
    marginBottom: 16,
  },
  postDetailCommentsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 16,
  },
  commentsSection: {
    marginTop: 8,
  },
  commentItem: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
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
  emptyComments: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyCommentsText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#9CA3AF',
    marginBottom: 8,
  },
  emptyCommentsSubtext: {
    fontSize: 14,
    color: '#6B7280',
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
  commentInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#374151',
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
});
