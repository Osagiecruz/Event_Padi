import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Pressable,
  Image,
  Platform,
  Easing,
} from 'react-native';
import { Text } from './Type';
import { useVideoPlayer, VideoView } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '../theme';
import { SEED_SLIDES } from '../lib/catalog';

const srcOf = (slide) => slide?.url || slide?.uri || '';

// Photos stay longer and crossfade slowly. Videos play in their own box and
// move on when they finish. Both fit inside their box without cropping.
const IMAGE_WAIT = 7000;
const VIDEO_WAIT = 15000;
const IMAGE_FADE = 1100;
const VIDEO_MOVE = 500;

const mediaStyles = StyleSheet.create({
  card: { flex: 1, margin: 6, borderRadius: 16, overflow: 'hidden' },
  imageCard: { backgroundColor: '#0f0b24' },
  videoCard: { backgroundColor: '#000' },
  fill: { width: '100%', height: '100%' },
});

function SlideMedia({ slide, active, loop, onEnded }) {
  const uri = srcOf(slide);
  const isVideo = slide?.type === 'video';
  const player = useVideoPlayer(isVideo ? uri : null, (p) => {
    if (isVideo) {
      p.muted = true;
      p.loop = loop;
    }
  });

  useEffect(() => {
    if (!isVideo) return undefined;
    try {
      player.loop = loop;
      if (active) player.play();
      else player.pause();
    } catch {
      // The player may not be ready yet. The next active change tries again.
    }
    return undefined;
  }, [active, isVideo, loop, player]);

  useEffect(() => {
    if (!isVideo || !onEnded) return undefined;
    let sub = null;
    try {
      sub = player.addListener('playToEnd', onEnded);
    } catch {
      sub = null;
    }
    return () => {
      try {
        if (sub && sub.remove) sub.remove();
      } catch {
        // The listener is already gone.
      }
    };
  }, [isVideo, onEnded, player]);

  if (isVideo) {
    return (
      <View style={[mediaStyles.card, mediaStyles.videoCard]}>
        <VideoView
          player={player}
          style={mediaStyles.fill}
          contentFit="contain"
          nativeControls={false}
          pointerEvents="none"
        />
      </View>
    );
  }
  return (
    <View style={[mediaStyles.card, mediaStyles.imageCard]}>
      <Image source={{ uri }} style={mediaStyles.fill} resizeMode="contain" />
    </View>
  );
}

// A slideshow of real photos and videos. Each photo and each video sits in its
// own box. Tap the dots or swipe the arrow buttons to move through the slides.
export default function MediaCarousel({
  slides,
  height = 200,
  style,
  rounded = true,
  showCaptions = true,
  showDots = true,
  interval = IMAGE_WAIT,
  autoPlay = true,
  onPressSlide,
  onPressItem,
}) {
  const styles = useMemo(() => createStyles(), []);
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
  const current = list[index] || list[0];
  const currentIsVideo = current?.type === 'video';

  useEffect(() => {
    setIndex(0);
  }, [key]);

  useEffect(() => {
    if (!autoPlay || count < 2) return undefined;
    // Videos move on when they end. The timer is only a fallback.
    const wait = currentIsVideo ? VIDEO_WAIT : interval;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), wait);
    return () => clearTimeout(timer);
  }, [autoPlay, count, interval, key, index, currentIsVideo]);

  useEffect(() => {
    Animated.parallel(
      values.map((value, i) => {
        const isVideo = list[i]?.type === 'video';
        return Animated.timing(value, {
          toValue: i === index ? 1 : 0,
          duration: isVideo ? VIDEO_MOVE : IMAGE_FADE,
          easing: isVideo ? Easing.out(Easing.quad) : Easing.inOut(Easing.quad),
          useNativeDriver: true,
        });
      })
    ).start();
  }, [index, values, list]);

  const goPrev = () => setIndex((i) => (i - 1 + count) % count);
  const goNext = useCallback(() => setIndex((i) => (i + 1) % count), [count]);

  const content = (
    <View style={[styles.wrap, { height }, rounded && styles.rounded, style]}>
      {list.map((slide, i) => {
        const isVideo = slide?.type === 'video';
        const opacity = values[i] || 0;
        const slideStyle = isVideo
          ? {
              opacity,
              transform: [{ translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
            }
          : { opacity };
        return (
          <Animated.View key={`${srcOf(slide)}-${i}`} style={[StyleSheet.absoluteFill, slideStyle]}>
            <SlideMedia slide={slide} active={i === index} loop={count < 2} onEnded={count > 1 ? goNext : undefined} />
          </Animated.View>
        );
      })}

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


const createStyles = () =>
  StyleSheet.create({
    wrap: {
      width: '100%',
      overflow: 'hidden',
      backgroundColor: '#0f0b24',
    },
    rounded: { borderRadius: radius.lg },
    captionGradient: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      alignSelf: 'stretch',
      overflow: 'hidden',
      paddingHorizontal: 16,
      paddingTop: 36,
      paddingBottom: 18,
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
    title: { color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25, flexShrink: 1 },
    subtitle: { color: 'rgba(255,255,255,0.88)', fontSize: 13, marginTop: 4, lineHeight: 18, flexShrink: 1 },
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
      left: 12,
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
