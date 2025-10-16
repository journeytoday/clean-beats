import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Bell,
  UserPlus,
  Heart,
  MessageCircle,
  Calendar,
  CheckCheck,
} from 'lucide-react-native';
import { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { formatDistanceToNow } from '@/utils/dateUtils';

type Notification = {
  id: string;
  user_id: string;
  type: 'follow' | 'like' | 'comment' | 'comment_reply' | 'event_like' | 'event_comment' | 'cleaning_reminder';
  title: string;
  message: string;
  data: any;
  read: boolean;
  created_at: string;
};

export default function NotificationsScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);

  useEffect(() => {
    loadNotifications();
  }, [session]);

  const loadNotifications = async () => {
    if (!session?.user.id) return;

    setLoading(true);
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (data) {
      setNotifications(data);
      setUnreadCount(data.filter((n) => !n.read).length);
    }
    setLoading(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadNotifications();
    setRefreshing(false);
  };

  const markAsRead = async (notificationId: string) => {
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', notificationId);

    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;

    // Update UI immediately for instant feedback
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);

    // Show success message
    setShowSuccessMessage(true);
    setTimeout(() => setShowSuccessMessage(false), 2000);

    // Update database in background
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', session?.user.id)
      .eq('read', false);
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.read) {
      await markAsRead(notification.id);
    }

    switch (notification.type) {
      case 'follow':
        if (notification.data.follower_id === session?.user.id) {
          router.push('/(tabs)/profile');
        } else {
          router.push(`/profile/${notification.data.follower_id}`);
        }
        break;
      case 'like':
        router.push({
          pathname: '/community',
          params: { highlightPost: notification.data.post_id },
        });
        break;
      case 'comment':
        router.push({
          pathname: '/community',
          params: {
            scrollToComments: 'true',
            highlightComment: notification.data.comment_id,
            postId: notification.data.post_id,
          },
        });
        break;
      case 'comment_reply':
        router.push({
          pathname: '/community',
          params: {
            scrollToComments: 'true',
            parentCommentId: notification.data.parent_comment_id,
            highlightReply: notification.data.comment_id,
            postId: notification.data.post_id,
          },
        });
        break;
      case 'event_like':
      case 'event_comment':
        router.push({
          pathname: '/community',
          params: { highlightEvent: notification.data.event_id },
        });
        break;
      case 'cleaning_reminder':
        router.push('/equipment');
        break;
      default:
        router.push('/');
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'follow':
        return <UserPlus size={20} color="#3B82F6" strokeWidth={2} />;
      case 'like':
      case 'event_like':
        return <Heart size={20} color="#EF4444" strokeWidth={2} fill="#EF4444" />;
      case 'comment':
      case 'comment_reply':
      case 'event_comment':
        return <MessageCircle size={20} color="#10B981" strokeWidth={2} />;
      case 'cleaning_reminder':
        return <Calendar size={20} color="#F59E0B" strokeWidth={2} />;
      default:
        return <Bell size={20} color="#9CA3AF" strokeWidth={2} />;
    }
  };

  const formatTimestamp = (timestamp: string) => {
    try {
      return formatDistanceToNow(new Date(timestamp));
    } catch {
      return 'Recently';
    }
  };

  if (loading) {
    return (
      <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={24} color="#FFFFFF" strokeWidth={2} />
          </TouchableOpacity>
          <Text style={styles.title}>Notifications</Text>
          <View style={styles.placeholder} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#7C3AED" />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color="#FFFFFF" strokeWidth={2} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Notifications</Text>
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unreadCount}</Text>
            </View>
          )}
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={markAllAsRead} style={styles.markAllButton}>
            <CheckCheck size={24} color="#7C3AED" strokeWidth={2} />
          </TouchableOpacity>
        )}
        {unreadCount === 0 && <View style={styles.placeholder} />}
      </View>

      {showSuccessMessage && (
        <View style={styles.successMessage}>
          <CheckCheck size={20} color="#FFFFFF" strokeWidth={2} />
          <Text style={styles.successMessageText}>All notifications marked as read</Text>
        </View>
      )}

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7C3AED" />
        }
      >
        <View style={styles.content}>
          {notifications.length === 0 ? (
            <View style={styles.emptyState}>
              <Bell size={64} color="#6B7280" strokeWidth={2} />
              <Text style={styles.emptyText}>No notifications yet</Text>
              <Text style={styles.emptySubtext}>
                When you get notifications, they'll show up here
              </Text>
            </View>
          ) : (
            notifications.map((notification) => (
              <TouchableOpacity
                key={notification.id}
                style={[
                  styles.notificationCard,
                  !notification.read && styles.notificationCardUnread,
                ]}
                onPress={() => handleNotificationClick(notification)}
              >
                {!notification.read && <View style={styles.unreadIndicator} />}

                <View style={styles.notificationContent}>
                  <View style={styles.avatarContainer}>
                    {notification.data.follower_avatar_url ||
                    notification.data.liker_avatar_url ||
                    notification.data.commenter_avatar_url ? (
                      <Image
                        source={{
                          uri:
                            notification.data.follower_avatar_url ||
                            notification.data.liker_avatar_url ||
                            notification.data.commenter_avatar_url,
                        }}
                        style={styles.avatar}
                      />
                    ) : (
                      <View style={styles.avatarPlaceholder}>
                        <UserPlus size={20} color="#9CA3AF" strokeWidth={2} />
                      </View>
                    )}
                    <View style={styles.iconBadge}>{getNotificationIcon(notification.type)}</View>
                  </View>

                  <View style={styles.notificationText}>
                    <Text style={styles.notificationTitle}>{notification.title}</Text>
                    <Text
                      style={[
                        styles.notificationMessage,
                        !notification.read && styles.notificationMessageUnread,
                      ]}
                    >
                      {notification.message}
                    </Text>

                    {notification.data.comment_content && (
                      <View style={styles.commentPreview}>
                        <MessageCircle size={12} color="#9CA3AF" strokeWidth={2} />
                        <Text style={styles.commentPreviewText} numberOfLines={2}>
                          {notification.data.comment_content}
                        </Text>
                      </View>
                    )}

                    <Text style={styles.timestamp}>{formatTimestamp(notification.created_at)}</Text>
                  </View>

                  {!notification.read && <View style={styles.unreadDot} />}
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
        <View style={styles.bottomSpacer} />
      </ScrollView>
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
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  badge: {
    backgroundColor: '#7C3AED',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  markAllButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholder: {
    width: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    color: '#9CA3AF',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  emptyState: {
    paddingVertical: 80,
    alignItems: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  notificationCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#374151',
    position: 'relative',
    opacity: 0.7,
  },
  notificationCardUnread: {
    opacity: 1,
    borderColor: '#7C3AED',
    borderWidth: 1,
  },
  unreadIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: '#3B82F6',
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  notificationContent: {
    flexDirection: 'row',
    gap: 12,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 4,
    borderWidth: 2,
    borderColor: '#1F2937',
  },
  notificationText: {
    flex: 1,
    gap: 4,
  },
  notificationTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  notificationMessage: {
    fontSize: 14,
    color: '#9CA3AF',
    lineHeight: 20,
  },
  notificationMessageUnread: {
    color: '#D1D5DB',
  },
  commentPreview: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#111827',
    padding: 8,
    borderRadius: 8,
    marginTop: 4,
    alignItems: 'flex-start',
  },
  commentPreviewText: {
    flex: 1,
    fontSize: 12,
    color: '#9CA3AF',
    fontStyle: 'italic',
  },
  timestamp: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#3B82F6',
    position: 'absolute',
    top: 8,
    right: 8,
  },
  bottomSpacer: {
    height: 100,
  },
  successMessage: {
    position: 'absolute',
    top: 120,
    left: 20,
    right: 20,
    backgroundColor: '#10B981',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 1000,
  },
  successMessageText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    flex: 1,
  },
});
