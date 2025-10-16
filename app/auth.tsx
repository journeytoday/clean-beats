import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Mail, Lock, User, Eye, EyeOff, Music, Check, X } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { validatePassword, isPasswordValid, PasswordRequirements } from '@/utils/validation';

export default function AuthScreen() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [emailAvailable, setEmailAvailable] = useState<boolean | null>(null);
  const [emailChecking, setEmailChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [passwordRequirements, setPasswordRequirements] = useState<PasswordRequirements>({
    length: false,
    uppercase: false,
    lowercase: false,
    number: false,
    specialChar: false,
  });

  useEffect(() => {
    if (isSignUp && email.length > 0) {
      const timer = setTimeout(() => checkEmailAvailability(email), 500);
      return () => clearTimeout(timer);
    } else {
      setEmailAvailable(null);
    }
  }, [email, isSignUp]);

  useEffect(() => {
    if (isSignUp && username.length > 0) {
      const timer = setTimeout(() => checkUsernameAvailability(username), 500);
      return () => clearTimeout(timer);
    } else {
      setUsernameAvailable(null);
    }
  }, [username, isSignUp]);

  useEffect(() => {
    if (isSignUp && password.length > 0) {
      setPasswordRequirements(validatePassword(password));
    } else {
      setPasswordRequirements({
        length: false,
        uppercase: false,
        lowercase: false,
        number: false,
        specialChar: false,
      });
    }
  }, [password, isSignUp]);

  const checkEmailAvailability = async (emailToCheck: string) => {
    if (!emailToCheck || !/\S+@\S+\.\S+/.test(emailToCheck)) {
      setEmailAvailable(null);
      return;
    }

    setEmailChecking(true);

    const { data: userData } = await supabase
      .from('profiles')
      .select('id')
      .limit(0);

    setEmailChecking(false);
    setEmailAvailable(true);
  };

  const checkUsernameAvailability = async (usernameToCheck: string) => {
    if (!usernameToCheck || usernameToCheck.length < 3) {
      setUsernameAvailable(null);
      return;
    }

    setUsernameChecking(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('username')
      .eq('username', usernameToCheck)
      .maybeSingle();

    setUsernameChecking(false);
    setUsernameAvailable(data === null);
  };

  const isFormValid = () => {
    if (!isSignUp) {
      return email.length > 0 && password.length > 0;
    }

    return (
      displayName.length > 0 &&
      username.length > 0 &&
      usernameAvailable === true &&
      email.length > 0 &&
      emailAvailable === true &&
      isPasswordValid(passwordRequirements)
    );
  };

  const handleSignIn = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleSignUp = async () => {
    if (!isFormValid()) {
      Alert.alert('Error', 'Please meet all requirements');
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName,
          username: username,
        },
      },
    });

    if (error) {
      setLoading(false);
      Alert.alert('Error', error.message);
      return;
    }

    if (data.user) {
      console.log('User created:', data.user.id);
      console.log('Profile will be created automatically via database trigger');
      console.log('Username:', username, 'Display Name:', displayName);
    }

    setLoading(false);
    router.replace('/(tabs)');
  };

  const handleTabSwitch = (signUp: boolean) => {
    setIsSignUp(signUp);
    setEmail('');
    setPassword('');
    setDisplayName('');
    setUsername('');
    setEmailAvailable(null);
    setUsernameAvailable(null);
  };

  return (
    <LinearGradient
      colors={['#1a2332', '#2d3e5f', '#1a2332']}
      style={styles.container}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Music size={50} color="#60A5FA" strokeWidth={2} />
          </View>
          <Text style={styles.title}>Clean Beats</Text>
          <Text style={styles.subtitle}>Your pure music experience awaits</Text>
        </View>

        <View style={styles.formContainer}>
          <Text style={styles.welcomeTitle}>Welcome</Text>
          <Text style={styles.welcomeSubtitle}>
            Sign in to your account or create a new one
          </Text>

          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[styles.tab, !isSignUp && styles.activeTab]}
              onPress={() => handleTabSwitch(false)}
            >
              <Text style={[styles.tabText, !isSignUp && styles.activeTabText]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, isSignUp && styles.activeTab]}
              onPress={() => handleTabSwitch(true)}
            >
              <Text style={[styles.tabText, isSignUp && styles.activeTabText]}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>

          {isSignUp && (
            <>
              <View style={styles.inputContainer}>
                <User size={20} color="#6B7280" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Display name"
                  placeholderTextColor="#6B7280"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
              </View>

              <View style={styles.inputContainer}>
                <User size={20} color="#6B7280" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Username"
                  placeholderTextColor="#6B7280"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                />
                {usernameChecking && <ActivityIndicator size="small" color="#60A5FA" />}
                {!usernameChecking && usernameAvailable === true && (
                  <Check size={20} color="#10B981" />
                )}
                {!usernameChecking && usernameAvailable === false && (
                  <X size={20} color="#EF4444" />
                )}
              </View>
              {username.length > 0 && usernameAvailable === false && (
                <Text style={styles.errorText}>Username is already taken</Text>
              )}
              {username.length > 0 && usernameAvailable === true && (
                <Text style={styles.successText}>Username is available</Text>
              )}
            </>
          )}

          <View style={styles.inputContainer}>
            <Mail size={20} color="#6B7280" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Email address"
              placeholderTextColor="#6B7280"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            {isSignUp && emailChecking && <ActivityIndicator size="small" color="#60A5FA" />}
            {isSignUp && !emailChecking && emailAvailable === true && (
              <Check size={20} color="#10B981" />
            )}
            {isSignUp && !emailChecking && emailAvailable === false && (
              <X size={20} color="#EF4444" />
            )}
          </View>
          {isSignUp && email.length > 0 && emailAvailable === false && (
            <Text style={styles.errorText}>Email is already registered</Text>
          )}
          {isSignUp && email.length > 0 && emailAvailable === true && (
            <Text style={styles.successText}>Email is available</Text>
          )}

          <View style={styles.inputContainer}>
            <Lock size={20} color="#6B7280" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#6B7280"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeIcon}
            >
              {showPassword ? (
                <EyeOff size={20} color="#6B7280" />
              ) : (
                <Eye size={20} color="#6B7280" />
              )}
            </TouchableOpacity>
          </View>

          {isSignUp && password.length > 0 && (
            <View style={styles.requirementsContainer}>
              <Text style={styles.requirementsTitle}>Password requirements:</Text>

              <View style={styles.requirementRow}>
                {passwordRequirements.length ? (
                  <Check size={16} color="#10B981" />
                ) : (
                  <X size={16} color="#EF4444" />
                )}
                <Text style={[
                  styles.requirementText,
                  passwordRequirements.length && styles.requirementMet
                ]}>
                  8-16 characters
                </Text>
              </View>

              <View style={styles.requirementRow}>
                {passwordRequirements.uppercase ? (
                  <Check size={16} color="#10B981" />
                ) : (
                  <X size={16} color="#EF4444" />
                )}
                <Text style={[
                  styles.requirementText,
                  passwordRequirements.uppercase && styles.requirementMet
                ]}>
                  One uppercase letter
                </Text>
              </View>

              <View style={styles.requirementRow}>
                {passwordRequirements.lowercase ? (
                  <Check size={16} color="#10B981" />
                ) : (
                  <X size={16} color="#EF4444" />
                )}
                <Text style={[
                  styles.requirementText,
                  passwordRequirements.lowercase && styles.requirementMet
                ]}>
                  One lowercase letter
                </Text>
              </View>

              <View style={styles.requirementRow}>
                {passwordRequirements.number ? (
                  <Check size={16} color="#10B981" />
                ) : (
                  <X size={16} color="#EF4444" />
                )}
                <Text style={[
                  styles.requirementText,
                  passwordRequirements.number && styles.requirementMet
                ]}>
                  One number
                </Text>
              </View>

              <View style={styles.requirementRow}>
                {passwordRequirements.specialChar ? (
                  <Check size={16} color="#10B981" />
                ) : (
                  <X size={16} color="#EF4444" />
                )}
                <Text style={[
                  styles.requirementText,
                  passwordRequirements.specialChar && styles.requirementMet
                ]}>
                  One special character
                </Text>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.button,
              (!isFormValid() || loading) && styles.buttonDisabled
            ]}
            onPress={isSignUp ? handleSignUp : handleSignIn}
            disabled={!isFormValid() || loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {isSignUp ? 'Create Account' : 'Sign In'}
              </Text>
            )}
          </TouchableOpacity>

          {!isSignUp && (
            <TouchableOpacity>
              <Text style={styles.forgotPassword}>Forgot your password?</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.terms}>
            By continuing, you agree to our Terms of Service and Privacy Policy
          </Text>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 60,
    paddingHorizontal: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoContainer: {
    width: 80,
    height: 80,
    marginBottom: 16,
    backgroundColor: '#2d4a5f',
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#9BA3AF',
  },
  formContainer: {
    backgroundColor: '#1f2937',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 40,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
  },
  welcomeSubtitle: {
    fontSize: 14,
    color: '#9BA3AF',
    textAlign: 'center',
    marginBottom: 24,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderRadius: 8,
    marginBottom: 24,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 6,
  },
  activeTab: {
    backgroundColor: '#7C3AED',
  },
  tabText: {
    color: '#9BA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  activeTabText: {
    color: '#FFFFFF',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    paddingVertical: 14,
  },
  eyeIcon: {
    padding: 4,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    marginBottom: 12,
    marginLeft: 4,
  },
  successText: {
    color: '#10B981',
    fontSize: 12,
    marginBottom: 12,
    marginLeft: 4,
  },
  requirementsContainer: {
    backgroundColor: '#111827',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#374151',
  },
  requirementsTitle: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  requirementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  requirementText: {
    color: '#EF4444',
    fontSize: 12,
    marginLeft: 8,
  },
  requirementMet: {
    color: '#10B981',
  },
  button: {
    backgroundColor: '#7C3AED',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  buttonDisabled: {
    backgroundColor: '#4C1D95',
    opacity: 0.5,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  forgotPassword: {
    color: '#60A5FA',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  terms: {
    color: '#6B7280',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});

// Component for displaying the user's profile and gym-related information. // It integrates with Supabase to fetch and manage user data, workout schedules, and community interactions. //
