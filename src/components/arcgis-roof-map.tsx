'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl';
import type {
  PropertyCoordinates,
  RoofBuildingCandidate,
  RoofProperty,
  RoofStructure,
} from '@/lib/estimator-contract';
import {
  ARCGIS_BASEMAP_STYLE,
  ARCGIS_PROPERTY_ZOOM,
  arcgisIdentificationStyle,
  arcgisImageryMaxZoom,
  arcgisMapFailure,
  type ArcGISMapFailure,
} from '@/lib/arcgis-map';
import 'maplibre-gl/dist/maplibre-gl.css';
import styles from './arcgis-roof-map.module.css';

export type ArcGISRoofMapProps = {
  property: RoofProperty;
  structures: RoofStructure[];
  address: string;
  apiKey: string;
  onChange: (structures: RoofStructure[]) => void;
  onReadyChange?: (ready: boolean) => void;
  onFailure?: (reason: ArcGISMapFailure) => void;
  onMapCreated?: () => void;
  onEditRequested?: () => void;
  disabled?: boolean;
  readOnly?: boolean;
  confirmationView?: boolean;
  active?: boolean;
};

const CANDIDATES = 'roof-candidates';
const CANDIDATE_FILL = 'roof-candidates-fill';
const SELECTED = 'roof-selected';

function validRing(points: PropertyCoordinates[]) {
  return (
    points.length >= 4 &&
    points.length <= 500 &&
    points.every(
      (point) =>
        Number.isFinite(point.latitude) &&
        Number.isFinite(point.longitude) &&
        Math.abs(point.latitude) < 85 &&
        Math.abs(point.longitude) <= 180,
    )
  );
}

function polygon(id: string, points: PropertyCoordinates[]) {
  return {
    type: 'Feature' as const,
    id,
    properties: { candidateId: id },
    geometry: {
      type: 'Polygon' as const,
      // Identification does not round, adjust or derive the saved public geometry.
      coordinates: [points.map((point) => [point.longitude, point.latitude])],
    },
  };
}

function labelPosition(points: PropertyCoordinates[]): [number, number] {
  const corners = points.slice(0, -1);
  return [
    corners.reduce((sum, point) => sum + point.longitude, 0) / corners.length,
    corners.reduce((sum, point) => sum + point.latitude, 0) / corners.length,
  ];
}

function framePoints(
  property: RoofProperty,
  candidates: RoofBuildingCandidate[],
  structures: RoofStructure[],
) {
  const selected = structures.filter((item) => validRing(item.footprint));
  if (selected.length) return selected.flatMap((item) => item.footprint);
  const location = property.coordinates;
  if (!location) return [];
  const nearby = [...candidates]
    .sort(
      (a, b) =>
        (a.coordinates.latitude - location.latitude) ** 2 +
        ((a.coordinates.longitude - location.longitude) *
          Math.cos((location.latitude * Math.PI) / 180)) **
          2 -
        ((b.coordinates.latitude - location.latitude) ** 2 +
          ((b.coordinates.longitude - location.longitude) *
            Math.cos((location.latitude * Math.PI) / 180)) **
            2),
    )
    .slice(0, 5);
  return [location, ...nearby.flatMap((item) => item.footprint)];
}

function fitProperty(
  map: MapLibreMap,
  property: RoofProperty,
  candidates: RoofBuildingCandidate[],
  structures: RoofStructure[],
) {
  const points = framePoints(property, candidates, structures);
  if (!points.length) return;
  if (points.length === 1) {
    map.jumpTo({
      center: [points[0].longitude, points[0].latitude],
      zoom: Math.min(ARCGIS_PROPERTY_ZOOM, map.getMaxZoom()),
      pitch: 0,
      bearing: 0,
    });
    return;
  }
  map.fitBounds(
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
    {
      padding: { top: 40, left: 36, right: 36, bottom: 72 },
      maxZoom: Math.min(19, map.getMaxZoom()),
      duration: 0,
    },
  );
}

