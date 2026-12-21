import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SEED_SLIDES } from '../lib/catalog';

const srcOf = (slide) => slide?.url || slide?.uri || '';

// Photos stay longer and crossfade slowly. Videos play in their own box and
// move on when they finish. Both fit inside their box without cropping.
const IMAGE_WAIT = 7000;
const VIDEO_WAIT = 15000;
const IMAGE_FADE = 1100;
const VIDEO_MOVE = 500;

export default function MediaCarousel({
  slides,
  height = 260,
  className = '',
  showCaptions = true,
  showDots = true,
  interval = IMAGE_WAIT,
  autoPlay = true,
  onPressSlide,
  rounded = true,
}) {
  const list = useMemo(() => {
    const clean = (slides || []).filter((s) => s && srcOf(s));
    return clean.length ? clean : SEED_SLIDES;
  }, [slides]);
  const count = list.length;
  const key = list.map((s) => srcOf(s)).join('|');
  const [index, setIndex] = useState(0);
  const videosRef = useRef({});

  useEffect(() => {
    setIndex(0);
  }, [key]);

  const current = list[index] || list[0];
  const currentIsVideo = current?.type === 'video';

  useEffect(() => {
    if (!autoPlay || count < 2) return undefined;
    // Videos move on when they end. The timer is only a fallback.
    const wait = currentIsVideo ? VIDEO_WAIT : interval;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), wait);
    return () => clearTimeout(timer);
  }, [autoPlay, count, interval, key, index, currentIsVideo]);

  useEffect(() => {
    list.forEach((slide, i) => {
      if (slide.type !== 'video') return;
      const video = videosRef.current[i];
      if (!video) return;
      try {
        video.muted = true;
        video.loop = count < 2;
        if (i === index) {
          const p = video.play();
          if (p && p.catch) p.catch(() => {});
        } else {
          video.pause();
        }
      } catch {
        // The video starts on the next slide change.
      }
    });
  }, [index, list, key, count]);

  const goPrev = (e) => {
    e?.stopPropagation();
    setIndex((i) => (i - 1 + count) % count);
  };
  const goNext = (e) => {
    e?.stopPropagation();
    setIndex((i) => (i + 1) % count);
  };

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#0f0b24] ${rounded ? 'rounded-3xl' : ''} ${
        onPressSlide ? 'cursor-pointer' : ''
      } ${className}`}
      style={{ height }}
      onClick={onPressSlide ? () => onPressSlide(current, index) : undefined}
    >
      {list.map((slide, i) => {
        const active = i === index;
        const isVideo = slide.type === 'video';
        const style = isVideo
          ? {
              opacity: active ? 1 : 0,
              transform: active ? 'translateY(0)' : 'translateY(18px)',
              transitionProperty: 'opacity, transform',
              transitionDuration: `${VIDEO_MOVE}ms`,
              transitionTimingFunction: 'ease-out',
            }
          : {
              opacity: active ? 1 : 0,
              transitionProperty: 'opacity',
              transitionDuration: `${IMAGE_FADE}ms`,
              transitionTimingFunction: 'ease-in-out',
            };
        return (
          <div
            key={`${srcOf(slide)}-${i}`}
            className={`absolute inset-0 p-2 ${isVideo ? 'bg-black' : 'bg-[#0f0b24]'}`}
            style={style}
            aria-hidden={!active}
          >
            {isVideo ? (
              <video
                ref={(el) => {
                  videosRef.current[i] = el;
                }}
                src={srcOf(slide)}
                muted
                loop={count < 2}
                playsInline
                preload="metadata"
                onEnded={count > 1 ? goNext : undefined}
                className="w-full h-full object-contain rounded-2xl bg-black"
              />
            ) : (
              <img
                src={srcOf(slide)}
                alt={slide.title || ''}
                className="w-full h-full object-contain rounded-2xl bg-[#0f0b24]"
              />
            )}
          </div>
        );
      })}

      {showCaptions && (current?.title || current?.subtitle || current?.badge) ? (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a081c]/90 via-[#0a081c]/40 to-transparent px-5 pt-14 pb-5 pointer-events-none">
          {current.badge ? (
            <span className="inline-block bg-white/20 text-white text-[11px] font-bold px-2.5 py-1 rounded-full mb-1.5">
              {current.badge}
            </span>
          ) : null}
          {current.title ? (
            <h3 className="text-white text-xl md:text-2xl font-extrabold leading-tight line-clamp-2">{current.title}</h3>
          ) : null}
          {current.subtitle ? (
            <p className="text-white/85 text-sm mt-1 line-clamp-2">{current.subtitle}</p>
          ) : null}
        </div>
      ) : null}

      {count > 1 ? (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          {showDots ? (
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              {list.map((slide, i) => (
                <button
                  key={`dot-${srcOf(slide)}-${i}`}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(i);
                  }}
                  className={`h-1.5 rounded-full transition-all ${
                    i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/60 hover:bg-white/85'
                  }`}
                />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
