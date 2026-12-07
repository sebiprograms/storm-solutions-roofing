'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import truckBody from '../../public/images/ssr-truck-perspective.webp';
import truckTire from '../../public/images/ssr-truck-tire.webp';
import styles from './truck-journey.module.css';

export function TruckJourney() {
  const bandRef = useRef<HTMLDivElement>(null);
  const truckRef = useRef<HTMLDivElement>(null);
  const frontWheelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const band = bandRef.current;
    const truck = truckRef.current;
    const frontWheel = frontWheelRef.current;
    if (!band || !truck || !frontWheel) return;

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
      const circumference = frontWheel.offsetWidth * Math.PI;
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
    resize.observe(frontWheel);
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
        <div className={`${styles.contact} ${styles.rearContact}`} />
        <div className={`${styles.contact} ${styles.frontContact}`} />
        <div className={`${styles.wheel} ${styles.rearWheel}`}>
          <div className={styles.wheelProjection}>
            <Image
              className={styles.wheelFace}
              src={truckTire}
              alt=""
              sizes="(max-width: 760px) 42px, 72px"
              data-truck-wheel
            />
          </div>
        </div>
        <div ref={frontWheelRef} className={`${styles.wheel} ${styles.frontWheel}`}>
          <div className={styles.wheelProjection}>
            <Image
              className={styles.wheelFace}
              src={truckTire}
              alt=""
              sizes="(max-width: 760px) 50px, 84px"
              data-truck-wheel
            />
          </div>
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