/** ArcGIS identifies buildings; all selectable boundaries come from independent datasets. */
export default function ArcGISRoofMap({
  property,
  structures,
  address,
  apiKey,
  onChange,
  onReadyChange,
  onFailure,
  onMapCreated,
  onEditRequested,
  disabled = false,
  readOnly = false,
  confirmationView = false,
  active = true,
}: ArcGISRoofMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<MapLibreMap | null>(null);
  const markerClass = useRef<typeof import('maplibre-gl').Marker | null>(null);
  const labels = useRef<Marker[]>([]);
  const mounted = useRef(false);
  const initializing = useRef(false);
  const generation = useRef({ value: 0 });
  const failed = useRef(false);
  const basemapApplied = useRef(false);
  const loadingTimeout = useRef<number | undefined>(undefined);
  const original = useRef(structures);
  const originalCandidates = useRef(property.candidates);
  const adding = useRef(false);
  const [addingRoof, setAddingRoof] = useState(false);
  const [ready, setReady] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const candidates = useMemo(
    () => (property.candidates || []).filter((candidate) => validRing(candidate.footprint)),
    [property.candidates],
  );
  const framingKey = JSON.stringify({
    location: property.coordinates,
    candidates: structures.length ? [] : candidates.map((candidate) => candidate.footprint),
    structures: structures.map((structure) => [structure.id, structure.footprint]),
  });
  const data = useRef({
    property,
    candidates,
    structures,
    onChange,
    onReadyChange,
    onFailure,
    onMapCreated,
    disabled,
    readOnly,
    active,
  });

  useEffect(() => {
    if (originalCandidates.current !== property.candidates) {
      original.current = structures;
      originalCandidates.current = property.candidates;
    }
    data.current = {
      property,
      candidates,
      structures,
      onChange,
      onReadyChange,
      onFailure,
      onMapCreated,
      disabled,
      readOnly,
      active,
    };
  }, [
    property,
    candidates,
    structures,
    onChange,
    onReadyChange,
    onFailure,
    onMapCreated,
    disabled,
    readOnly,
    active,
  ]);

  function fail(reason: ArcGISMapFailure) {
    if (failed.current || !mounted.current) return;
    failed.current = true;
    window.clearTimeout(loadingTimeout.current);
    setReady(false);
    setIssue(
      'Satellite imagery is unavailable. Your roof selection and saved details are preserved.',
    );
    if (data.current.active) data.current.onReadyChange?.(false);
    data.current.onFailure?.(reason);
  }

  function chooseCandidate(candidate: RoofBuildingCandidate) {
    const current = data.current;
    if (current.disabled || current.readOnly || !current.active || failed.current) return;
    const existing = current.structures.find((item) => item.candidateId === candidate.id);
    if (existing) {
      if (instance.current)
        fitProperty(instance.current, current.property, current.candidates, [existing]);
      return;
    }
    const structure: RoofStructure = {
      id: crypto.randomUUID(),
      name:
        adding.current && current.structures.length
          ? `Roof ${current.structures.length + 1}`
          : 'Main Roof',
      candidateId: candidate.id,
      footprint: candidate.footprint,
      slope: 'medium',
    };
    const next =
      adding.current && current.structures.length
        ? [...current.structures, structure]
        : [structure];
    if (next.length > 6) return;
    data.current.structures = next;
    current.onChange(next);
    adding.current = false;
    setAddingRoof(false);
    if (instance.current) fitProperty(instance.current, current.property, current.candidates, next);
  }

  useEffect(() => {
    mounted.current = true;
    const generationState = generation.current;
    return () => {
      mounted.current = false;
      generationState.value++;
      initializing.current = false;
      window.clearTimeout(loadingTimeout.current);
      labels.current.forEach((label) => label.remove());
      labels.current = [];
      instance.current?.remove();
      instance.current = null;
    };
  }, []);

  useEffect(() => {
    if (
      !active ||
      !container.current ||
      !property.coordinates ||
      instance.current ||
      initializing.current ||
      failed.current
    )
      return;
    if (!apiKey.trim()) {
      fail('authorization');
      return;
    }
    initializing.current = true;
    const currentGeneration = ++generation.current.value;
    loadingTimeout.current = window.setTimeout(() => fail('timeout'), 20_000);
    void (async () => {
      const [maplibre, arcgis] = await Promise.all([
        import('maplibre-gl'),
        import('@esri/maplibre-arcgis'),
      ]);
      if (!mounted.current || generation.current.value !== currentGeneration) return;
      if (!data.current.active) {
        initializing.current = false;
        window.clearTimeout(loadingTimeout.current);
        return;
      }
      // Use the documented instance API to catch errors and avoid applying a late style to a removed map.
      const basemap = new arcgis.BasemapStyle({
        style: ARCGIS_BASEMAP_STYLE,
        token: apiKey,
        attributionControl: { compact: false, collapsed: false },
      });
      basemap.on('BasemapStyleError', (error) => {
        if (generation.current.value === currentGeneration) fail(arcgisMapFailure(error));
      });
      const style = await basemap.loadStyle();
      if (!mounted.current || generation.current.value !== currentGeneration || failed.current)
        return;
      if (!data.current.active || !container.current) {
        initializing.current = false;
        window.clearTimeout(loadingTimeout.current);
        return;
      }
      const location = data.current.property.coordinates;
      if (!style || !location) {
        fail('load');
        return;
      }
      const identificationStyle = arcgisIdentificationStyle(style);
      basemap.style = identificationStyle;
      maplibre.setWorkerUrl(`/vendor/maplibre/${maplibre.getVersion()}/maplibre-gl-worker.mjs`);
      const map = new maplibre.Map({
        container: container.current,
        style: { version: 8, sources: {}, layers: [] },
        center: [location.longitude, location.latitude],
        zoom: ARCGIS_PROPERTY_ZOOM,
        minZoom: 15,
        maxZoom: arcgisImageryMaxZoom(identificationStyle),
        maxPitch: 0,
        pitch: 0,
        bearing: 0,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        cooperativeGestures: true,
        attributionControl: false,
      });
      instance.current = map;
      markerClass.current = maplibre.Marker;
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(new maplibre.ScaleControl({ unit: 'imperial' }), 'top-left');
      map.on('error', (event) => fail(arcgisMapFailure(event.error)));
      map.on('idle', () => {
        if (
          !mounted.current ||
          failed.current ||
          !basemapApplied.current ||
          !map.isStyleLoaded() ||
          !map.areTilesLoaded()
        )
          return;
        const raster = Object.values(map.getStyle().sources).some(
          (source) => source.type === 'raster',
        );
        if (!raster) return;
        window.clearTimeout(loadingTimeout.current);
        setReady(true);
      });
      map.on('click', (event) => {
        if (!map.getLayer(CANDIDATE_FILL)) return;
        const feature = map.queryRenderedFeatures(event.point, { layers: [CANDIDATE_FILL] })[0];
        const candidate = data.current.candidates.find(
          (item) => item.id === feature?.properties?.candidateId,
        );
        if (candidate) chooseCandidate(candidate);
      });
      map.on('mousemove', (event) => {
        const current = data.current;
        map.getCanvas().style.cursor =
          !current.disabled &&
          !current.readOnly &&
          current.active &&
          map.getLayer(CANDIDATE_FILL) &&
          map.queryRenderedFeatures(event.point, { layers: [CANDIDATE_FILL] }).length
            ? 'pointer'
            : '';
      });
      basemapApplied.current = true;
      basemap.applyTo(map, { diff: false });
      data.current.onMapCreated?.();
      fitProperty(map, data.current.property, data.current.candidates, data.current.structures);
    })().catch((error: unknown) => {
      if (mounted.current && generation.current.value === currentGeneration)
        fail(arcgisMapFailure(error));
    });
  }, [active, apiKey, property.coordinates]);

  useEffect(() => {
    if (active) onReadyChange?.(ready && !failed.current);
    else instance.current?.stop();
  }, [ready, active, onReadyChange]);

  useEffect(() => {
    const map = instance.current;
    const MarkerConstructor = markerClass.current;
    if (!ready || !map || !MarkerConstructor) return;
    const selectedIds = new Set(structures.map((structure) => structure.candidateId));
    const candidateData = {
      type: 'FeatureCollection' as const,
      features: candidates
        .filter((candidate) => !selectedIds.has(candidate.id))
        .map((candidate) => polygon(candidate.id, candidate.footprint)),
    };
    const selectedData = {
      type: 'FeatureCollection' as const,
      features: structures
        .filter((structure) => validRing(structure.footprint))
        .map((structure) => polygon(structure.id, structure.footprint)),
    };
    if (!map.getSource(CANDIDATES)) {
      map.addSource(CANDIDATES, { type: 'geojson', data: candidateData });
      map.addLayer({
        id: CANDIDATE_FILL,
        type: 'fill',
        source: CANDIDATES,
        paint: { 'fill-color': '#41b36c', 'fill-opacity': 0.04 },
      });
      map.addLayer({
        id: 'roof-candidates-line',
        type: 'line',
        source: CANDIDATES,
        paint: { 'line-color': '#d8ebde', 'line-width': 1.5, 'line-opacity': 0.4 },
      });
      map.addSource(SELECTED, { type: 'geojson', data: selectedData });
      map.addLayer({
        id: 'roof-selected-fill',
        type: 'fill',
        source: SELECTED,
        paint: { 'fill-color': '#41b36c', 'fill-opacity': 0.3 },
      });
      map.addLayer({
        id: 'roof-selected-line',
        type: 'line',
        source: SELECTED,
        paint: { 'line-color': '#9cf2b7', 'line-width': 3 },
      });
    } else {
      (map.getSource(CANDIDATES) as GeoJSONSource).setData(candidateData);
      (map.getSource(SELECTED) as GeoJSONSource).setData(selectedData);
    }
    map.setPaintProperty(CANDIDATE_FILL, 'fill-opacity', structures.length ? 0.04 : 0.1);
    map.setPaintProperty('roof-candidates-line', 'line-opacity', structures.length ? 0.4 : 1);
    map.setPaintProperty('roof-candidates-line', 'line-width', structures.length ? 1.5 : 2);
    labels.current.forEach((label) => label.remove());
    labels.current = structures
      .filter((structure) => validRing(structure.footprint))
      .map((structure) => {
        const element = document.createElement('span');
        element.className = styles.roofLabel;
        element.textContent = structure.name;
        element.setAttribute('aria-hidden', 'true');
        return new MarkerConstructor({ element })
          .setLngLat(labelPosition(structure.footprint))
          .addTo(map);
      });
  }, [ready, candidates, structures]);

  useEffect(() => {
    const map = instance.current;
    if (!map || !container.current) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]?.contentRect.width && data.current.active) map.resize();
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    if (active && ready && instance.current) {
      instance.current.resize();
      const current = data.current;
      fitProperty(instance.current, current.property, current.candidates, current.structures);
    }
  }, [active, ready, framingKey]);

  return (
    <section className={styles.picker} aria-label="Satellite roof identification">
      <div className={styles.heading}>
        <h3>
          {confirmationView
            ? 'We found your property'
            : readOnly
              ? 'Your selected roof'
              : 'Is this your roof?'}
        </h3>
        <p className={styles.address}>{address}</p>
        {confirmationView && <p>Check that the highlighted roof is your property.</p>}
        {!readOnly && (
          <p>Select your building outline. The outlines come from independent public data.</p>
        )}
      </div>
      <div
        ref={container}
        className={styles.map}
        role="region"
        aria-label="ArcGIS satellite property map"
      />
      {!ready && !issue && (
        <p className={styles.notice} role="status">
          Loading satellite imagery…
        </p>
      )}
      {issue && (
        <p className={styles.notice} role="status">
          {issue}
        </p>
      )}
      {!readOnly && (
        <>
          <p className={styles.status} aria-live="polite">
            {addingRoof
              ? 'Select another existing building outline.'
              : structures.length
                ? `${structures.length === 1 ? 'Main Roof selected' : `${structures.length} roofs selected`}. Confirm the outlines below.`
                : 'Choose your roof to continue. No building has been selected automatically.'}
          </p>
          {candidates.length > 0 && (
            <details className={styles.details}>
              <summary>Choose a building from the list</summary>
              <div className={styles.candidateList}>
                {candidates.map((candidate, index) => (
                  <button
                    key={candidate.id}
                    type="button"
                    disabled={disabled || !ready || !active}
                    aria-pressed={structures.some(
                      (structure) => structure.candidateId === candidate.id,
                    )}
                    onClick={() => chooseCandidate(candidate)}
                  >
                    Building {index + 1}
                  </button>
                ))}
              </div>
            </details>
          )}
          <div className={styles.actions}>
            {structures.length < 6 && candidates.length > 0 && (
              <button
                type="button"
                disabled={disabled || !ready || !active}
                aria-pressed={addingRoof}
                onClick={() => {
                  adding.current = !adding.current;
                  setAddingRoof(adding.current);
                }}
              >
                {addingRoof ? 'Cancel extra roof' : '+ Add another roof'}
              </button>
            )}
            {structures.length > 0 && (
              <button
                type="button"
                disabled={disabled || !ready || !active}
                onClick={() => {
                  data.current.structures = original.current;
                  onChange(original.current);
                }}
              >
                Reset selection
              </button>
            )}
            {onEditRequested && (
              <button type="button" disabled={disabled || !active} onClick={onEditRequested}>
                Adjust outline in measurement view
              </button>
            )}
          </div>
          {structures.length > 0 && (
            <div className={styles.structureList} aria-label="Selected roof outlines">
              {structures.map((structure) => (
                <div key={structure.id}>
                  <span>{structure.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${structure.name}`}
                    disabled={disabled || !active}
                    onClick={() => {
                      const next = structures.filter((item) => item.id !== structure.id);
                      data.current.structures = next;
                      onChange(next);
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className={styles.sourceNote}>
            ArcGIS imagery is for identifying the property. Measurements use the independently
            sourced outline and your slope selection. If an outline does not match, request an
            inspection{onEditRequested ? ' or use the separate measurement view' : ''}.
          </p>
        </>
      )}
    </section>
  );
}
