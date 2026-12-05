'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
const layers = [
  {
    name: 'Roof surface',
    title: 'The first line of protection.',
    text: 'Metal panels or asphalt shingles shed water. Material, pitch and properly installed seams all matter.',
  },
  {
    name: 'Weather barrier',
    title: 'Protection beneath the finish.',
    text: 'Underlayment sheds water beneath the roof covering. Flashing protects joints, edges and transitions.',
  },
  {
    name: 'Roof deck',
    title: 'Support for the roofing system.',
    text: 'The deck supports the roof covering. Its condition, ventilation and the structure below need assessment before new materials are installed.',
  },
];

function isAssemblyOpen(surface: SVGGElement | null) {
  if (!surface) return false;
  const transform = getComputedStyle(surface).transform;
  return transform !== 'none' && new DOMMatrixReadOnly(transform).m42 < -1;
}

export function RoofSystem() {
  const [open, setOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [manual, setManual] = useState(false);
  const surface = useRef<SVGGElement>(null);
  const handoffLayers = useRef<SVGGElement[]>([]);
  const expanded = manual ? open : autoOpen;

  function controlAssembly(nextOpen: boolean) {
    if (!manual) {
      const elements = Array.from(
        surface.current?.ownerSVGElement?.querySelectorAll<SVGGElement>('.roof-layer') ?? [],
      );
      const transforms = elements.map((element) => getComputedStyle(element).transform);
      elements.forEach((element, index) => {
        element.style.transitionProperty = 'filter';
        element.style.transform = transforms[index];
      });
      handoffLayers.current = elements;
    }
    setManual(true);
    setOpen(nextOpen);
  }

  useLayoutEffect(() => {
    const elements = handoffLayers.current;
    if (!manual || !elements.length) return;
    // Establish the visible scroll positions before releasing them to CSS transitions.
    elements[0].getBoundingClientRect();
    elements.forEach((element) => {
      element.style.removeProperty('transition-property');
      element.style.removeProperty('transform');
    });
    handoffLayers.current = [];
  }, [manual]);

  useEffect(() => {
    if (manual) return;
    let frame = 0;
    const sync = () => {
      frame = 0;
      setAutoOpen(isAssemblyOpen(surface.current));
    };
    const scheduleSync = () => {
      if (frame) return;
      // Sample after the browser has updated the native scroll animation.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(sync);
      });
    };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    scheduleSync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('pageshow', scheduleSync);
    reducedMotion.addEventListener('change', scheduleSync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('pageshow', scheduleSync);
      reducedMotion.removeEventListener('change', scheduleSync);
    };
  }, [manual]);

  return (
    <section
      className={`roof-system section ${manual && open ? 'is-open' : ''}`}
      id="materials"
      data-manual={manual}
      aria-labelledby="roof-system-title"
    >
      <div className="system-top">
        <h2 id="roof-system-title">
          Materials &<br />
          workmanship.
        </h2>
        <p>
          Choose the finish. <br />
          Understand what’s underneath.
        </p>
      </div>
      <div className="material-strip">
        <figure>
          <Image
            src="/images/residential-aerial.webp"
            alt="Residential shingle roof"
            width={1536}
            height={1024}
            sizes="(max-width: 760px) 55vw, 54vw"
          />
          <figcaption>Residential shingle roofing</figcaption>
        </figure>
        <figure>
          <Image
            src="/images/shingle-roof.webp"
            alt="Architectural asphalt shingles"
            width={1536}
            height={1024}
            sizes="(max-width: 760px) 40vw, 34vw"
          />
          <figcaption>Architectural shingles</figcaption>
        </figure>
      </div>
      <div className="system-layout">
        <div className="system-title">
          <h3>
            Explore the <br />
            roof system.
          </h3>
          <button
            className="button button-violet system-open"
            onClick={() => {
              const currentlyOpen = manual ? open : isAssemblyOpen(surface.current);
              controlAssembly(!currentlyOpen);
            }}
            aria-pressed={expanded}
          >
            {expanded ? 'Bring it together' : 'Look beneath the surface'}
            <span aria-hidden="true">{expanded ? '−' : '+'}</span>
          </button>
        </div>
        <div className="assembly">
          <svg
            viewBox="0 0 760 520"
            role="img"
            aria-label="Illustration of three roof layers: roof surface, weather barrier and roof deck"
          >
            <defs>
              <pattern
                id="deck-grain"
                width="40"
                height="18"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-23)"
              >
                <rect width="40" height="18" fill="#7b715d" />
                <path d="M0 3h40M0 13h40" stroke="#938771" strokeWidth="1" />
              </pattern>
              <pattern
                id="metal-seams"
                width="44"
                height="44"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(29)"
              >
                <rect width="44" height="44" fill="#787e78" />
                <path d="M3 0v44" stroke="#a9afa6" strokeWidth="3" />
                <path d="M6 0v44" stroke="#404940" strokeWidth="2" />
              </pattern>
              <pattern id="barrier-grain" width="8" height="8" patternUnits="userSpaceOnUse">
                <rect width="8" height="8" fill="#3d4845" />
                <circle cx="3" cy="3" r=".6" fill="#7a8680" />
              </pattern>
            </defs>
            <path
              className="assembly-guide"
              d="M118 250v178M440 105v180M675 226v180M353 371v130"
              fill="none"
              stroke="#aaa89e"
              strokeDasharray="3 7"
            />
            <g className={`roof-layer layer-deck ${active === 2 ? 'selected' : ''}`}>
              <path d="M118 290L440 145L675 270L353 415Z" fill="url(#deck-grain)" />
              <path d="M118 290v15l235 125 322-145v-15L353 415Z" fill="#564f43" />
            </g>
            <g className={`roof-layer layer-barrier ${active === 1 ? 'selected' : ''}`}>
              <path d="M118 275L440 130L675 255L353 400Z" fill="url(#barrier-grain)" />
              <path d="M118 275v7l235 125 322-145v-7L353 400Z" fill="#26332c" />
            </g>
            <g
              ref={surface}
              className={`roof-layer layer-surface ${active === 0 ? 'selected' : ''}`}
            >
              <path d="M118 262L440 117L675 242L353 387Z" fill="url(#metal-seams)" />
              <path d="M118 262v8l235 125 322-145v-8L353 387Z" fill="#3e4b40" />
              <path
                d="M118 262L440 117L675 242L353 387Z"
                fill="none"
                stroke="#b1baad"
                strokeWidth="1"
              />
            </g>
            <g fill="#77796e" fontFamily="monospace" fontSize="11">
              <text x="60" y="465">
                ROOF ASSEMBLY / EXPLORATORY VIEW
              </text>
              <text x="585" y="465">
                NOT TO SCALE
              </text>
            </g>
          </svg>
        </div>
      </div>
      <div className="system-bottom">
        <div className="layer-controls" role="group" aria-label="Explore roofing layers">
          {layers.map((layer, index) => (
            <button
              key={layer.name}
              onClick={() => {
                controlAssembly(true);
                setActive(index);
              }}
              aria-pressed={active === index}
            >
              <span aria-hidden="true" className="layer-swatch" />
              {layer.name}
              <span aria-hidden="true">{active === index ? '−' : '+'}</span>
            </button>
          ))}
        </div>
        <div className="layer-description" aria-live="polite" aria-atomic="true">
          <h3>{layers[active].title}</h3>
          <p>{layers[active].text}</p>
          <small>Illustrative assembly. Specifications depend on your roof and materials.</small>
        </div>
      </div>
    </section>
  );
}
