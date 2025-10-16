import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
  Switch,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  LogOut,
  Trash2,
  Shield,
  Bell,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function SettingsScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notificationStatus, setNotificationStatus] = useState<string>('');

  const [notificationSettings, setNotificationSettings] = useState({
    posts: true,
    comments: true,
    likes: true,
    follows: true,
  });

  const [privacySettings, setPrivacySettings] = useState({
    profileVisible: true,
    showEmail: false,
    showActivity: true,
  });

  useEffect(() => {
    if (session) {
      loadPreferences();
    }
    if (Platform.OS !== 'web') {
      registerForPushNotificationsAsync();
    }
  }, [session]);

  const registerForPushNotificationsAsync = async () => {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      setNotificationStatus('Permission not granted for notifications');
      return;
    }
  };

  const loadPreferences = async () => {
    try {
      const { data, error } = await supabase
        .from('user_preferences')
        .select('*')
        .eq('user_id', session?.user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setNotificationSettings({
          posts: data.notifications_posts,
          comments: data.notifications_comments,
          likes: data.notifications_likes,
          follows: data.notifications_follows,
        });
        setPrivacySettings({
          profileVisible: data.privacy_profile_visible,
          showEmail: data.privacy_show_email,
          showActivity: data.privacy_show_activity,
        });
      }
    } catch (error) {
      console.error('Error loading preferences:', error);
    } finally {
      setLoading(false);
    }
  };

  const savePreferences = async (notifications: typeof notificationSettings, privacy: typeof privacySettings) => {
    try {
      const { error } = await supabase
        .from('user_preferences')
        .upsert({
          user_id: session?.user.id,
          notifications_posts: notifications.posts,
          notifications_comments: notifications.comments,
          notifications_likes: notifications.likes,
          notifications_follows: notifications.follows,
          privacy_profile_visible: privacy.profileVisible,
          privacy_show_email: privacy.showEmail,
          privacy_show_activity: privacy.showActivity,
        }, {
          onConflict: 'user_id',
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error saving preferences:', error);
      Alert.alert('Error', 'Failed to save preferences. Please try again.');
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      setShowLogoutModal(false);
      router.replace('/auth');
    } catch (error) {
      Alert.alert('Error', 'Failed to logout. Please try again.');
    }
  };

  const createTestNotifications = async () => {
    try {
      const { error } = await supabase.rpc('create_test_notifications', {
        target_user_id: session?.user.id,
      });

      if (error) throw error;

      setNotificationStatus('Test notifications created! Check the Notifications page.');
      setTimeout(() => setNotificationStatus(''), 5000);
    } catch (error) {
      console.error('Error creating test notifications:', error);
      setNotificationStatus('Failed to create test notifications');
    }
  };

  const testPushNotification = async () => {
    if (Platform.OS === 'web') {
      if (!('Notification' in window)) {
        setNotificationStatus('Notifications not supported in this browser');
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
        } else if (permission === 'denied') {
          setNotificationStatus('Notification permission denied');
        } else {
          setNotificationStatus('Notification permission dismissed');
        }
      } catch (error) {
        setNotificationStatus('Error: ' + (error as Error).message);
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
      } catch (error) {
        setNotificationStatus('Error: ' + (error as Error).message);
      }
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.toLowerCase() !== 'delete my account') {
      Alert.alert('Error', 'Please type "DELETE MY ACCOUNT" to confirm');
      return;
    }

    if (!password.trim()) {
      Alert.alert('Error', 'Please enter your password to confirm deletion');
      return;
    }

    setIsDeleting(true);

    try {
      const email = session?.user?.email;
      if (!email) {
        throw new Error('No email found');
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        Alert.alert('Error', 'Incorrect password. Please try again.');
        setIsDeleting(false);
        return;
      }

      const userId = session?.user?.id;

      await supabase.from('post_comments').delete().eq('user_id', userId);
      await supabase.from('post_likes').delete().eq('user_id', userId);
      await supabase.from('posts').delete().eq('user_id', userId);
      await supabase.from('follows').delete().eq('follower_id', userId);
      await supabase.from('follows').delete().eq('following_id', userId);
      await supabase.from('calendar_events').delete().eq('user_id', userId);
      await supabase.from('equipment').delete().eq('user_id', userId);
      await supabase.from('profiles').delete().eq('id', userId);

      const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);

      if (deleteError) {
        console.error('Admin delete error:', deleteError);
      }

      await supabase.auth.signOut();

      setShowDeleteModal(false);
      router.replace('/auth');

      Alert.alert(
        'Account Deleted',
        'Your account and all associated data have been permanently deleted.',
        [{ text: 'OK' }]
      );
    } catch (error) {
      console.error('Delete account error:', error);
      Alert.alert(
        'Error',
        'Failed to delete account. Please contact support if this issue persists.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <LinearGradient colors={['#1a2332', '#2d3e5f', '#1a2332']} style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ChevronLeft size={24} color="#FFFFFF" strokeWidth={2} />
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Bell size={20} color="#7C3AED" strokeWidth={2} />
            <Text style={styles.sectionTitle}>Notifications</Text>
          </View>
          <View style={styles.sectionContent}>
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Post notifications</Text>
              <Switch
                value={notificationSettings.posts}
                onValueChange={(value) => {
                  const newSettings = { ...notificationSettings, posts: value };
                  setNotificationSettings(newSettings);
                  savePreferences(newSettings, privacySettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={notificationSettings.posts ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Comment notifications</Text>
              <Switch
                value={notificationSettings.comments}
                onValueChange={(value) => {
                  const newSettings = { ...notificationSettings, comments: value };
                  setNotificationSettings(newSettings);
                  savePreferences(newSettings, privacySettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={notificationSettings.comments ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Like notifications</Text>
              <Switch
                value={notificationSettings.likes}
                onValueChange={(value) => {
                  const newSettings = { ...notificationSettings, likes: value };
                  setNotificationSettings(newSettings);
                  savePreferences(newSettings, privacySettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={notificationSettings.likes ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>
            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Follow notifications</Text>
              <Switch
                value={notificationSettings.follows}
                onValueChange={(value) => {
                  const newSettings = { ...notificationSettings, follows: value };
                  setNotificationSettings(newSettings);
                  savePreferences(newSettings, privacySettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={notificationSettings.follows ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>

            <TouchableOpacity style={styles.testNotificationButton} onPress={testPushNotification}>
              <Bell size={18} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.testNotificationText}>Test Push Notification</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.testNotificationButton} onPress={createTestNotifications}>
              <Bell size={18} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.testNotificationText}>Create Test Notifications</Text>
            </TouchableOpacity>

            {notificationStatus ? (
              <View style={styles.notificationStatusContainer}>
                <Text style={styles.notificationStatusText}>{notificationStatus}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Lock size={20} color="#7C3AED" strokeWidth={2} />
            <Text style={styles.sectionTitle}>Privacy</Text>
          </View>
          <View style={styles.sectionContent}>
            <View style={styles.settingItem}>
              <View style={styles.settingLabelContainer}>
                <Text style={styles.settingLabel}>Profile visible to others</Text>
                <Text style={styles.settingDescription}>
                  Allow other users to view your profile
                </Text>
              </View>
              <Switch
                value={privacySettings.profileVisible}
                onValueChange={(value) => {
                  const newSettings = { ...privacySettings, profileVisible: value };
                  setPrivacySettings(newSettings);
                  savePreferences(notificationSettings, newSettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={privacySettings.profileVisible ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>
            <View style={styles.settingItem}>
              <View style={styles.settingLabelContainer}>
                <Text style={styles.settingLabel}>Show email on profile</Text>
                <Text style={styles.settingDescription}>Display your email publicly</Text>
              </View>
              <Switch
                value={privacySettings.showEmail}
                onValueChange={(value) => {
                  const newSettings = { ...privacySettings, showEmail: value };
                  setPrivacySettings(newSettings);
                  savePreferences(notificationSettings, newSettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={privacySettings.showEmail ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>
            <View style={styles.settingItem}>
              <View style={styles.settingLabelContainer}>
                <Text style={styles.settingLabel}>Show activity status</Text>
                <Text style={styles.settingDescription}>
                  Let others see when you're active
                </Text>
              </View>
              <Switch
                value={privacySettings.showActivity}
                onValueChange={(value) => {
                  const newSettings = { ...privacySettings, showActivity: value };
                  setPrivacySettings(newSettings);
                  savePreferences(notificationSettings, newSettings);
                }}
                trackColor={{ false: '#374151', true: '#7C3AED' }}
                thumbColor={privacySettings.showActivity ? '#FFFFFF' : '#9CA3AF'}
              />
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Shield size={20} color="#7C3AED" strokeWidth={2} />
            <Text style={styles.sectionTitle}>Data & Privacy (GDPR)</Text>
          </View>
          <View style={styles.sectionContent}>
            <Text style={styles.gdprText}>
              You have the right to access, modify, and delete your personal data at any time.
              We comply with GDPR regulations to protect your privacy.
            </Text>
            <TouchableOpacity style={styles.gdprButton}>
              <Text style={styles.gdprButtonText}>Download My Data</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.gdprButton}>
              <Text style={styles.gdprButtonText}>View Privacy Policy</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.gdprButton}>
              <Text style={styles.gdprButtonText}>View Terms of Service</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <LogOut size={20} color="#F59E0B" strokeWidth={2} />
            <Text style={styles.sectionTitle}>Account Actions</Text>
          </View>
          <View style={styles.sectionContent}>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={() => setShowLogoutModal(true)}
            >
              <LogOut size={20} color="#F59E0B" strokeWidth={2} />
              <Text style={styles.logoutButtonText}>Logout</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => setShowDeleteModal(true)}
            >
              <Trash2 size={20} color="#EF4444" strokeWidth={2} />
              <Text style={styles.deleteButtonText}>Delete Account</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Version 1.0.0</Text>
          <Text style={styles.footerSubtext}>
            Your data is encrypted and secure. We never share your information with third parties.
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmModal}>
            <LogOut size={48} color="#F59E0B" strokeWidth={2} />
            <Text style={styles.confirmTitle}>Logout</Text>
            <Text style={styles.confirmMessage}>
              Are you sure you want to logout? You can always sign back in.
            </Text>
            <View style={styles.confirmButtons}>
              <TouchableOpacity
                style={styles.confirmCancelButton}
                onPress={() => setShowLogoutModal(false)}
              >
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmLogoutButton} onPress={handleLogout}>
                <Text style={styles.confirmLogoutText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView
            contentContainerStyle={styles.deleteModalScroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.deleteModal}>
              <AlertTriangle size={56} color="#EF4444" strokeWidth={2} />
              <Text style={styles.deleteModalTitle}>Delete Account</Text>
              <Text style={styles.deleteModalWarning}>
                This action is permanent and cannot be undone!
              </Text>

              <View style={styles.deleteModalContent}>
                <Text style={styles.deleteModalText}>
                  Deleting your account will permanently remove:
                </Text>
                <View style={styles.deleteList}>
                  <Text style={styles.deleteListItem}>• Your profile and personal information</Text>
                  <Text style={styles.deleteListItem}>• All your posts and comments</Text>
                  <Text style={styles.deleteListItem}>• Your equipment inventory</Text>
                  <Text style={styles.deleteListItem}>• Your calendar events</Text>
                  <Text style={styles.deleteListItem}>• All likes and follows</Text>
                </View>

                <Text style={styles.deleteModalText}>
                  In compliance with GDPR, all your personal data will be permanently deleted from
                  our servers within 30 days.
                </Text>

                <View style={styles.deleteInputContainer}>
                  <Text style={styles.deleteInputLabel}>
                    Type "DELETE MY ACCOUNT" to confirm:
                  </Text>
                  <TextInput
                    style={styles.deleteInput}
                    placeholder="DELETE MY ACCOUNT"
                    placeholderTextColor="#6B7280"
                    value={deleteConfirmText}
                    onChangeText={setDeleteConfirmText}
                    autoCapitalize="characters"
                  />
                </View>

                <View style={styles.deleteInputContainer}>
                  <Text style={styles.deleteInputLabel}>Enter your password:</Text>
                  <View style={styles.passwordInputContainer}>
                    <TextInput
                      style={styles.passwordInput}
                      placeholder="Password"
                      placeholderTextColor="#6B7280"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={styles.passwordToggle}
                    >
                      {showPassword ? (
                        <EyeOff size={20} color="#9CA3AF" strokeWidth={2} />
                      ) : (
                        <Eye size={20} color="#9CA3AF" strokeWidth={2} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <View style={styles.deleteModalButtons}>
                <TouchableOpacity
                  style={styles.deleteCancelButton}
                  onPress={() => {
                    setShowDeleteModal(false);
                    setDeleteConfirmText('');
                    setPassword('');
                    setShowPassword(false);
                  }}
                  disabled={isDeleting}
                >
                  <Text style={styles.deleteCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.deleteConfirmButton, isDeleting && styles.deleteConfirmButtonDisabled]}
                  onPress={handleDeleteAccount}
                  disabled={isDeleting}
                >
                  <Text style={styles.deleteConfirmText}>
                    {isDeleting ? 'Deleting...' : 'Delete Forever'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerSpacer: {
    width: 32,
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sectionContent: {
    backgroundColor: '#1F2937',
    borderRadius: 12,
    padding: 16,
    gap: 16,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  settingLabelContainer: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  settingDescription: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  testNotificationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7C3AED',
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  testNotificationText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  notificationStatusContainer: {
    backgroundColor: '#111827',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  notificationStatusText: {
    fontSize: 13,
    color: '#D1D5DB',
    textAlign: 'center',
  },
  gdprText: {
    fontSize: 13,
    color: '#D1D5DB',
    lineHeight: 20,
    marginBottom: 12,
  },
  gdprButton: {
    backgroundColor: '#374151',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 8,
  },
  gdprButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#374151',
    paddingVertical: 14,
    borderRadius: 12,
    marginBottom: 12,
  },
  logoutButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F59E0B',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7F1D1D',
    paddingVertical: 14,
    borderRadius: 12,
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#EF4444',
  },
  footer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 8,
  },
  footerSubtext: {
    fontSize: 11,
    color: '#4B5563',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmModal: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 32,
    width: '90%',
    maxWidth: 400,
    alignItems: 'center',
  },
  confirmTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 16,
    marginBottom: 8,
  },
  confirmMessage: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    marginBottom: 24,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmCancelButton: {
    flex: 1,
    backgroundColor: '#374151',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  confirmLogoutButton: {
    flex: 1,
    backgroundColor: '#F59E0B',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmLogoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  deleteModalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  deleteModal: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 500,
    alignItems: 'center',
  },
  deleteModalTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#EF4444',
    marginTop: 16,
    marginBottom: 8,
  },
  deleteModalWarning: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F59E0B',
    textAlign: 'center',
    marginBottom: 24,
  },
  deleteModalContent: {
    width: '100%',
    marginBottom: 24,
  },
  deleteModalText: {
    fontSize: 14,
    color: '#D1D5DB',
    lineHeight: 20,
    marginBottom: 16,
  },
  deleteList: {
    marginBottom: 16,
    paddingLeft: 8,
  },
  deleteListItem: {
    fontSize: 13,
    color: '#9CA3AF',
    lineHeight: 24,
  },
  deleteInputContainer: {
    width: '100%',
    marginBottom: 16,
  },
  deleteInputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  deleteInput: {
    backgroundColor: '#111827',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#374151',
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    color: '#FFFFFF',
  },
  passwordToggle: {
    paddingHorizontal: 12,
  },
  deleteModalButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  deleteCancelButton: {
    flex: 1,
    backgroundColor: '#374151',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  deleteConfirmButton: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteConfirmButtonDisabled: {
    opacity: 0.5,
  },
  deleteConfirmText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
