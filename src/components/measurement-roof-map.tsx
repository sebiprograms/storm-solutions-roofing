'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Map, Marker, getVersion, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawRenderMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type {
  PropertyCoordinates,
  RoofBuildingCandidate,
  RoofProperty,
  RoofStructure,
} from '@/lib/estimator-contract';
import { publicRasterView } from '@/lib/public-roof-imagery';
import 'maplibre-gl/dist/maplibre-gl.css';
import styles from './roof-picker.module.css';

type PickerProps = {
  property: RoofProperty;
  structures: RoofStructure[];
  onChange: (structures: RoofStructure[]) => void;
  onReadyChange?: (ready: boolean) => void;
  disabled?: boolean;
  readOnly?: boolean;
  confirmationView?: boolean;
};

function validRing(points: PropertyCoordinates[]) {
  return (
    points.length >= 4 &&
    points.every(
      (point) =>
        Number.isFinite(point.latitude) &&
        Number.isFinite(point.longitude) &&
        Math.abs(point.latitude) < 85 &&
        Math.abs(point.longitude) <= 180,
    )
  );
}

function polygonFeature(structure: RoofStructure) {
  return {
    type: 'Feature' as const,
    id: structure.id,
    properties: { mode: 'polygon' },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        structure.footprint.map((point) => [
          Number(point.longitude.toFixed(9)),
          Number(point.latitude.toFixed(9)),
        ]),
      ],
    },
  };
}

function centerOf(points: PropertyCoordinates[]): [number, number] {
  const corners = points.slice(0, -1);
  return [
    corners.reduce((sum, point) => sum + point.longitude, 0) / corners.length,
    corners.reduce((sum, point) => sum + point.latitude, 0) / corners.length,
  ];
}

function safeLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function fitRoofs(instance: Map, structures: RoofStructure[]) {
  const points = structures
    .filter((item) => validRing(item.footprint))
    .flatMap((item) => item.footprint);
  if (!points.length) return;
  instance.fitBounds(
    [
      [
        Math.min(...points.map((point) => point.longitude)),
        Math.min(...points.map((point) => point.latitude)),
      ],
      [
        Math.max(...points.map((point) => point.longitude)),
        Math.max(...points.map((point) => point.latitude)),
      ],
    ],
    { padding: 45, maxZoom: instance.getMaxZoom(), duration: 0 },
  );
}

