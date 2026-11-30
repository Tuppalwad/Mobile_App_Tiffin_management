/**
 * Login / Sign Up Screen
 * Mobile Number + Password authentication for both Owners and Customers.
 * OTP flow is commented out for future use.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Platform,
  ScrollView,
  Keyboard,
  TouchableOpacity,
} from 'react-native';
import { useDispatch } from 'react-redux';
import { CustomAlert } from "../../components/CustomAlert";
import { UtensilsCrossed, Eye, EyeOff } from 'lucide-react-native';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { COLORS, SIZES, FONTS } from '../../constants/theme';
// import { authApi } from '../../api/authApi'; // Used for future OTP flow
import { loginWithPasswordThunk, registerWithPasswordThunk } from '../../store/slices/authSlice';

export const LoginScreen = () => {
  const dispatch = useDispatch();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const height = e?.endCoordinates?.height || 0;
      setKeyboardHeight(height);
      if (Platform.OS !== 'ios') {
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleSubmit = async () => {
    if (!phone || phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit phone number');
      return;
    }

    if (!password || password.length < 6) {
      CustomAlert.alert('Invalid Password', 'Password must be at least 6 characters long.');
      return;
    }

    if (mode === 'register' && password !== confirmPassword) {
      CustomAlert.alert('Password Mismatch', 'Password and confirm password do not match.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const action =
        mode === 'login'
          ? loginWithPasswordThunk({ phone, password })
          : registerWithPasswordThunk({ phone, password, name: name.trim() });

      const result = await dispatch(action);
      setLoading(false);

      if (result.error) {
        CustomAlert.alert(
          mode === 'login' ? 'Login Failed' : 'Sign Up Failed',
          result.payload || 'Please check your details and try again.'
        );
      }
    } catch (err) {
      setLoading(false);
      CustomAlert.alert('Error', err.message || 'Authentication failed. Please try again.');
    }
  };

  // OTP Flow commented out for future use
  // const handleSendOtp = async () => {
  //   if (!phone || phone.replace(/\D/g, '').length < 10) {
  //     setError('Please enter a valid 10-digit phone number');
  //     return;
  //   }
  //   setError('');
  //   setLoading(true);
  //   try {
  //     const response = await authApi.sendOtp(phone);
  //     setLoading(false);
  //     const receivedOtp = response?.data?.otp || '';
  //     navigation.navigate('Otp', { phone, receivedOtp });
  //   } catch (err) {
  //     setLoading(false);
  //     CustomAlert.alert('Error', err.message || 'Failed to send OTP. Please try again.');
  //   }
  // };

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  };

  const iosBottomPadding = Platform.OS === 'ios' && keyboardHeight > 0 ? Math.max(0, keyboardHeight - 16) : 0;

  return (
    <View style={[styles.safeArea, iosBottomPadding > 0 && { paddingBottom: iosBottomPadding }]}>
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scrollContent,
          keyboardHeight > 0 && styles.scrollContentKeyboardOpen,
          Platform.OS !== 'ios' && keyboardHeight > 0 && { paddingBottom: keyboardHeight + 36 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: '#FFF3E0', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <UtensilsCrossed size={42} color={COLORS.primary} />
          </View>
          <Text style={styles.title}>Homemade Tiffin</Text>
          <Text style={styles.subtitle}>Ghar jaisa swad, har roz apke paas</Text>
        </View>

        <View style={styles.card}>
          {/* Mode Toggle: Login vs Sign Up */}
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'login' && styles.modeBtnActive]}
              onPress={() => {
                setMode('login');
                setError('');
              }}
            >
              <Text style={[styles.modeText, mode === 'login' && styles.modeTextActive]}>
                Login
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, mode === 'register' && styles.modeBtnActive]}
              onPress={() => {
                setMode('register');
                setError('');
              }}
            >
              <Text style={[styles.modeText, mode === 'register' && styles.modeTextActive]}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.cardTitle}>
            {mode === 'login' ? 'Welcome Back' : 'Create Account'}
          </Text>
          <Text style={styles.cardSubtitle}>
            {mode === 'login'
              ? 'Enter your mobile number and password to continue'
              : 'Register with your mobile number and set a password'}
          </Text>

          <Input
            label="Mobile Number"
            placeholder="Enter 10-digit mobile number"
            prefix="+91"
            value={phone}
            onChangeText={(text) => {
              setPhone(text.replace(/[^0-9]/g, '').slice(0, 10));
              if (error) setError('');
            }}
            onFocus={() => {
              if (Platform.OS !== 'ios') {
                setTimeout(() => {
                  scrollViewRef.current?.scrollToEnd({ animated: true });
                }, 150);
              }
            }}
            keyboardType="phone-pad"
            maxLength={10}
            error={error}
          />

          {mode === 'register' && (
            <Input
              label="Full Name (Optional)"
              placeholder="Enter your name"
              value={name}
              onChangeText={setName}
              onFocus={scrollToBottom}
            />
          )}

          <Input
            label="Password"
            placeholder="Minimum 6 characters"
            value={password}
            onChangeText={setPassword}
            onFocus={scrollToBottom}
            secureTextEntry={!showPassword}
            suffix={
              <TouchableOpacity onPress={() => setShowPassword((prev) => !prev)}>
                {showPassword ? (
                  <EyeOff size={18} color={COLORS.textSecondary} />
                ) : (
                  <Eye size={18} color={COLORS.textSecondary} />
                )}
              </TouchableOpacity>
            }
          />

          {mode === 'register' && (
            <Input
              label="Confirm Password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              onFocus={scrollToBottom}
              secureTextEntry={!showPassword}
            />
          )}

          <Button
            title={mode === 'login' ? 'Login' : 'Create Account'}
            onPress={handleSubmit}
            loading={loading}
            style={styles.button}
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    justifyContent: 'center',
    flexGrow: 1,
  },
  scrollContentKeyboardOpen: {
    justifyContent: 'flex-start',
    paddingTop: 28,
    paddingBottom: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logo: {
    fontSize: 64,
    marginBottom: 8,
  },
  title: {
    ...FONTS.h1,
    color: COLORS.primary,
  },
  subtitle: {
    ...FONTS.subtitle,
    marginTop: 4,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.radiusLg,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: SIZES.radiusMd,
    padding: 4,
    marginBottom: 18,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: SIZES.radiusSm,
  },
  modeBtnActive: {
    backgroundColor: COLORS.primary,
  },
  modeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeTextActive: {
    color: '#FFF',
  },
  cardTitle: {
    ...FONTS.h2,
    marginBottom: 6,
  },
  cardSubtitle: {
    ...FONTS.subtitle,
    marginBottom: 20,
  },
  button: {
    marginTop: 10,
  },
});

export default LoginScreen;
