'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { RoofProperty, RoofStructure } from '@/lib/estimator-contract';
import type { RoofMapConfiguration } from '@/lib/roof-map-provider';
import styles from './roof-map-provider.module.css';

const ArcGISRoofMap = dynamic(() => import('./arcgis-roof-map'), { ssr: false });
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
  confirmationView?: boolean;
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
  confirmationView = false,
}: PickerProps) {
  const [configuration, setConfiguration] = useState<RoofMapConfiguration | null>(null);
  const [editing, setEditing] = useState(false);
  const [arcgisFailed, setArcGISFailed] = useState(false);
  const [arcgisReady, setArcGISReady] = useState(false);
  const [measurementReady, setMeasurementReady] = useState(false);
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
          config?.provider === 'arcgis' &&
          typeof config.arcgisApiKey === 'string' &&
          config.arcgisApiKey.length >= 20
          ? {
              provider: 'arcgis' as const,
              arcgisApiKey: config.arcgisApiKey,
              measurementSwitchAllowed: true as const,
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

  const arcgisConfiguration = configuration?.provider === 'arcgis' ? configuration : null;
  const arcgis = Boolean(arcgisConfiguration && !arcgisFailed);
  const measurement = Boolean(configuration && (!arcgisConfiguration || editing || arcgisFailed));
  const selectedReady = measurement ? measurementReady : arcgisReady;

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
      {arcgisFailed && (
        <p role="status" className={styles.notice}>
          Satellite imagery is unavailable. The measurement map is available below; your selected
          roofs and request are saved.
        </p>
      )}
      {arcgis && arcgisConfiguration && (
        <div hidden={editing}>
          <ArcGISRoofMap
            property={property}
            structures={structures}
            address={address}
            apiKey={arcgisConfiguration.arcgisApiKey}
            active={active && !editing}
            onChange={onChange}
            onReadyChange={setArcGISReady}
            disabled={disabled}
            readOnly={readOnly}
            confirmationView={confirmationView}
            onFailure={() => {
              setArcGISFailed(true);
              setArcGISReady(false);
              setMeasurementReady(false);
            }}
            onEditRequested={
              !readOnly && arcgisConfiguration.measurementSwitchAllowed
                ? () => {
                    setMeasurementReady(false);
                    setEditing(true);
                  }
                : undefined
            }
          />
        </div>
      )}
      {measurement && (
        <div>
          <p className={styles.address}>{address}</p>
          {arcgis && (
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
            confirmationView={confirmationView}
          />
        </div>
      )}
    </div>
  );
}
