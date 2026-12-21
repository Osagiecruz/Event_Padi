import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Pressable, Image, Platform } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '../theme';
import { useColors } from '../context/ThemeContext';
import { SEED_SLIDES, coverFor } from '../lib/catalog';

const srcOf = (slide) => slide?.url || slide?.uri || '';

function SlideMedia({ slide, active }) {
  const uri = srcOf(slide);
  const isVideo = slide?.type === 'video';
  const player = useVideoPlayer(isVideo ? uri : null, (p) => {
    if (isVideo) {
      p.muted = true;
      p.loop = true;
    }
  });

  useEffect(() => {
    if (!isVideo) return;
    try {
      if (active) player.play();
      else player.pause();
    } catch (e) {
      // The player may not be ready yet. The next active change tries again.
    }
  }, [active, isVideo, player]);

  if (isVideo) {
    return (
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        pointerEvents="none"
      />
    );
  }
  return <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />;
}

// A slideshow of real photos and videos. Slides crossfade every few seconds.
// Tap the dots or swipe the arrow buttons to move through the slides.
export default function MediaCarousel({
  slides,
  height = 200,
  style,
  rounded = true,
  showCaptions = true,
  showDots = true,
  interval = 4800,
  autoPlay = true,
  onPressSlide,
  onPressItem,
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const list = useMemo(() => {
    const clean = (slides || []).filter((s) => s && srcOf(s));
    return clean.length ? clean : SEED_SLIDES;
  }, [slides]);
  const count = list.length;
  const key = list.map((s) => srcOf(s)).join('|');
  const [index, setIndex] = useState(0);
  const animRef = useRef({ key: '', values: [] });

  if (animRef.current.key !== key) {
    animRef.current = {
      key,
      values: list.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)),
    };
  }
  const values = animRef.current.values;

  useEffect(() => {
    setIndex(0);
  }, [key]);

  useEffect(() => {
    if (!autoPlay || count < 2) return undefined;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, interval);
    return () => clearInterval(timer);
  }, [autoPlay, count, interval, key]);

  useEffect(() => {
    Animated.parallel(
      values.map((value, i) =>
        Animated.timing(value, {
          toValue: i === index ? 1 : 0,
          duration: 750,
          useNativeDriver: true,
        })
      )
    ).start();
  }, [index, values]);

  const current = list[index] || list[0];
  const goPrev = () => setIndex((i) => (i - 1 + count) % count);
  const goNext = () => setIndex((i) => (i + 1) % count);

  const content = (
    <View style={[styles.wrap, { height }, rounded && styles.rounded, style]}>
      {list.map((slide, i) => (
        <Animated.View key={`${srcOf(slide)}-${i}`} style={[StyleSheet.absoluteFill, { opacity: values[i] || 0 }]}>
          <SlideMedia slide={slide} active={i === index} />
        </Animated.View>
      ))}

      {showCaptions && (current?.title || current?.subtitle) ? (
        <LinearGradient
          colors={['transparent', 'rgba(10, 8, 28, 0.82)']}
          style={styles.captionGradient}
          pointerEvents="none"
        >
          {current.badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{current.badge}</Text>
            </View>
          ) : null}
          {current.title ? (
            <Text style={styles.title} numberOfLines={2}>
              {current.title}
            </Text>
          ) : null}
          {current.subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {current.subtitle}
            </Text>
          ) : null}
        </LinearGradient>
      ) : null}

      {count > 1 ? (
        <>
          {Platform.OS === 'web' ? (
            <>
              <Pressable style={[styles.arrow, { left: 8 }]} onPress={goPrev} hitSlop={8}>
                <Ionicons name="chevron-back" size={18} color="#fff" />
              </Pressable>
              <Pressable style={[styles.arrow, { right: 8 }]} onPress={goNext} hitSlop={8}>
                <Ionicons name="chevron-forward" size={18} color="#fff" />
              </Pressable>
            </>
          ) : null}
          {showDots ? (
            <View style={styles.dots} pointerEvents="box-none">
              {list.map((slide, i) => (
                <Pressable
                  key={`dot-${srcOf(slide)}-${i}`}
                  onPress={() => setIndex(i)}
                  hitSlop={6}
                  style={[styles.dot, i === index && styles.dotActive]}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );

  const tap = onPressSlide || onPressItem;
  if (tap) {
    return (
      <Pressable onPress={() => tap(current, index)} activeOpacity={0.92}>
        {content}
      </Pressable>
    );
  }
  return content;
}

export { coverFor };

const createStyles = (colors) =>
  StyleSheet.create({
    wrap: {
      width: '100%',
      overflow: 'hidden',
      backgroundColor: colors.soft,
    },
    rounded: { borderRadius: radius.lg },
    captionGradient: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 16,
      paddingTop: 36,
      paddingBottom: 16,
    },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(255,255,255,0.22)',
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
      marginBottom: 6,
    },
    badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
    title: { color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25 },
    subtitle: { color: 'rgba(255,255,255,0.88)', fontSize: 13, marginTop: 4, lineHeight: 18 },
    arrow: {
      position: 'absolute',
      top: '50%',
      marginTop: -16,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: 'rgba(0,0,0,0.42)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    dots: {
      position: 'absolute',
      top: 12,
      right: 12,
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      marginHorizontal: 3,
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    dotActive: { width: 18, backgroundColor: '#fff' },
  });
