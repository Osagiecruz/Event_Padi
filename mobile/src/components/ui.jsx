import React, { useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Image,
} from 'react-native';
import { Text, TextInput } from './Type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { radius, shadow } from '../theme';
import { useColors } from '../context/ThemeContext';
import { initials } from '../lib/format';

export function Screen({ children, scroll = true, padded = true, edges = ['top'], style }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[padded && styles.scrollPad, style]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && styles.scrollPad, style]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {content}
    </SafeAreaView>
  );
}

export function Brand({ size = 'md' }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const big = size === 'lg';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <LinearGradient
        colors={[colors.primary, colors.accent]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.logoBox, big && { width: 52, height: 52, borderRadius: 16 }]}
      >
        <View style={styles.markRow}>
          <View style={[styles.markStub, big && { width: 5, height: 22 }]} />
          <View style={[styles.markMain, big && { width: 17, height: 22 }]}>
            <View style={[styles.markNotch, big && { width: 9, height: 9, borderRadius: 5 }]} />
          </View>
        </View>
      </LinearGradient>
      <Text style={[styles.logoText, big && { fontSize: 28 }]}>EventPadi</Text>
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
  small = false,
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDisabled = disabled || loading;
  const content = (
    <>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#fff' : colors.primary} size="small" />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={small ? 16 : 18}
              color={variant === 'primary' ? '#fff' : colors.primary}
              style={{ marginRight: 6 }}
            />
          ) : null}
          <Text
            style={[
              styles.btnText,
              small && { fontSize: 13 },
              variant !== 'primary' && { color: colors.primary },
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </>
  );

  if (variant === 'primary') {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        disabled={isDisabled}
        style={[styles.btn, small && styles.btnSmall, isDisabled && { opacity: 0.6 }, style]}
      >
        <LinearGradient
          colors={[colors.primary, colors.primaryDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.btnInner, small && styles.btnSmall]}
        >
          {content}
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      disabled={isDisabled}
      style={[
        styles.btn,
        styles.btnInner,
        styles.btnOutline,
        small && styles.btnSmall,
        isDisabled && { opacity: 0.6 },
        style,
      ]}
    >
      {content}
    </TouchableOpacity>
  );
}

export function Field({ label, icon, error, ...props }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputWrap, error && { borderColor: colors.danger }]}>
        {icon ? (
          <Ionicons name={icon} size={18} color={colors.muted} style={{ marginRight: 8 }} />
        ) : null}
        <TextInput
          placeholderTextColor={colors.muted}
          style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top' }]}
          {...props}
        />
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Notice({ type = 'error', message, onClose }) {
  const colors = useColors();
  if (!message) return null;
  const isError = type === 'error';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: isError ? 'rgba(239,68,68,0.14)' : 'rgba(16,185,129,0.14)',
        borderColor: isError ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.4)',
        borderWidth: 1,
        borderRadius: radius.sm,
        padding: 12,
        marginBottom: 12,
      }}
    >
      <Ionicons
        name={isError ? 'alert-circle' : 'checkmark-circle'}
        size={18}
        color={isError ? colors.danger : colors.success}
      />
      <Text style={{ flex: 1, marginLeft: 8, fontSize: 13, color: colors.text }}>
        {message}
      </Text>
      {onClose ? (
        <Pressable onPress={onClose} hitSlop={8}>
          <Ionicons name="close" size={16} color={isError ? colors.danger : colors.success} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Chip({ label, active, onPress, style }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.chip, active && styles.chipActive, style]}
    >
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Avatar({ name, uri, size = 40, color }) {
  const colors = useColors();
  const tint = color || colors.primary;
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.soft,
        }}
        resizeMode="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tint + '20',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: tint, fontWeight: '700', fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

export function EmptyState({ icon = 'sparkles-outline', title, message, action }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyText}>{message}</Text> : null}
      {action || null}
    </View>
  );
}

export function Loading({ label = 'Loading...' }) {
  const colors = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 }}>
      <ActivityIndicator color={colors.primary} />
      <Text style={{ color: colors.muted, marginTop: 10 }}>{label}</Text>
    </View>
  );
}

export function SectionHeader({ title, actionLabel, onAction }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel ? (
        <TouchableOpacity onPress={onAction} hitSlop={8}>
          <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function useKeyboardOffsets() {
  return Platform.OS === 'ios' ? { behavior: 'padding', keyboardVerticalOffset: 70 } : {};
}

export { KeyboardAvoidingView };

const createStyles = (colors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    scrollPad: { padding: 18, paddingBottom: 36 },
    logoBox: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    markRow: { flexDirection: 'row', alignItems: 'center' },
    markStub: { width: 4, height: 16, borderRadius: 1.5, backgroundColor: '#fff', marginRight: 2 },
    markMain: {
      width: 12,
      height: 16,
      borderRadius: 3,
      backgroundColor: '#fff',
      alignItems: 'center',
      justifyContent: 'center',
    },
    markNotch: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
    logoText: { fontSize: 20, fontWeight: '800', color: colors.text, marginLeft: 8 },
    btn: { borderRadius: radius.md, overflow: 'hidden' },
    btnInner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      paddingHorizontal: 18,
    },
    btnSmall: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: radius.sm },
    btnOutline: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.card },
    btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
    label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 12,
    },
    input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.text },
    fieldError: { color: colors.danger, fontSize: 12, marginTop: 4 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 8,
      marginBottom: 8,
    },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
    empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.soft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
    emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
      marginTop: 8,
    },
    sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 16,
      marginBottom: 14,
      ...shadow,
    },
  });
