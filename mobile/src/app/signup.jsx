import React, { useMemo, useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { authErrorMessage, clearSignupRole, ensureUserProfile, setSignupInterests, setSignupRole } from '../lib/api';
import { INTERESTS } from '../lib/catalog';
import { Screen, Field, Button, Notice, Brand } from '../components/ui';
import { Text } from '../components/Type';
import { useColors } from '../context/ThemeContext';
import { radius, shadow } from '../theme';

const ROLES = [
  { key: 'attendee', title: 'Event goer', text: 'Find events and reserve spots', icon: 'party-popper-outline' },
  { key: 'organizer', title: 'Event organizer', text: 'Host events after verification', icon: 'megaphone-outline' },
];

export default function SignupPage() {
  const router = useRouter();
  const colors = useColors();
  const params = useLocalSearchParams();
  // Where to go after sign-up (for example, back to an event page).
  const rawRedirect = typeof params.redirect === 'string' ? params.redirect : '';
  const redirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '';
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', confirm: '' });
  const [role, setRole] = useState('attendee');
  const [interests, setInterests] = useState([]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));
  const toggleInterest = (name) =>
    setInterests((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]));

  const handleSignup = async () => {
    setError('');
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const email = form.email.trim();
    if (!firstName) return setError('First name is required.');
    if (!lastName) return setError('Last name is required.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.');
    if (form.password.length < 6) return setError('Password must be at least 6 characters.');
    if (form.password !== form.confirm) return setError('Passwords do not match.');
    if (interests.length < 3) return setError('Pick at least 3 interests and hobbies so we can tune your feed.');

    setLoading(true);
    setSignupRole(role);
    setSignupInterests(interests);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, form.password);
      const displayName = `${firstName} ${lastName}`;
      await updateProfile(cred.user, { displayName });
      await ensureUserProfile(cred.user, role);
      if (role === 'organizer') {
        router.replace('/organizer-verify');
      } else {
        router.replace(redirect || '/home');
      }
    } catch (e) {
      if (String(e?.code || '').startsWith('auth/')) {
        clearSignupRole();
        setError(authErrorMessage(e));
      } else {
        setError('Your account was created, but we could not save your profile. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <View style={{ marginTop: 12, marginBottom: 20 }}>
        <Brand />
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>Join EventPadi and never miss out.</Text>
      </View>

      <Notice type="error" message={error} onClose={() => setError('')} />

      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Field label="First name" placeholder="Ada" value={form.firstName} onChangeText={set('firstName')} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Last name" placeholder="Okafor" value={form.lastName} onChangeText={set('lastName')} />
        </View>
      </View>

      <Text style={styles.roleLabel}>How will you use EventPadi?</Text>
      <View style={{ flexDirection: 'row', marginBottom: 6 }}>
        {ROLES.map((r) => {
          const active = role === r.key;
          return (
            <TouchableOpacity
              key={r.key}
              activeOpacity={0.85}
              onPress={() => setRole(r.key)}
              style={[styles.roleCard, active && styles.roleCardActive, r.key === 'attendee' && { marginRight: 10 }]}
            >
              <Ionicons name={r.icon} size={20} color={active ? colors.primary : colors.muted} />
              <Text style={[styles.roleTitle, active && { color: colors.primary }]}>{r.title}</Text>
              <Text style={styles.roleText}>{r.text}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {role === 'organizer' ? (
        <Text style={styles.roleHint}>
          Next, you will verify your identity and tell us about your event. After approval you can create events, and each event is reviewed before it is published.
        </Text>
      ) : null}

      <View style={styles.interestHead}>
        <Text style={styles.roleLabel}>Your interests and hobbies</Text>
        <Text style={styles.interestCount}>{interests.length} selected</Text>
      </View>
      <Text style={styles.interestHint}>
        Pick at least 3. We fill your feed with events that match your picks. You can still browse all other events.
      </Text>
      <View style={styles.interestWrap}>
        {INTERESTS.map((item) => {
          const active = interests.includes(item.name);
          return (
            <TouchableOpacity
              key={item.name}
              activeOpacity={0.85}
              onPress={() => toggleInterest(item.name)}
              style={[styles.interestChip, active && styles.interestChipActive]}
            >
              <Ionicons name={item.icon} size={14} color={active ? '#fff' : colors.primary} />
              <Text style={[styles.interestText, active && { color: '#fff' }]}>{item.name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Field
        label="Email address"
        icon="mail-outline"
        placeholder="you@example.com"
        value={form.email}
        onChangeText={set('email')}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <Field
        label="Password"
        icon="lock-closed-outline"
        placeholder="At least 6 characters"
        value={form.password}
        onChangeText={set('password')}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
      />
      <Field
        label="Confirm password"
        icon="lock-closed-outline"
        placeholder="Type your password again"
        value={form.confirm}
        onChangeText={set('confirm')}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
      />
      <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8} style={{ marginBottom: 16 }}>
        <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>
          {showPassword ? 'Hide passwords' : 'Show passwords'}
        </Text>
      </TouchableOpacity>

      <Button title="Create account" onPress={handleSignup} loading={loading} />
      <Button title="Back" variant="outline" onPress={() => router.replace('/')} style={{ marginTop: 10 }} />

      <View style={styles.footer}>
        <Text style={{ color: colors.muted }}>Already have an account? </Text>
        <TouchableOpacity onPress={() => router.replace('/login')} hitSlop={8}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Sign in</Text>
        </TouchableOpacity>
      </View>
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    title: { fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 20 },
    subtitle: { fontSize: 14, color: colors.muted, marginTop: 4 },
    footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
    roleLabel: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 8 },
    roleCard: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      ...shadow,
    },
    roleCardActive: { borderColor: colors.primary, backgroundColor: colors.soft },
    roleTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginTop: 8 },
    roleText: { fontSize: 11, color: colors.muted, marginTop: 3, lineHeight: 15 },
    roleHint: { fontSize: 12, color: colors.muted, lineHeight: 17, marginBottom: 14 },
    interestHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
    interestCount: { fontSize: 12, fontWeight: '700', color: colors.primary },
    interestHint: { fontSize: 12, color: colors.muted, lineHeight: 17, marginTop: 2, marginBottom: 10 },
    interestWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 },
    interestChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginRight: 8,
      marginBottom: 8,
    },
    interestChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    interestText: { fontSize: 12, fontWeight: '600', color: colors.text, marginLeft: 5 },
  });
