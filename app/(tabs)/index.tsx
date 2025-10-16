import { View, StyleSheet, Text, ScrollView, TouchableOpacity, Image, RefreshControl, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Flame, TrendingUp, Users, Crown, Calendar as CalendarIcon, Headphones, Bell } from 'lucide-react-native';
import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';

type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
};

type Equipment = {
  id: string;
  name: string;
  current_streak: number;
  best_streak: number;
};

type LeaderboardEntry = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  equipment_name: string;
  best_streak: number;
  rank: number;
};

export default function HomeScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [greeting, setGreeting] = useState('');
  const [bestStreakEquipment, setBestStreakEquipment] = useState<Equipment | null>(null);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  const [totalUsers, setTotalUsers] = useState<number>(0);
  const [topStreaks, setTopStreaks] = useState<LeaderboardEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [notificationStatus, setNotificationStatus] = useState<string>('');

  useEffect(() => {
    if (session) {
      loadData();
      setGreeting(getTimeBasedGreeting());
    }
  }, [session]);

  const getTimeBasedGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    if (hour < 21) return 'Good Evening';
    return 'Good Night';
  };

  const loadData = async () => {
    await Promise.all([
      loadProfile(),
      loadBestStreak(),
      loadGlobalRank(),
      loadTopStreaks(),
      loadUnreadNotifications(),
    ]);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const loadProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session?.user.id)
        .maybeSingle();

      if (error) throw error;
      if (data) setProfile(data);
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const loadBestStreak = async () => {
    try {
      const { data, error } = await supabase
        .from('equipment')
        .select('id, name, current_streak, best_streak')
        .eq('user_id', session?.user.id)
        .order('current_streak', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (data) setBestStreakEquipment(data);
    } catch (error) {
      console.error('Error loading best streak:', error);
    }
  };

  const loadGlobalRank = async () => {
    try {
      const { count } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true });

      setTotalUsers(count || 0);

      const { data: allUsers, error: usersError } = await supabase
        .from('equipment')
        .select('user_id, current_streak')
        .order('current_streak', { ascending: false });

      if (usersError) throw usersError;

      const userBestStreaks = new Map<string, number>();
      allUsers?.forEach((item) => {
        const current = userBestStreaks.get(item.user_id) || 0;
        if (item.current_streak > current) {
          userBestStreaks.set(item.user_id, item.current_streak);
        }
      });

      const rankedUsers = Array.from(userBestStreaks.entries())
        .sort((a, b) => b[1] - a[1]);

      const userRank = rankedUsers.findIndex(([userId]) => userId === session?.user.id);

      setGlobalRank(userRank >= 0 ? userRank + 1 : null);
    } catch (error) {
      console.error('Error loading global rank:', error);
    }
  };

  const loadTopStreaks = async () => {
    try {
      const { data: socialNetwork, error: socialError } = await supabase.rpc('get_social_network_ids', {
        p_user_id: session?.user.id,
      });

      if (socialError) {
        console.log('RPC function not available, using fallback query');

        const { data: following } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', session?.user.id);

        const { data: followers } = await supabase
          .from('follows')
          .select('follower_id')
          .eq('following_id', session?.user.id);

        const networkIds = new Set<string>([session?.user.id || '']);
        following?.forEach((f) => networkIds.add(f.following_id));
        followers?.forEach((f) => networkIds.add(f.follower_id));

        const { data: equipment, error: equipError } = await supabase
          .from('equipment')
          .select('id, name, current_streak, user_id')
          .in('user_id', Array.from(networkIds))
          .gt('current_streak', 0)
          .order('current_streak', { ascending: false });

        if (equipError) throw equipError;

        const userBestEquipment = new Map<string, any>();
        equipment?.forEach((item: any) => {
          const current = userBestEquipment.get(item.user_id);
          if (!current || item.current_streak > current.current_streak) {
            userBestEquipment.set(item.user_id, item);
          }
        });

        const userIds = Array.from(userBestEquipment.keys());
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .in('id', userIds);

        const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);

        const leaderboard: LeaderboardEntry[] = Array.from(userBestEquipment.values())
          .sort((a, b) => b.current_streak - a.current_streak)
          .slice(0, 5)
          .map((item, index) => {
            const profile = profileMap.get(item.user_id);
            return {
              user_id: item.user_id,
              username: profile?.username || 'Unknown',
              display_name: profile?.display_name || 'Unknown',
              avatar_url: profile?.avatar_url || null,
              equipment_name: item.name,
              best_streak: item.current_streak,
              rank: index + 1,
            };
          });

        setTopStreaks(leaderboard);
      }
    } catch (error) {
      console.error('Error loading top streaks:', error);
    }
  };

  const loadUnreadNotifications = async () => {
    if (!session?.user.id) return;

    const { count } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', session.user.id)
      .eq('read', false);

    setUnreadNotifications(count || 0);
  };

  const navigateToProfile = (userId: string) => {
    if (userId === session?.user.id) {
      router.push('/(tabs)/profile');
    } else {
      router.push(`/profile/${userId}`);
    }
  };

  const testPushNotification = async () => {
    if (Platform.OS === 'web') {
      if (!('Notification' in window)) {
        setNotificationStatus('Notifications not supported in this browser');
        setTimeout(() => setNotificationStatus(''), 3000);
        return;
      }

      try {
        const permission = await Notification.requestPermission();

        if (permission === 'granted') {
          new Notification('Test Notification', {
            body: 'This is a test push notification!',
            icon: '/favicon.png',
            tag: 'test-notification',
          });
          setNotificationStatus('Notification sent successfully!');
          setTimeout(() => setNotificationStatus(''), 3000);
        } else if (permission === 'denied') {
          setNotificationStatus('Notification permission denied');
          setTimeout(() => setNotificationStatus(''), 3000);
        } else {
          setNotificationStatus('Notification permission dismissed');
          setTimeout(() => setNotificationStatus(''), 3000);
        }
      } catch (error) {
        setNotificationStatus('Error: ' + (error as Error).message);
        setTimeout(() => setNotificationStatus(''), 3000);
      }
    } else {
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Test Notification',
            body: 'This is a test push notification!',
            sound: true,
          },
          trigger: null,
        });
        setNotificationStatus('Notification sent successfully!');
        setTimeout(() => setNotificationStatus(''), 3000);
      } catch (error) {
        setNotificationStatus('Error: ' + (error as Error).message);
        setTimeout(() => setNotificationStatus(''), 3000);
      }
    }
  };

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7C3AED" />
        }
      >
        <View style={styles.content}>
          <View style={styles.greetingCard}>
            <Text style={styles.greetingTime}>{greeting}</Text>
            <Text style={styles.greetingName}>{profile?.display_name || 'Loading...'}</Text>
          </View>

          <View style={styles.quickActionsGrid}>
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => router.push('/community')}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#3B82F6' }]}>
                <Users size={28} color="#FFFFFF" strokeWidth={2} />
              </View>
              <Text style={styles.quickActionTitle}>Community</Text>
              <Text style={styles.quickActionSubtitle}>See posts from friends</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => router.push('/equipment')}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#10B981' }]}>
                <Headphones size={28} color="#FFFFFF" strokeWidth={2} />
              </View>
              <Text style={styles.quickActionTitle}>Equipment</Text>
              <Text style={styles.quickActionSubtitle}>Manage your gear</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => router.push('/calendar')}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#8B5CF6' }]}>
                <CalendarIcon size={28} color="#FFFFFF" strokeWidth={2} />
              </View>
              <Text style={styles.quickActionTitle}>Calendar</Text>
              <Text style={styles.quickActionSubtitle}>Schedule events</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => router.push('/notifications')}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: '#F59E0B' }]}>
                <Bell size={28} color="#FFFFFF" strokeWidth={2} />
                {unreadNotifications > 0 && (
                  <View style={styles.notificationBadge}>
                    <Text style={styles.notificationBadgeText}>
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.notificationCount}>{unreadNotifications}</Text>
              <Text style={styles.quickActionTitle}>Notifications</Text>
              <Text style={styles.quickActionSubtitle}>Check updates</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.testNotificationButton} onPress={testPushNotification}>
            <Bell size={18} color="#FFFFFF" strokeWidth={2} />
            <Text style={styles.testNotificationText}>Test Push Notification</Text>
          </TouchableOpacity>

          {notificationStatus ? (
            <View style={styles.notificationStatusContainer}>
              <Text style={styles.notificationStatusText}>{notificationStatus}</Text>
            </View>
          ) : null}

          {bestStreakEquipment && (
            <View style={styles.streakCard}>
              <View style={styles.streakHeader}>
                <Flame size={24} color="#F59E0B" strokeWidth={2} />
                <Text style={styles.streakTitle}>Your Best Streak</Text>
              </View>
              <View style={styles.streakContent}>
                <View style={styles.streakItem}>
                  <Text style={styles.streakEquipment}>{bestStreakEquipment.name}</Text>
                  <View style={styles.streakRow}>
                    <Text style={styles.streakLabel}>Current: {bestStreakEquipment.current_streak} days</Text>
                  </View>
                </View>
                <View style={styles.streakBadge}>
                  <Flame size={32} color="#F59E0B" strokeWidth={2} />
                  <Text style={styles.streakNumber}>{bestStreakEquipment.best_streak}</Text>
                  <Text style={styles.streakBadgeLabel}>best streak</Text>
                </View>
              </View>
            </View>
          )}

          {globalRank !== null && (
            <View style={styles.rankCard}>
              <View style={styles.rankHeader}>
                <TrendingUp size={20} color="#3B82F6" strokeWidth={2} />
                <Text style={styles.rankTitle}>Your Global Rank</Text>
              </View>
              <View style={styles.rankContent}>
                <Crown size={40} color="#FFD700" strokeWidth={2} fill="#FFD700" />
                <Text style={styles.rankNumber}>#{globalRank}</Text>
                <Text style={styles.rankSubtext}>out of {totalUsers} users</Text>
              </View>
            </View>
          )}

          {topStreaks.length > 0 && (
            <View style={styles.leaderboardCard}>
              <View style={styles.leaderboardHeader}>
                <Users size={24} color="#7C3AED" strokeWidth={2} />
                <Text style={styles.leaderboardTitle}>Top Streaks</Text>
              </View>
              <View style={styles.leaderboardContent}>
                {topStreaks.map((entry) => (
                  <TouchableOpacity
                    key={entry.user_id}
                    style={styles.leaderboardItem}
                    onPress={() => navigateToProfile(entry.user_id)}
                  >
                    <View style={styles.leaderboardLeft}>
                      <Text style={styles.leaderboardRank}>#{entry.rank}</Text>
                      {entry.avatar_url ? (
                        <Image source={{ uri: entry.avatar_url }} style={styles.leaderboardAvatar} />
                      ) : (
                        <View style={styles.leaderboardAvatarPlaceholder}>
                          <Text style={styles.leaderboardAvatarText}>
                            {entry.display_name?.charAt(0)?.toUpperCase() || '?'}
                          </Text>
                        </View>
                      )}
                      <View style={styles.leaderboardInfo}>
                        <Text style={styles.leaderboardName}>{entry.display_name}</Text>
                        <Text style={styles.leaderboardEquipment}>{entry.equipment_name}</Text>
                      </View>
                    </View>
                    <View style={styles.leaderboardRight}>
                      <Flame size={20} color="#F59E0B" strokeWidth={2} />
                      <Text style={styles.leaderboardStreak}>{entry.best_streak}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {!bestStreakEquipment && (
            <View style={styles.emptyCard}>
              <Flame size={48} color="#6B7280" strokeWidth={2} />
              <Text style={styles.emptyText}>No equipment yet</Text>
              <Text style={styles.emptySubtext}>Add equipment to start tracking your streaks!</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingTop: 60,
    gap: 16,
  },
  greetingCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#374151',
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  quickActionCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#374151',
    width: '48%',
    alignItems: 'center',
    gap: 8,
  },
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderWidth: 2,
    borderColor: '#1F2937',
  },
  notificationBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  quickActionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  quickActionSubtitle: {
    fontSize: 12,
    color: '#9CA3AF',
    textAlign: 'center',
  },
  notificationCount: {
    fontSize: 24,
    fontWeight: '700',
    color: '#F59E0B',
    textAlign: 'center',
  },
  greetingTime: {
    fontSize: 16,
    color: '#9CA3AF',
    marginBottom: 4,
  },
  greetingName: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  streakCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#374151',
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  streakTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  streakContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  streakItem: {
    flex: 1,
  },
  streakEquipment: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakLabel: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  streakBadge: {
    alignItems: 'center',
    backgroundColor: '#111827',
    padding: 16,
    borderRadius: 12,
    minWidth: 100,
  },
  streakNumber: {
    fontSize: 32,
    fontWeight: '700',
    color: '#F59E0B',
    marginTop: 8,
  },
  streakBadgeLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 4,
  },
  rankCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#374151',
  },
  rankHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  rankTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  rankContent: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  rankNumber: {
    fontSize: 56,
    fontWeight: '700',
    color: '#FFD700',
    marginTop: 4,
  },
  rankSubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    marginTop: 4,
  },
  leaderboardCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 20,
  },
  leaderboardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  leaderboardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  leaderboardContent: {
    gap: 12,
  },
  leaderboardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111827',
    padding: 12,
    borderRadius: 12,
  },
  leaderboardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  leaderboardRank: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9CA3AF',
    width: 32,
  },
  leaderboardAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  leaderboardAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaderboardAvatarText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  leaderboardInfo: {
    flex: 1,
  },
  leaderboardName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  leaderboardEquipment: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  leaderboardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  leaderboardStreak: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F59E0B',
  },
  emptyCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#374151',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#9CA3AF',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  testNotificationButton: {
    backgroundColor: '#7C3AED',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    marginBottom: 8,
  },
  testNotificationText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  notificationStatusContainer: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  notificationStatusText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#FFFFFF',
    textAlign: 'center',
  },
});
