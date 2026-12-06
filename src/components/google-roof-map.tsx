'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  PropertyCoordinates,
  RoofBuildingCandidate,
  RoofProperty,
  RoofStructure,
} from '@/lib/estimator-contract';
import {
  GoogleMapsLoadError,
  loadGoogleMaps,
  subscribeGoogleMapsAuthorizationFailure,
  type GoogleMapsFailure,
} from '@/lib/google-maps-loader';
import styles from './google-roof-map.module.css';

export type GoogleRoofMapProps = {
  property: RoofProperty;
  structures: RoofStructure[];
  address: string;
  apiKey: string;
  onChange: (structures: RoofStructure[]) => void;
  onReadyChange?: (ready: boolean) => void;
  onFailure?: (reason: GoogleMapsFailure) => void;
  onMapCreated?: () => void;
  onEditRequested?: () => void;
  disabled?: boolean;
  readOnly?: boolean;
  active?: boolean;
};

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

function path(points: PropertyCoordinates[]): google.maps.LatLngLiteral[] {
  return points.map((point) => ({ lat: point.latitude, lng: point.longitude }));
}

function labelPosition(points: PropertyCoordinates[]): google.maps.LatLngLiteral {
  const corners = points.slice(0, -1);
  return {
    lat: corners.reduce((sum, point) => sum + point.latitude, 0) / corners.length,
    lng: corners.reduce((sum, point) => sum + point.longitude, 0) / corners.length,
  };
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
  // Nearby outlines frame the search only; no building is selected by distance.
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
  instance: google.maps.Map,
  property: RoofProperty,
  candidates: RoofBuildingCandidate[],
  structures: RoofStructure[],
) {
  const points = framePoints(property, candidates, structures);
  if (!points.length) return;
  if (points.length === 1) {
    instance.setCenter({ lat: points[0].latitude, lng: points[0].longitude });
    instance.setZoom(18);
    return;
  }
  instance.fitBounds(
    {
      north: Math.max(...points.map((point) => point.latitude)),
      south: Math.min(...points.map((point) => point.latitude)),
      east: Math.max(...points.map((point) => point.longitude)),
      west: Math.min(...points.map((point) => point.longitude)),
    },
    38,
  );
  instance.setTilt(0);
  instance.setHeading(0);
}

function selectedLabel(
  library: google.maps.MapsLibrary,
  instance: google.maps.Map,
  structure: RoofStructure,
) {
  class RoofLabel extends library.OverlayView {
    private element: HTMLSpanElement | null = null;

    onAdd() {
      this.element = document.createElement('span');
      this.element.className = styles.roofLabel;
      this.element.textContent = structure.name;
      this.getPanes()?.floatPane.append(this.element);
    }

    draw() {
      const pixel = this.getProjection().fromLatLngToDivPixel(labelPosition(structure.footprint));
      if (!pixel || !this.element) return;
      this.element.style.left = `${pixel.x}px`;
      this.element.style.top = `${pixel.y}px`;
    }

    onRemove() {
      this.element?.remove();
      this.element = null;
    }
  }
  const label = new RoofLabel();
  label.setMap(instance);
  return label;
}