export default function MeasurementRoofMap({
  property,
  structures,
  onChange,
  onReadyChange,
  disabled = false,
  readOnly = false,
  confirmationView = false,
}: PickerProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const draw = useRef<TerraDraw | null>(null);
  const labels = useRef<Marker[]>([]);
  const data = useRef({ structures, onChange, onReadyChange, disabled, readOnly });
  const original = useRef(structures);
  const originalCandidates = useRef(property.candidates);
  const synced = useRef('');
  const writing = useRef(false);
  const editingRef = useRef(false);
  const addingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [tracing, setTracing] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(structures[0]?.id || null);
  const [corner, setCorner] = useState(0);
  const [issue, setIssue] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failedImageryId, setFailedImageryId] = useState<string | null>(null);
  const imagery =
    failedImageryId === property.imagery?.id && property.imagery?.fallback
      ? property.imagery.fallback
      : property.imagery;
  const candidates = useMemo(
    () => (property.candidates || []).filter((item) => validRing(item.footprint)),
    [property.candidates],
  );
  const active = structures.find((item) => item.id === activeId) || structures[0];

  useEffect(() => {
    if (originalCandidates.current !== property.candidates) {
      original.current = structures;
      originalCandidates.current = property.candidates;
    }
    data.current = { structures, onChange, onReadyChange, disabled, readOnly };
  }, [property.candidates, structures, onChange, onReadyChange, disabled, readOnly]);

  function change(next: RoofStructure[]) {
    data.current.structures = next;
    data.current.onChange(next);
    setIssue(null);
  }

  function chooseCandidate(candidate: RoofBuildingCandidate) {
    if (data.current.disabled || data.current.readOnly || editingRef.current) return;
    const current = data.current.structures;
    const alreadySelected = current.find((item) => item.candidateId === candidate.id);
    if (alreadySelected) {
      setActiveId(alreadySelected.id);
      return;
    }
    const structure: RoofStructure = {
      id: crypto.randomUUID(),
      name: addingRef.current && current.length ? `Roof ${current.length + 1}` : 'Main Roof',
      candidateId: candidate.id,
      footprint: candidate.footprint,
      slope: 'medium',
    };
    const next = addingRef.current && current.length ? [...current, structure] : [structure];
    if (next.length > 6) return;
    data.current.structures = next;
    data.current.onChange(next);
    setActiveId(structure.id);
    setAdding(false);
    addingRef.current = false;
    setIssue(null);
  }

  useEffect(() => {
    const location = property.coordinates;
    if (!container.current || !imagery || !location) return;
    let disposed = false;
    let aerialError = false;
    let rasterReady = false;
    let instance: Map;
    const view = publicRasterView(imagery);
    try {
      setWorkerUrl(`/vendor/maplibre/${getVersion()}/maplibre-gl-worker.mjs`);
      instance = new Map({
        container: container.current,
        center: [location.longitude, location.latitude],
        zoom: view.initialZoom,
        minZoom: 15,
        maxZoom: view.maxCameraZoom,
        maxPitch: 0,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        style: {
          version: 8,
          sources: {
            aerial: {
              type: 'raster',
              tiles: imagery.tiles,
              tileSize: view.tileSize,
              maxzoom: view.maxNativeZoom,
            },
          },
          layers: [
            { id: 'background', type: 'background', paint: { 'background-color': '#dce2d5' } },
            {
              id: 'aerial-image',
              type: 'raster',
              source: 'aerial',
              paint: { 'raster-resampling': 'linear' },
            },
          ],
        },
      });
      map.current = instance;
      instance.touchZoomRotate.disableRotation();
      instance.getCanvas().setAttribute('aria-label', 'Aerial roof map. Use arrow keys to pan.');
    } catch {
      queueMicrotask(() => {
        if (disposed) return;
        data.current.onReadyChange?.(false);
        setIssue(
          'This browser could not open the aerial map. Our team can help with a free inspection.',
        );
      });
      return;
    }

    function activateFallback() {
      if (!imagery?.fallback || disposed) return false;
      aerialError = true;
      setReady(false);
      setIssue(null);
      setEditing(false);
      editingRef.current = false;
      setTracing(false);
      data.current.onReadyChange?.(false);
      setFailedImageryId(imagery.id);
      return true;
    }

    const loadTimeout = window.setTimeout(() => {
      if (disposed || rasterReady || aerialError) return;
      if (activateFallback()) return;
      data.current.onReadyChange?.(false);
      setIssue(
        'The aerial map is taking too long to load. Reload it or ask our team for a free inspection.',
      );
    }, 15_000);

    instance.on('error', () => {
      if (disposed) return;
      if (activateFallback()) return;
      aerialError = true;
      data.current.onReadyChange?.(false);
      setIssue(
        'The aerial map could not load. Please try again or ask our team to inspect the roof.',
      );
    });
    instance.on('idle', () => {
      if (disposed || aerialError) return;
      rasterReady = true;
      window.clearTimeout(loadTimeout);
      setReady(true);
      data.current.onReadyChange?.(true);
    });
    instance.once('load', () => {
      if (disposed) return;
      const validCandidates = (property.candidates || []).filter((item) =>
        validRing(item.footprint),
      );
      instance.addSource('roof-candidates', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: validCandidates.map((candidate) => ({
            type: 'Feature',
            properties: { candidateId: candidate.id },
            geometry: {
              type: 'Polygon',
              coordinates: [candidate.footprint.map((point) => [point.longitude, point.latitude])],
            },
          })),
        },
      });
      instance.addLayer({
        id: 'roof-candidate-fill',
        type: 'fill',
        source: 'roof-candidates',
        paint: { 'fill-color': '#b5e7c1', 'fill-opacity': 0.04 },
      });
      instance.addLayer({
        id: 'roof-candidate-outline',
        type: 'line',
        source: 'roof-candidates',
        paint: { 'line-color': '#d5efdc', 'line-width': 1.5, 'line-opacity': 0.4 },
      });
      instance.on('click', 'roof-candidate-fill', (event) => {
        const candidateId = event.features?.[0]?.properties?.candidateId;
        const candidate = validCandidates.find((item) => item.id === candidateId);
        if (candidate) chooseCandidate(candidate);
      });
      instance.on('mouseenter', 'roof-candidate-fill', () => {
        if (!data.current.readOnly && !editingRef.current)
          instance.getCanvas().style.cursor = 'pointer';
      });
      instance.on('mouseleave', 'roof-candidate-fill', () => {
        if (!editingRef.current) instance.getCanvas().style.cursor = '';
      });

      const address = document.createElement('span');
      address.className = styles.addressMarker;
      address.title = 'Approximate address location. Confirm the correct building.';
      address.setAttribute('aria-hidden', 'true');
      new Marker({ element: address })
        .setLngLat([location.longitude, location.latitude])
        .addTo(instance);

      const drawer = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map: instance, coordinatePrecision: 9 }),
        idStrategy: {
          getId: () => crypto.randomUUID(),
          isValidId: (id) => typeof id === 'string' && id.length > 0 && id.length <= 120,
        },
        modes: [
          new TerraDrawRenderMode({ modeName: 'view', styles: {} }),
          new TerraDrawPolygonMode({
            validation: ValidateNotSelfIntersecting,
            pointerDistance: 18,
            styles: {
              fillColor: '#3e9a63',
              fillOpacity: 0.29,
              outlineColor: '#b5f4c9',
              outlineWidth: 3,
              closingPointColor: '#ffffff',
              closingPointWidth: 9,
              coordinatePointColor: '#ffffff',
              coordinatePointWidth: 7,
            },
          }),
          new TerraDrawSelectMode({
            pointerDistance: 20,
            keyEvents: { deselect: null, delete: null, rotate: null, scale: null },
            flags: {
              polygon: {
                feature: {
                  draggable: true,
                  selfIntersectable: false,
                  coordinates: { midpoints: true, draggable: true, deletable: true },
                },
              },
            },
            styles: {
              selectedPolygonColor: '#3e9a63',
              selectedPolygonFillOpacity: 0.29,
              selectedPolygonOutlineColor: '#b5f4c9',
              selectedPolygonOutlineWidth: 3,
              selectionPointColor: '#ffffff',
              selectionPointWidth: 8,
              selectionPointOutlineColor: '#315b49',
              selectionPointOutlineWidth: 2,
              midPointColor: '#d5efdc',
              midPointWidth: 6,
            },
          }),
        ],
      });
      drawer.start();
      drawer.setMode('view');
      draw.current = drawer;
      writing.current = true;
      drawer.addFeatures(
        data.current.structures.filter((item) => validRing(item.footprint)).map(polygonFeature),
      );
      synced.current = JSON.stringify(data.current.structures);
      writing.current = false;
      fitRoofs(instance, data.current.structures);

      drawer.on('select', (id) => setActiveId(String(id)));
      drawer.on('change', (_ids, type) => {
        if (writing.current || type !== 'update' || drawer.getMode() !== 'select') return;
        const features = drawer.getSnapshot();
        const next = data.current.structures.map((structure) => {
          const feature = features.find((item) => item.id === structure.id);
          if (feature?.geometry.type !== 'Polygon') return structure;
          const footprint = feature.geometry.coordinates[0].map(([longitude, latitude]) => ({
            latitude,
            longitude,
          }));
          return validRing(footprint) ? { ...structure, footprint } : structure;
        });
        synced.current = JSON.stringify(next);
        data.current.structures = next;
        data.current.onChange(next);
      });
      drawer.on('finish', (id, context) => {
        if (
          context.action !== 'draw' ||
          data.current.structures.some((item) => item.id === String(id))
        )
          return;
        if (data.current.structures.length >= 6) return;
        const feature = drawer.getSnapshotFeature(id);
        if (feature?.geometry.type !== 'Polygon') return;
        const footprint = feature.geometry.coordinates[0].map(([longitude, latitude]) => ({
          latitude,
          longitude,
        }));
        if (!validRing(footprint)) return;
        const current = data.current.structures;
        const structure: RoofStructure = {
          id: String(id),
          name: current.length ? `Roof ${current.length + 1}` : 'Main Roof',
          footprint,
          slope: 'medium',
        };
        const next = [...current, structure];
        synced.current = JSON.stringify(next);
        data.current.structures = next;
        data.current.onChange(next);
        setActiveId(structure.id);
        setTracing(false);
        drawer.setMode('select');
        drawer.selectFeature(id);
        fitRoofs(instance, next);
      });
    });

    const observer = new ResizeObserver(() => {
      instance.resize();
      fitRoofs(instance, data.current.structures);
    });
    observer.observe(container.current);
    return () => {
      disposed = true;
      window.clearTimeout(loadTimeout);
      observer.disconnect();
      labels.current.forEach((label) => label.remove());
      labels.current = [];
      draw.current?.stop();
      draw.current = null;
      instance.remove();
      map.current = null;
      data.current.onReadyChange?.(false);
    };
  }, [property, imagery, attempt]);

  useEffect(() => {
    const drawer = draw.current;
    if (!ready || !drawer) return;
    if (disabled || readOnly) drawer.setMode('view');
    else if (!tracing) drawer.setMode(editing ? 'select' : 'view');
  }, [disabled, readOnly, ready, editing, tracing]);

  useEffect(() => {
    const drawer = draw.current;
    const instance = map.current;
    if (!ready || !drawer || !instance) return;
    const serialized = JSON.stringify(structures);
    if (synced.current !== serialized) {
      writing.current = true;
      drawer.clear();
      drawer.addFeatures(
        structures.filter((item) => validRing(item.footprint)).map(polygonFeature),
      );
      synced.current = serialized;
      writing.current = false;
      if (editing && active && !tracing && drawer.hasFeature(active.id))
        drawer.selectFeature(active.id);
    }
    labels.current.forEach((label) => label.remove());
    labels.current = structures
      .filter((item) => validRing(item.footprint))
      .map((structure) => {
        const element = document.createElement('span');
        element.className = styles.roofLabel;
        element.textContent = structure.name;
        return new Marker({ element, anchor: 'center' })
          .setLngLat(centerOf(structure.footprint))
          .addTo(instance);
      });
    const source = instance.getSource('roof-candidates') as GeoJSONSource | undefined;
    if (source) {
      const selected = new Set(structures.map((item) => item.candidateId));
      source.setData({
        type: 'FeatureCollection',
        features: candidates
          .filter((candidate) => !selected.has(candidate.id))
          .map((candidate) => ({
            type: 'Feature',
            properties: { candidateId: candidate.id },
            geometry: {
              type: 'Polygon',
              coordinates: [candidate.footprint.map((point) => [point.longitude, point.latitude])],
            },
          })),
      });
      instance.setPaintProperty(
        'roof-candidate-fill',
        'fill-opacity',
        structures.length ? 0.04 : 0.13,
      );
      instance.setPaintProperty(
        'roof-candidate-outline',
        'line-opacity',
        structures.length ? 0.4 : 1,
      );
      instance.setPaintProperty(
        'roof-candidate-outline',
        'line-width',
        structures.length ? 1.5 : 2,
      );
    }
  }, [structures, ready, editing, tracing, active, candidates]);

  function toggleEditing() {
    if (!draw.current) return;
    const next = !editing;
    setEditing(next);
    editingRef.current = next;
    setTracing(false);
    setAdding(false);
    addingRef.current = false;
    draw.current.setMode(next ? 'select' : 'view');
    if (next && active) draw.current.selectFeature(active.id);
  }

  function traceRoof() {
    if (!draw.current || structures.length >= 6) return;
    setEditing(true);
    editingRef.current = true;
    setTracing(true);
    draw.current.setMode('polygon');
  }

  function cancelTrace() {
    draw.current?.setMode('select');
    setTracing(false);
    if (active) draw.current?.selectFeature(active.id);
  }

  function nudgeCorner(direction: 'up' | 'down' | 'left' | 'right') {
    if (!active || !map.current) return;
    const index = Math.min(corner, active.footprint.length - 2);
    const point = active.footprint[index];
    const projected = map.current.project([point.longitude, point.latitude]);
    const moved = map.current.unproject([
      projected.x + (direction === 'left' ? -2 : direction === 'right' ? 2 : 0),
      projected.y + (direction === 'up' ? -2 : direction === 'down' ? 2 : 0),
    ]);
    const footprint = active.footprint.map((item, itemIndex) =>
      itemIndex === index || (index === 0 && itemIndex === active.footprint.length - 1)
        ? { latitude: Number(moved.lat.toFixed(9)), longitude: Number(moved.lng.toFixed(9)) }
        : item,
    );
    change(structures.map((item) => (item.id === active.id ? { ...item, footprint } : item)));
  }

  if (!imagery || !property.coordinates) {
    return (
      <p className={styles.notice}>
        An aerial image is unavailable for this property. Our team can review your roof through a
        free inspection.
      </p>
    );
  }

  return (
    <div className={styles.picker}>
      <div className={styles.heading}>
        <h3>
          {confirmationView
            ? 'We found your property'
            : readOnly
              ? 'Your selected roof'
              : 'Is this your roof?'}
        </h3>
        {confirmationView && <p>Check that the highlighted roof is your property.</p>}
        {!readOnly && (
          <p>
            Select your building on the aerial image. The dotted marker is the approximate address
            location.
          </p>
        )}
      </div>
      <div className={styles.mapShell}>
        <div
          ref={container}
          className={styles.map}
          role="region"
          aria-label="Aerial property map"
        />
        {!ready && !issue && (
          <p className={styles.mapLoading} role="status">
            Loading the aerial image…
          </p>
        )}
        <div className={styles.mapControls} aria-label="Map controls">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => map.current?.zoomIn({ duration: 0 })}
            disabled={!ready}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => map.current?.zoomOut({ duration: 0 })}
            disabled={!ready}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Center on property"
            onClick={() => {
              if (!map.current) return;
              if (structures.length) fitRoofs(map.current, structures);
              else if (property.coordinates)
                map.current.jumpTo({
                  center: [property.coordinates.longitude, property.coordinates.latitude],
                  zoom: publicRasterView(imagery).initialZoom,
                });
            }}
            disabled={!ready}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="6" />
              <path d="M12 2v4m0 12v4M2 12h4m12 0h4" />
            </svg>
          </button>
        </div>
      </div>
      <p className={styles.attribution}>
        Aerial imagery:{' '}
        <a href={safeLink(imagery.sourceUrl)} target="_blank" rel="noopener noreferrer">
          {imagery.label}
        </a>
        {imagery.acquisitionYear ? ` · ${imagery.acquisitionYear}` : ' · Imagery dates vary'}
        {imagery.acquisitionScope === 'address-point' ? ' at the approximate address point' : ''}
      </p>
      {issue && (
        <div className={styles.notice} role="status">
          <p>{issue}</p>
          <div className={styles.actions}>
            <button
              type="button"
              onClick={() => {
                setReady(false);
                setIssue(null);
                setEditing(false);
                editingRef.current = false;
                setTracing(false);
                setAttempt((current) => current + 1);
                setFailedImageryId(null);
              }}
            >
              Reload aerial map
            </button>
          </div>
        </div>
      )}
      {!readOnly && (
        <>
          <div className={styles.status} aria-live="polite">
            {tracing
              ? 'Tap each roof corner, then tap the first point to finish.'
              : adding
                ? 'Choose another building on the image, or trace its outline.'
                : structures.length
                  ? `${structures.length === 1 ? 'Main Roof selected' : `${structures.length} roofs selected`}. Confirm the outlines below.`
                  : 'Choose your roof to continue. No building has been selected automatically.'}
          </div>
          {structures.map((structure) => {
            const candidate = candidates.find((item) => item.id === structure.candidateId);
            return (
              <p key={structure.id} className={styles.attribution}>
                {structure.name} outline:{' '}
                {candidate?.sourceLabel ? (
                  <a
                    href={candidate.sourceUrl && safeLink(candidate.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {candidate.sourceLabel}
                    {candidate.sourceYear ? ` (${candidate.sourceYear})` : ''}
                  </a>
                ) : (
                  'confirmed or traced by you'
                )}
              </p>
            );
          })}
          {!editing && candidates.length > 0 && (
            <details className={styles.details}>
              <summary>Choose a building from the list</summary>
              <div className={styles.candidateList}>
                {candidates.map((candidate, index) => (
                  <button
                    key={candidate.id}
                    type="button"
                    disabled={disabled || !ready}
                    aria-pressed={structures.some((item) => item.candidateId === candidate.id)}
                    onClick={() => {
                      chooseCandidate(candidate);
                      map.current?.jumpTo({
                        center: [candidate.coordinates.longitude, candidate.coordinates.latitude],
                      });
                    }}
                  >
                    Building {index + 1}
                  </button>
                ))}
              </div>
            </details>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              disabled={disabled || !ready}
              onClick={toggleEditing}
              aria-expanded={editing}
            >
              {editing ? 'Done adjusting' : 'Adjust outline'}
            </button>
            {!editing && structures.length < 6 && (
              <button
                type="button"
                disabled={disabled || !ready}
                onClick={() => {
                  addingRef.current = !adding;
                  setAdding(!adding);
                }}
              >
                {adding ? 'Cancel extra roof' : '+ Add another roof'}
              </button>
            )}
          </div>
          {(editing || adding || !candidates.length) && (
            <div className={styles.editTools}>
              <p>
                {tracing
                  ? 'Keep the outline on the roof edge. Tap the first corner to close the shape.'
                  : 'Drag the white corners to match the roof. Tap an edge midpoint to add a corner.'}
              </p>
              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={disabled || !ready || structures.length >= 6}
                  onClick={tracing ? cancelTrace : traceRoof}
                >
                  {tracing ? 'Cancel tracing' : 'Trace a roof'}
                </button>
                <button
                  type="button"
                  disabled={disabled || !ready}
                  onClick={() => {
                    cancelTrace();
                    change(original.current);
                    setActiveId(original.current[0]?.id || null);
                  }}
                >
                  Reset outlines
                </button>
              </div>
              {editing && active && !tracing && (
                <details className={styles.details}>
                  <summary>Adjust a corner with buttons</summary>
                  <label className={styles.cornerLabel}>
                    Roof corner
                    <select
                      value={Math.min(corner, active.footprint.length - 2)}
                      onChange={(event) => setCorner(Number(event.target.value))}
                    >
                      {active.footprint.slice(0, -1).map((_, index) => (
                        <option key={index} value={index}>
                          Corner {index + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className={styles.nudge}>
                    {(['up', 'left', 'down', 'right'] as const).map((direction) => (
                      <button
                        key={direction}
                        type="button"
                        onClick={() => nudgeCorner(direction)}
                        aria-label={`Move corner ${direction}`}
                      >
                        {direction}
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
          {structures.length > 1 && (
            <div className={styles.structureList} aria-label="Selected roof outlines">
              {structures.map((structure) => (
                <div key={structure.id}>
                  <button
                    type="button"
                    aria-pressed={active?.id === structure.id}
                    onClick={() => {
                      setActiveId(structure.id);
                      if (editing) draw.current?.selectFeature(structure.id);
                      map.current?.jumpTo({ center: centerOf(structure.footprint) });
                    }}
                  >
                    {structure.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${structure.name}`}
                    disabled={disabled}
                    onClick={() => change(structures.filter((item) => item.id !== structure.id))}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className={styles.sourceNote}>
            Public outlines and aerial images may show an earlier building condition. Include only
            the roofs you want estimated.
          </p>
        </>
      )}
    </div>
  );
}
