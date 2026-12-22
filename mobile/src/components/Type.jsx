import React from 'react';
import { Text as RNText, TextInput as RNTextInput, StyleSheet } from 'react-native';

// EventPadi uses two fonts on the phone:
// - Plus Jakarta Sans for body text and labels.
// - Sora for titles and other bold text.
// Every screen uses this Text and TextInput so the fonts apply everywhere.
const BODY = {
  400: 'PlusJakartaSans_400Regular',
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_600SemiBold',
  800: 'PlusJakartaSans_600SemiBold',
};

const DISPLAY = {
  400: 'Sora_700Bold',
  500: 'Sora_700Bold',
  600: 'Sora_700Bold',
  700: 'Sora_700Bold',
  800: 'Sora_800ExtraBold',
};

function weightNumber(weight) {
  if (typeof weight === 'number') {
    return weight >= 800 ? 800 : weight >= 700 ? 700 : weight >= 600 ? 600 : weight >= 500 ? 500 : 400;
  }
  const text = String(weight || '').toLowerCase();
  if (text === 'bold') return 700;
  const value = Number(text);
  if (!Number.isFinite(value)) return 400;
  return value >= 800 ? 800 : value >= 700 ? 700 : value >= 600 ? 600 : value >= 500 ? 500 : 400;
}

function fontFamilyFor(weight, display = false) {
  const key = weightNumber(weight);
  return display ? DISPLAY[key] : BODY[key];
}

export function Text({ style, ...rest }) {
  const flat = StyleSheet.flatten(style) || {};
  const weight = weightNumber(flat.fontWeight);
  const family = flat.fontFamily || fontFamilyFor(weight, weight >= 700);
  // The font file already has its own weight. Remove fontWeight so Android and
  // iOS do not try to fake a second bold on top of it.
  const clean = { ...flat };
  delete clean.fontWeight;
  return <RNText {...rest} style={[clean, { fontFamily: family }]} />;
}

export function TextInput({ style, ...rest }) {
  const flat = StyleSheet.flatten(style) || {};
  const weight = weightNumber(flat.fontWeight || 500);
  const family = flat.fontFamily || fontFamilyFor(weight, false);
  const clean = { ...flat };
  delete clean.fontWeight;
  return <RNTextInput {...rest} style={[clean, { fontFamily: family }]} />;
}
