import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Text } from '../components/Type';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { authErrorMessage } from '../lib/api';
import { Screen, Field, Button, Notice, Brand } from '../components/ui';
import { useColors } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams();
  // Where to go after sign-in (for example, back to an event page).
  const rawRedirect = typeof params.redirect === 'string' ? params.redirect : '';
  const redirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '';
  const target = redirect || '/home';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // A signed-in user who opens this page goes on to the target page.
  useEffect(() => {
    if (user) router.replace(target);
  }, [user, router, target]);

  const handleLogin = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) return setError('Email is required.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (!password) return setError('Password is required.');

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace(target);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setError('');
    setNotice('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      return setError('Enter your email above first, then tap "Forgot password".');
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset email sent. Check your inbox.');
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <View style={{ marginTop: 12, marginBottom: 24 }}>
        <Brand />
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to find your next event.</Text>
      </View>

      <Notice type="error" message={error} onClose={() => setError('')} />
      <Notice type="success" message={notice} onClose={() => setNotice('')} />

      <Field
        label="Email address"
        icon="mail-outline"
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field
        label="Password"
        icon="lock-closed-outline"
        placeholder="Enter your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
          <Text style={styles.link}>{showPassword ? 'Hide password' : 'Show password'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleReset} hitSlop={8}>
          <Text style={styles.link}>Forgot password?</Text>
        </TouchableOpacity>
      </View>

      <Button title="Sign in" onPress={handleLogin} loading={loading} />
      <Button
        title="Back"
        variant="outline"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={{ marginTop: 10 }}
      />

      <View style={styles.footer}>
        <Text style={{ color: colors.muted }}>New to EventPadi? </Text>
        <TouchableOpacity
          onPress={() => router.replace(redirect ? { pathname: '/signup', params: { redirect } } : '/signup')}
          hitSlop={8}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Create an account</Text>
        </TouchableOpacity>
      </View>
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 20 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 4 },
  link: { color: colors.primary, fontWeight: '600', fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
});