/** Identification only: every selectable vertex comes from the independent saved dataset. */
export default function GoogleRoofMap({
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
  active = true,
}: GoogleRoofMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<google.maps.Map | null>(null);
  const library = useRef<google.maps.MapsLibrary | null>(null);
  const overlays = useRef<(google.maps.Polygon | google.maps.OverlayView)[]>([]);
  const overlayListeners = useRef<google.maps.MapsEventListener[]>([]);
  const listeners = useRef<google.maps.MapsEventListener[]>([]);
  const mounted = useRef(false);
  const initializing = useRef(false);
  const generation = useRef({ value: 0 });
  const failed = useRef(false);
  const loadingTimeout = useRef<number | undefined>(undefined);
  const original = useRef(structures);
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

  function fail(reason: GoogleMapsFailure) {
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

  function clearOverlays() {
    overlayListeners.current.forEach((listener) => listener.remove());
    overlayListeners.current = [];
    overlays.current.forEach((overlay) => overlay.setMap(null));
    overlays.current = [];
  }

  function chooseCandidate(candidate: RoofBuildingCandidate) {
    const current = data.current;
    if (current.disabled || current.readOnly || !current.active || failed.current) return;
    const existing = current.structures.find((item) => item.candidateId === candidate.id);
    if (existing) {
      fitProperty(instance.current!, current.property, current.candidates, [existing]);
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
    const unsubscribe = subscribeGoogleMapsAuthorizationFailure(() => fail('authorization'));
    return () => {
      mounted.current = false;
      generationState.value++;
      initializing.current = false;
      unsubscribe();
      window.clearTimeout(loadingTimeout.current);
      clearOverlays();
      listeners.current.forEach((listener) => listener.remove());
      listeners.current = [];
      instance.current = null;
      library.current = null;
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
    initializing.current = true;
    const currentGeneration = ++generation.current.value;
    void loadGoogleMaps(apiKey)
      .then((maps) => {
        if (
          !mounted.current ||
          generation.current.value !== currentGeneration ||
          !container.current
        )
          return;
        if (!data.current.active || failed.current) {
          initializing.current = false;
          return;
        }
        const location = data.current.property.coordinates;
        if (!location) return;
        library.current = maps;
        const map = new maps.Map(container.current, {
          center: { lat: location.latitude, lng: location.longitude },
          zoom: 18,
          minZoom: 15,
          maxZoom: 21,
          mapTypeId: 'satellite',
          renderingType: maps.RenderingType.RASTER,
          tilt: 0,
          heading: 0,
          tiltInteractionEnabled: false,
          headingInteractionEnabled: false,
          gestureHandling: 'cooperative',
          scrollwheel: false,
          keyboardShortcuts: true,
          mapTypeControl: false,
          streetViewControl: false,
          rotateControl: false,
          fullscreenControl: false,
          scaleControl: true,
          zoomControl: true,
          clickableIcons: false,
        });
        instance.current = map;
        data.current.onMapCreated?.();
        listeners.current.push(
          map.addListener('tilesloaded', () => {
            if (!mounted.current || failed.current) return;
            window.clearTimeout(loadingTimeout.current);
            setReady(true);
          }),
        );
        loadingTimeout.current = window.setTimeout(() => fail('timeout'), 20_000);
        fitProperty(map, data.current.property, data.current.candidates, data.current.structures);
      })
      .catch((error: unknown) => {
        if (!mounted.current || generation.current.value !== currentGeneration) return;
        fail(error instanceof GoogleMapsLoadError ? error.reason : 'load');
      });
  }, [active, apiKey, property.coordinates]);

  useEffect(() => {
    if (active) onReadyChange?.(ready && !failed.current);
  }, [ready, active, onReadyChange]);

  useEffect(() => {
    const map = instance.current;
    const maps = library.current;
    if (!ready || !map || !maps) return;
    clearOverlays();
    const selectedIds = new Set(structures.map((structure) => structure.candidateId));
    for (const candidate of candidates) {
      if (selectedIds.has(candidate.id)) continue;
      const polygon = new maps.Polygon({
        map,
        paths: path(candidate.footprint),
        strokeColor: '#d8ebde',
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor: '#41b36c',
        fillOpacity: 0.1,
        editable: false,
        draggable: false,
        clickable: !disabled && !readOnly && active,
        zIndex: 1,
      });
      overlays.current.push(polygon);
      overlayListeners.current.push(polygon.addListener('click', () => chooseCandidate(candidate)));
    }
    for (const structure of structures.filter((item) => validRing(item.footprint))) {
      const polygon = new maps.Polygon({
        map,
        paths: path(structure.footprint),
        strokeColor: '#9cf2b7',
        strokeOpacity: 1,
        strokeWeight: 3,
        fillColor: '#41b36c',
        fillOpacity: 0.3,
        editable: false,
        draggable: false,
        clickable: false,
        zIndex: 2,
      });
      overlays.current.push(polygon, selectedLabel(maps, map, structure));
    }
  }, [ready, candidates, structures, disabled, readOnly, active]);

  useEffect(() => {
    const map = instance.current;
    if (!map || !container.current) return;
    const observer = new ResizeObserver((entries) => {
      if (entries[0]?.contentRect.width && data.current.active)
        fitProperty(map, data.current.property, data.current.candidates, data.current.structures);
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    if (active && ready && instance.current) {
      const current = data.current;
      fitProperty(instance.current, current.property, current.candidates, current.structures);
    }
  }, [active, ready, framingKey]);

  return (
    <section className={styles.picker} aria-label="Satellite roof identification">
      <div className={styles.heading}>
        <h3>{readOnly ? 'Your selected roof' : 'Is this your roof?'}</h3>
        <p className={styles.address}>{address}</p>
        {!readOnly && (
          <p>Select your building outline. The outlines come from independent public data.</p>
        )}
      </div>
      <div
        ref={container}
        className={styles.map}
        role="region"
        aria-label="Google satellite property map"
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
            Google imagery is for identifying the property. Measurements use the independently
            sourced outline and your slope selection. If an outline does not match, request an
            inspection{onEditRequested ? ' or use the separate measurement view' : ''}.
          </p>
        </>
      )}
    </section>
  );
}
