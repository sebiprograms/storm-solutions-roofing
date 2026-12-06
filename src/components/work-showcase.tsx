'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { roofProjects } from '@/lib/projects';
import { site } from '@/lib/site';
import { TextArrow } from './text-arrow';
import styles from './work-showcase.module.css';

function subscribeToMotion(callback: () => void) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  preference.addEventListener('change', callback);
  return () => preference.removeEventListener('change', callback);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function subscribeToVisibility(callback: () => void) {
  document.addEventListener('visibilitychange', callback);
  return () => document.removeEventListener('visibilitychange', callback);
}

function documentIsVisible() {
  return document.visibilityState === 'visible';
}

export function WorkShowcase() {
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, () => true);
  const visible = useSyncExternalStore(subscribeToVisibility, documentIsVisible, () => true);
  const [inView, setInView] = useState(false);
  const [loadVideo, setLoadVideo] = useState(false);
  const [paused, setPaused] = useState(false);
  const [photosPaused, setPhotosPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const moving = inView && visible && !reducedMotion && !paused;
  const photosMoving = moving && !photosPaused && !hovered && !focused;

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) setLoadVideo(true);
      },
      { rootMargin: '100px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    if (!moving || !loadVideo) {
      player.pause();
      return;
    }

    let active = true;
    let playPending = false;
    let recoveryUsed = false;
    let recoveryTimer: ReturnType<typeof setTimeout> | undefined;
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    const canPlay = () =>
      active && document.visibilityState === 'visible' && !prefersReducedMotion() && !player.error;

    const resume = () => {
      if (!canPlay() || !player.paused || playPending) return;
      playPending = true;
      void player
        .play()
        .catch(() => recover())
        .finally(() => {
          playPending = false;
        });
    };

    const recover = () => {
      if (!canPlay() || !player.paused || recoveryUsed || recoveryTimer !== undefined) return;
      recoveryTimer = setTimeout(() => {
        recoveryTimer = undefined;
        if (!canPlay() || !player.paused) return;
        recoveryUsed = true;
        resume();
      }, 120);
    };

    const recoverAfterScroll = () => {
      if (scrollTimer !== undefined) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = undefined;
        recoveryUsed = false;
        recover();
      }, 180);
    };

    player.addEventListener('pause', recover);
    player.addEventListener('canplay', recover);
    window.addEventListener('scroll', recoverAfterScroll, { passive: true });
    window.addEventListener('pageshow', recoverAfterScroll);
    resume();
    return () => {
      active = false;
      clearTimeout(recoveryTimer);
      clearTimeout(scrollTimer);
      player.removeEventListener('pause', recover);
      player.removeEventListener('canplay', recover);
      window.removeEventListener('scroll', recoverAfterScroll);
      window.removeEventListener('pageshow', recoverAfterScroll);
    };
  }, [moving, loadVideo]);

  const movePhotos = useCallback(
    (direction: number, manual = true) => {
      const element = strip.current;
      const first = element?.querySelector('a');
      if (!element || !first) return;
      if (manual) setPhotosPaused(true);
      const distance = first.getBoundingClientRect().width + 24;
      const end = element.scrollWidth - element.clientWidth;
      let left = element.scrollLeft + distance * direction;
      if (direction > 0 && element.scrollLeft >= end - 8) left = 0;
      if (direction < 0 && element.scrollLeft <= 8) left = end;
      element.scrollTo({ left, behavior: reducedMotion ? 'instant' : 'smooth' });
    },
    [reducedMotion],
  );

  useEffect(() => {
    if (!photosMoving) return;
    const timer = window.setInterval(() => movePhotos(1, false), 4200);
    return () => window.clearInterval(timer);
  }, [photosMoving, movePhotos]);

  return (
    <section
      ref={section}
      id="projects"
      className={`${styles.showcase} section`}
      aria-labelledby="work-heading"
      data-motion={moving ? 'playing' : 'paused'}
      data-photo-motion={photosMoving ? 'playing' : 'paused'}
    >
      <Image
        className={styles.poster}
        src="/images/projects/roof-projects-poster.webp"
        alt=""
        fill
        sizes="100vw"
        aria-hidden="true"
      />
      <video
        ref={video}
        className={`${styles.video} ${videoReady && !reducedMotion ? styles.videoVisible : ''}`}
        src={loadVideo && !reducedMotion ? '/videos/roof-projects.mp4' : undefined}
        poster="/images/projects/roof-projects-poster.webp"
        width="1276"
        height="720"
        muted
        playsInline
        loop
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        disablePictureInPicture
        onPlaying={() => setVideoReady(true)}
        onEmptied={() => setVideoReady(false)}
        onError={() => setVideoReady(false)}
      />
      <div className={styles.shade} />
      <div className={styles.heading}>
        <p className={styles.eyebrow}>{site.name}</p>
        <h2 id="work-heading">
          Explore
          <br />
          our work
        </h2>
        <Link href="/gallery" className="button button-light">
          View the gallery <TextArrow />
        </Link>
      </div>
      <div
        ref={strip}
        className={styles.strip}
        role="group"
        aria-label="Project previews"
        tabIndex={0}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setHovered(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setHovered(false);
        }}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        onTouchStart={() => setPhotosPaused(true)}
      >
        {roofProjects.map((project) => (
          <Link
            className={styles.slide}
            href={`/gallery#${project.id}`}
            key={project.id}
            aria-label={`View ${project.caption.toLowerCase()} in the gallery`}
          >
            <Image
              src={project.image}
              alt={project.imageAlt}
              width={project.width}
              height={project.height}
              sizes="(max-width: 760px) 82vw, 25vw"
            />
            <span className={styles.caption}>
              {project.caption} <TextArrow />
            </span>
          </Link>
        ))}
      </div>
      <div className={styles.controls}>
        <p>Select a photo to take a closer look</p>
        <div className={styles.buttons}>
          {!reducedMotion ? (
            <button
              className={styles.motion}
              onClick={() => {
                if (paused) setPhotosPaused(false);
                setPaused((current) => !current);
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
              >
                {paused ? <path d="m7 4 14 8-14 8Z" /> : <path d="M6 4h4v16H6zm8 0h4v16h-4z" />}
              </svg>
              {paused ? 'Play motion' : 'Pause motion'}
            </button>
          ) : null}
          <button
            className={styles.arrow}
            onClick={() => movePhotos(-1)}
            aria-label="Previous project photos"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="m14 5-7 7 7 7" />
            </svg>
          </button>
          <button
            className={styles.arrow}
            onClick={() => movePhotos(1)}
            aria-label="Next project photos"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="m10 5 7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
