'use client';
import { useState } from 'react';
const layers = [
  {
    name: 'Roof surface',
    title: 'The first line of protection.',
    text: 'Metal panels or asphalt shingles form the exposed surface. Material, pitch and carefully resolved seams help move water down and away.',
  },
  {
    name: 'Weather barrier',
    title: 'Protection beneath the finish.',
    text: 'Underlayment adds a water-shedding layer beneath the roof covering. Flashing and transitions work with it to address vulnerable junctions.',
  },
  {
    name: 'Roof deck',
    title: 'A sound starting point.',
    text: 'The deck supports the roofing assembly. Its condition matters before new materials are installed. Ventilation and the structure below also need consideration.',
  },
];
export function RoofSystem() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [manual, setManual] = useState(false);
  return (
    <section
      className={`roof-system section ${open ? 'is-open' : ''}`}
      id="materials"
      data-manual={manual}
      aria-labelledby="roof-system-title"
    >
      <div className="system-top">
        <p className="eyebrow">MORE THAN WHAT MEETS THE EYE</p>
        <p>
          A stronger roof starts
          <br />
          with the whole system.
        </p>
      </div>
      <div className="system-layout">
        <div className="system-title">
          <h2 id="roof-system-title">
            EVERY
            <br />
            LAYER.
            <br />
            <span>ONE PURPOSE.</span>
          </h2>
          <button
            className="button button-violet system-open"
            onClick={() => {
              setManual(true);
              setOpen(!open);
            }}
            aria-pressed={open}
          >
            {open ? 'Bring it together' : 'Look beneath the surface'}
            <span aria-hidden="true">{open ? '−' : '+'}</span>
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
            <g className={`roof-layer layer-surface ${active === 0 ? 'selected' : ''}`}>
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
                setManual(true);
                setActive(index);
                setOpen(true);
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
          <small>
            Illustrative assembly. The exact system depends on your roof and the selected materials.
          </small>
        </div>
      </div>
    </section>
  );
}
