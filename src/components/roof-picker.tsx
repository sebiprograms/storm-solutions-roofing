'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { RoofProperty, RoofStructure } from '@/lib/estimator-contract';
import type { RoofMapConfiguration } from '@/lib/roof-map-provider';
import styles from './roof-map-provider.module.css';

const GoogleRoofMap = dynamic(() => import('./google-roof-map'), { ssr: false });
const MeasurementRoofMap = dynamic(() => import('./measurement-roof-map'), { ssr: false });
const fallback: RoofMapConfiguration = {
  provider: 'maplibre',
  measurementSwitchAllowed: false,
};

type PickerProps = {
  property: RoofProperty;
  structures: RoofStructure[];
  address: string;
  active: boolean;
  onChange: (structures: RoofStructure[]) => void;
  onReadyChange?: (ready: boolean) => void;
  disabled?: boolean;
  readOnly?: boolean;
};

/** Visual provider choice never supplies or changes measurement geometry. */
export default function RoofPicker({
  property,
  structures,
  address,
  active,
  onChange,
  onReadyChange,
  disabled = false,
  readOnly = false,
}: PickerProps) {
  const [configuration, setConfiguration] = useState<RoofMapConfiguration | null>(null);
  const [editing, setEditing] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [measurementReady, setMeasurementReady] = useState(false);
  const [googleInitialized, setGoogleInitialized] = useState(false);
  const request = useRef<Promise<RoofMapConfiguration> | null>(null);
  const readyCallback = useRef(onReadyChange);

  useEffect(() => {
    readyCallback.current = onReadyChange;
  }, [onReadyChange]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    request.current ??= fetch('/api/estimator/map-config', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) return fallback;
        const data = await response.json();
        const config = data?.configuration;
        return data.ok === true &&
          config?.provider === 'google' &&
          typeof config.googleMapsApiKey === 'string' &&
          config.googleMapsApiKey.length >= 20
          ? {
              provider: 'google' as const,
              googleMapsApiKey: config.googleMapsApiKey,
              measurementSwitchAllowed: config.measurementSwitchAllowed === true,
            }
          : fallback;
      })
      .catch(() => fallback);
    request.current.then((config) => {
      if (current) setConfiguration(config);
    });
    return () => {
      current = false;
    };
  }, [active]);

  const googleConfiguration = configuration?.provider === 'google' ? configuration : null;
  const google = Boolean(googleConfiguration && !googleFailed);
  const fallbackAllowed = !googleInitialized || googleConfiguration?.measurementSwitchAllowed;
  const measurement = Boolean(
    configuration && (!googleConfiguration || editing || (googleFailed && fallbackAllowed)),
  );
  const selectedReady = measurement ? measurementReady : googleReady;

  useEffect(() => {
    readyCallback.current?.(active && selectedReady);
  }, [active, selectedReady]);

  if (!configuration) {
    return (
      <div className={styles.provider}>
        <p className={styles.address}>{address}</p>
        <p role="status" className={styles.notice}>
          Loading your roof map…
        </p>
      </div>
    );
  }

  return (
    <div className={styles.provider}>
      {googleFailed && (
        <p role="status" className={styles.notice}>
          {fallbackAllowed
            ? 'Satellite imagery is unavailable. The measurement map is available below; your selected roofs and request are saved.'
            : 'Satellite imagery is unavailable. Your roof details are saved. Request a manual assessment below and our team can help.'}
        </p>
      )}
      {google && googleConfiguration && (
        <div hidden={editing}>
          <GoogleRoofMap
            property={property}
            structures={structures}
            address={address}
            apiKey={googleConfiguration.googleMapsApiKey}
            active={active && !editing}
            onChange={onChange}
            onReadyChange={setGoogleReady}
            disabled={disabled}
            readOnly={readOnly}
            onMapCreated={() => {
              setGoogleInitialized(true);
            }}
            onFailure={() => {
              setGoogleFailed(true);
              setGoogleReady(false);
            }}
            onEditRequested={
              !readOnly && googleConfiguration.measurementSwitchAllowed
                ? () => setEditing(true)
                : undefined
            }
          />
        </div>
      )}
      {measurement && (
        <div>
          <p className={styles.address}>{address}</p>
          {google && (
            <div className={styles.switcher}>
              <p className={styles.notice}>
                Measurement view uses public aerial imagery. Boundary changes are made here.
              </p>
              <button type="button" onClick={() => setEditing(false)} disabled={disabled}>
                Back to satellite view
              </button>
            </div>
          )}
          <MeasurementRoofMap
            property={property}
            structures={structures}
            onChange={onChange}
            onReadyChange={setMeasurementReady}
            disabled={disabled}
            readOnly={readOnly}
          />
        </div>
      )}
    </div>
  );
}
