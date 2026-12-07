'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import truckBody from '../../public/images/ssr-truck-body.webp';
import styles from './truck-journey.module.css';

export function TruckJourney() {
  const bandRef = useRef<HTMLDivElement>(null);
  const truckRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const band = bandRef.current;
    const truck = truckRef.current;
    if (!band || !truck) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let visible = true;

    const update = () => {
      frame = 0;
      const bounds = band.getBoundingClientRect();
      const width = truck.offsetWidth;
      const viewport = window.innerHeight;

      if (motion.matches) {
        truck.style.setProperty('--truck-x', `${(bounds.width - width) / 2}px`);
        truck.style.setProperty('--wheel-turn', '0deg');
        return;
      }

      const progress = Math.min(
        1,
        Math.max(0, (viewport - bounds.top) / (viewport + bounds.height)),
      );
      const distance = (bounds.width + width) * progress;
      const circumference = width * 0.162 * Math.PI;
      truck.style.setProperty('--truck-x', `${distance - width}px`);
      truck.style.setProperty('--wheel-turn', `${(distance / circumference) * 360}deg`);
    };

    const schedule = () => {
      if (!frame && visible) frame = window.requestAnimationFrame(update);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
    });
    const resize = new ResizeObserver(schedule);
    observer.observe(band);
    resize.observe(band);
    resize.observe(truck);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('pageshow', schedule);
    motion.addEventListener('change', schedule);
    update();

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
      motion.removeEventListener('change', schedule);
    };
  }, []);

  return (
    <div ref={bandRef} className={styles.band} data-truck-journey aria-hidden="true">
      <div className={styles.road} />
      <div ref={truckRef} className={styles.truck} data-truck-vehicle>
        <div className={styles.shadow} />
        <div className={`${styles.wheel} ${styles.rearWheel}`} data-truck-wheel>
          <Image src="/images/ssr-truck-wheel.svg" alt="" width={200} height={200} />
        </div>
        <div className={`${styles.wheel} ${styles.frontWheel}`} data-truck-wheel>
          <Image src="/images/ssr-truck-wheel.svg" alt="" width={200} height={200} />
        </div>
        <Image
          className={styles.body}
          src={truckBody}
          alt=""
          sizes="(max-width: 760px) 260px, (max-width: 1600px) 28vw, 448px"
        />
      </div>
    </div>
  );
}
