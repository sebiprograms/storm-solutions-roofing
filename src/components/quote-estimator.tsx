'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import dynamic from 'next/dynamic';
import {
  propertyAddressSchema,
  roofMaterials,
  roofSlopes,
  type EstimatorSnapshot,
  type RoofMaterial,
  type RoofProperty,
  type RoofSlope,
  type RoofStructure,
} from '@/lib/estimator-contract';
import { collectLeadAttribution } from '@/lib/lead-attribution';
import type { AddressSuggestion } from '@/lib/address-search-contract';
import { site } from '@/lib/site';
import {
  PROPERTY_MATCH_VERSION,
  canRetryFailedPropertyMatch,
  isLegacyPublicProperty,
  shouldRefreshPropertyMatch,
} from '@/lib/property-match-policy';
import { AddressAutocomplete } from './address-autocomplete';
import styles from './quote-estimator.module.css';

const RoofPicker = dynamic(() => import('./roof-picker'), {
  ssr: false,
  loading: () => (
    <p className={styles.loading} role="status">
      Opening the aerial map…
    </p>
  ),
});

const QuoteContext = createContext<{
  openQuote: (event: MouseEvent<HTMLButtonElement>) => void;
  isOpen: boolean;
} | null>(null);

type FormFields = {
  name: string;
  email: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  consent: boolean;
  website: string;
};

type ApiResult = {
  ok: boolean;
  active?: boolean;
  estimation?: EstimatorSnapshot;
  message?: string;
  errors?: Record<string, string>;
};

const initialFields: FormFields = {
  name: '',
  email: '',
  phone: '',
  line1: '',
  city: '',
  state: 'TX',
  postalCode: '',
  consent: false,
  website: '',
};

async function estimatorRequest(path: string, body?: object, signal?: AbortSignal) {
  const response = await fetch(`/api/estimator/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    ...(body === undefined
      ? {}
      : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          keepalive: path === 'leads',
        }),
    signal,
  });
  let data: ApiResult;
  try {
    data = (await response.json()) as ApiResult;
  } catch {
    throw new Error('Please try again, or call us to discuss your roof.');
  }
  return { response, data };
}

function safeSourceUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function isMatchedRoof(property: RoofProperty | null | undefined, structures: RoofStructure[]) {
  const match = property?.propertyMatch;
  if (
    match?.status !== 'matched' ||
    match.confidence !== 'high' ||
    !match.selectedCandidateId ||
    structures.length !== 1 ||
    structures[0].candidateId !== match.selectedCandidateId
  )
    return false;
  const candidate = property?.candidates?.find((item) => item.id === match.selectedCandidateId);
  const selected = structures[0].footprint;
  return Boolean(
    candidate &&
      candidate.footprint.length === selected.length &&
      candidate.footprint.every(
        (point, index) =>
          point.latitude === selected[index].latitude &&
          point.longitude === selected[index].longitude,
      ),
  );
}

function BuildingOutline({ property }: { property: RoofProperty }) {
  const coordinates = property.footprint
    ?.slice(0, 2000)
    .filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
  if (!coordinates || coordinates.length < 3) return null;
  const latitude = coordinates.reduce((sum, point) => sum + point.latitude, 0) / coordinates.length;
  const longitudeScale = Math.cos((latitude * Math.PI) / 180);
  const points = coordinates.map((point) => ({
    x: point.longitude * longitudeScale,
    y: -point.latitude,
  }));
  const left = Math.min(...points.map((point) => point.x));
  const top = Math.min(...points.map((point) => point.y));
  const width = Math.max(...points.map((point) => point.x)) - left;
  const height = Math.max(...points.map((point) => point.y)) - top;
  if (width <= 0 || height <= 0) return null;
  const scale = Math.min(280 / width, 180 / height);
  const offsetX = (320 - width * scale) / 2;
  const offsetY = (220 - height * scale) / 2;
  const outline = points
    .map(
      (point) =>
        `${((point.x - left) * scale + offsetX).toFixed(2)},${((point.y - top) * scale + offsetY).toFixed(2)}`,
    )
    .join(' ');

  return (
    <figure className={styles.outline}>
      <svg viewBox="0 0 320 220" role="img" aria-labelledby="quote-building-outline-title">
        <title id="quote-building-outline-title">Mapped building outline for this property</title>
        <polygon points={outline} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption>Mapped building outline</figcaption>
    </figure>
  );
}

function SourceAttribution({ property }: { property: RoofProperty }) {
  const sources = property.attribution.filter((source) => safeSourceUrl(source.url));
  if (!sources.length) return null;
  return (
    <p className={styles.attribution}>
      Property data:{' '}
      {sources.map((source, index) => (
        <span key={`${source.url}-${source.label}`}>
          {index ? ' · ' : ''}
          <a href={safeSourceUrl(source.url)} target="_blank" rel="noopener noreferrer">
            {source.label}
          </a>
        </span>
      ))}
    </p>
  );
}

function ErrorText({ name, errors }: { name: string; errors: Record<string, string> }) {
  return errors[name] ? (
    <p id={`quote-${name.replaceAll('.', '-')}-error`} className={styles.fieldError}>
      {errors[name]}
    </p>
  ) : null;
}

function SlopeChoices({
  value,
  onChange,
  disabled,
}: {
  value: RoofSlope;
  onChange: (value: RoofSlope) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className={styles.slopes} disabled={disabled}>
      <legend>Roof slope</legend>
      <div className={styles.slopeOptions}>
        {roofSlopes.map((slope) => {
          const peak =
            slope.value === 'flat'
              ? 40
              : slope.value === 'shallow'
                ? 27
                : slope.value === 'medium'
                  ? 17
                  : 7;
          return (
            <label key={slope.value} className={styles.slopeOption}>
              <input
                type="radio"
                name="roof-slope"
                value={slope.value}
                checked={value === slope.value}
                onChange={() => onChange(slope.value)}
              />
              <svg viewBox="0 0 90 55" fill="none" aria-hidden="true">
                <path
                  d={`M10 41 45 ${peak} 80 41`}
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <path d="M18 39v10h54V39" stroke="currentColor" strokeWidth="1.2" opacity=".6" />
                <path
                  d={`M17 39 45 ${peak + 5} 73 39`}
                  stroke="currentColor"
                  strokeWidth="1"
                  opacity=".3"
                />
              </svg>
              <span>{slope.label}</span>
              <small>{slope.value === 'medium' ? 'Suggested' : '\u00a0'}</small>
            </label>
          );
        })}
      </div>
      <p className={styles.small}>
        Choose the closest shape. The slope is an assumption, subject to inspection.
      </p>
    </fieldset>
  );
}

export function QuoteTrigger({
  className,
  children,
  floating = false,
}: {
  className?: string;
  children: ReactNode;
  floating?: boolean;
}) {
  const context = useContext(QuoteContext);
  if (!context) return null;
  return (
    <button
      type="button"
      className={className}
      data-quote-floating={floating || undefined}
      hidden={context.isOpen}
      aria-haspopup="dialog"
      aria-controls="roof-quote-dialog"
      aria-expanded={context.isOpen}
      onClick={context.openQuote}
    >
      {children}
    </button>
  );
}

export function QuoteEstimator({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const sessionRequest = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const requestId = useRef<string | null>(null);
  const startedAt = useRef(0);
  const lookupAttemptedFor = useRef<string | null>(null);
  const matchRefreshAttemptedFor = useRef<string | null>(null);
  const attribution = useRef<ReturnType<typeof collectLeadAttribution> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [phase, setPhase] = useState<'checking' | 'capture' | 'active'>('checking');
  const [snapshot, setSnapshot] = useState<EstimatorSnapshot | null>(null);
  const [fields, setFields] = useState(initialFields);
  const [addressConfiguration, setAddressConfiguration] = useState<{
    enabled: boolean;
    available: boolean;
  } | null>(null);
  const [addressConfigurationFailed, setAddressConfigurationFailed] = useState(false);
  const [addressConfigurationRetry, setAddressConfigurationRetry] = useState(0);
  const [addressSelection, setAddressSelection] = useState<AddressSuggestion | null>(null);
  const [addressSearching, setAddressSearching] = useState(false);
  const [pending, setPending] = useState<'lead' | 'property' | 'estimate' | 'manual' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [material, setMaterial] = useState<RoofMaterial>('asphalt-shingles');
  const [slope, setSlope] = useState<RoofSlope>('medium');
  const [structures, setStructures] = useState<RoofStructure[]>([]);
  const [slopeStructureId, setSlopeStructureId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [editingEstimate, setEditingEstimate] = useState(false);
  const [footprintConfirmed, setFootprintConfirmed] = useState(false);
  const [propertyChoice, setPropertyChoice] = useState<'review' | 'confirmed' | 'manual'>('manual');

  useEffect(() => {
    attribution.current ??= collectLeadAttribution(
      new URL(window.location.href),
      document.referrer,
    );
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    void (async () => {
      try {
        const response = await fetch('/api/estimator/addresses', {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const data: unknown = await response.json();
        if (
          !response.ok ||
          !data ||
          typeof data !== 'object' ||
          !('ok' in data) ||
          data.ok !== true ||
          !('enabled' in data) ||
          typeof data.enabled !== 'boolean' ||
          !('available' in data) ||
          typeof data.available !== 'boolean'
        )
          throw new Error('Address configuration unavailable.');
        if (active) setAddressConfiguration({ enabled: data.enabled, available: data.available });
      } catch {
        if (active) setAddressConfigurationFailed(true);
      } finally {
        window.clearTimeout(timeout);
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [addressConfigurationRetry, isOpen]);

  const applySnapshot = useCallback((value: EstimatorSnapshot) => {
    setSnapshot(value);
    setPhase('active');
    setErrors({});
    setMessage(null);
    setEditingEstimate(false);
    if (value.estimate) setMaterial(value.estimate.material);
    if (value.stage === 'property_located') {
      const selected =
        value.property?.structures ||
        (value.property?.status === 'located' && value.property.footprint
          ? [
              {
                id: 'main-roof',
                name: 'Main Roof',
                footprint: value.property.footprint,
                slope: 'medium' as const,
              },
            ]
          : []);
      setStructures(selected);
      setPropertyChoice(isMatchedRoof(value.property, selected) ? 'review' : 'manual');
      setSlope(selected[0]?.slope || 'medium');
      setSlopeStructureId(selected[0]?.id || null);
      setFootprintConfirmed(false);
    }
  }, []);

  const handleFailure = useCallback((status: number, data: ApiResult, fallback: string) => {
    if (status === 401) {
      setSnapshot(null);
      setPhase('capture');
      requestId.current = null;
      startedAt.current = Date.now();
      setMessage('Your estimate session has expired. Submit your details again to continue.');
    } else {
      setMessage(data.message || fallback);
    }
    setErrors(data.errors || {});
  }, []);

  const lookupProperty = useCallback(
    async (retry = false) => {
      setPending('property');
      setMessage(null);
      try {
        const { response, data } = await estimatorRequest('property', retry ? { retry: true } : {});
        if (response.ok && data.ok && data.estimation) applySnapshot(data.estimation);
        else
          handleFailure(
            response.status,
            data,
            'We could not check this property right now. Your request is saved.',
          );
      } catch {
        setMessage(
          'We could not check this property right now. Your request is saved. Try again or call us.',
        );
      } finally {
        setPending(null);
      }
    },
    [applySnapshot, handleFailure],
  );

  useEffect(() => {
    if (
      isOpen &&
      phase === 'active' &&
      pending === null &&
      snapshot?.stage === 'lead_saved' &&
      lookupAttemptedFor.current !== snapshot.leadId
    ) {
      lookupAttemptedFor.current = snapshot.leadId;
      void lookupProperty();
    }
  }, [isOpen, phase, pending, snapshot?.leadId, snapshot?.stage, lookupProperty]);

  useEffect(() => {
    if (
      !isOpen ||
      phase !== 'active' ||
      pending !== null ||
      !snapshot ||
      propertyChoice === 'confirmed' ||
      footprintConfirmed ||
      structures.length > 0 ||
      !shouldRefreshPropertyMatch(snapshot)
    )
      return;
    const revision = `${snapshot.leadId}:${PROPERTY_MATCH_VERSION}`;
    if (matchRefreshAttemptedFor.current === revision) return;
    matchRefreshAttemptedFor.current = revision;
    void lookupProperty(true);
  }, [
    isOpen,
    phase,
    pending,
    snapshot,
    propertyChoice,
    footprintConfirmed,
    structures.length,
    lookupProperty,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const previousBody = document.body.style.overflow;
    const previousRoot = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousRoot;
    };
  }, [isOpen]);

  function closeQuote() {
    sessionRequest.current?.abort();
    dialog.current?.close();
  }

  function onClosed() {
    setIsOpen(false);
    window.requestAnimationFrame(() => restoreFocus.current?.focus({ preventScroll: true }));
  }

  async function checkSession(signal: AbortSignal) {
    try {
      const { response, data } = await estimatorRequest('session', undefined, signal);
      if (signal.aborted) return;
      if (response.ok && data.ok && data.active && data.estimation) {
        applySnapshot(data.estimation);
      } else {
        setPhase('capture');
        if (!response.ok && response.status !== 401) {
          setMessage(data.message || 'Please try again, or call us to discuss your roof.');
        }
      }
    } catch {
      if (!signal.aborted) {
        setPhase('capture');
        setMessage('Please try again, or call us to discuss your roof.');
      }
    }
  }

  function openQuote(event: MouseEvent<HTMLButtonElement>) {
    if (!dialog.current || dialog.current.open) return;
    restoreFocus.current = event.currentTarget;
    if (!attribution.current) {
      attribution.current = collectLeadAttribution(
        new URL(window.location.href),
        document.referrer,
      );
    }
    if (!startedAt.current) startedAt.current = Date.now();
    lookupAttemptedFor.current = null;
    setMessage(null);
    setErrors({});
    setAddressConfiguration(null);
    setAddressConfigurationFailed(false);
    dialog.current.showModal();
    setIsOpen(true);
    if (pending) return;
    setPhase('checking');
    sessionRequest.current?.abort();
    const controller = new AbortController();
    sessionRequest.current = controller;
    void checkSession(controller.signal);
  }

  function retryAddressConfiguration() {
    setAddressConfiguration(null);
    setAddressConfigurationFailed(false);
    setAddressConfigurationRetry((current) => current + 1);
  }

  function updateField<K extends keyof FormFields>(key: K, value: FormFields[K]) {
    if (['line1', 'city', 'state', 'postalCode'].includes(key)) setAddressSelection(null);
    setFields((current) => ({ ...current, [key]: value }));
  }

  function updateAddressQuery(value: string) {
    setAddressSelection(null);
    setFields((current) => ({ ...current, line1: value, city: '', state: 'TX', postalCode: '' }));
  }

  function selectAddress(suggestion: AddressSuggestion) {
    setAddressSelection(suggestion);
    setFields((current) => ({
      ...current,
      line1: suggestion.line1,
      city: suggestion.city,
      state: suggestion.state,
      postalCode: suggestion.postalCode,
    }));
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([key]) => key !== 'addressSelectionId' && !key.startsWith('address.'),
        ),
      ),
    );
  }

  function updateStructures(next: RoofStructure[]) {
    setStructures(next);
    setPropertyChoice('manual');
    setFootprintConfirmed(false);
    const flat = next.length ? next.some((item) => item.slope === 'flat') : slope === 'flat';
    setMaterial((current) =>
      flat ? 'flat-roofing' : current === 'flat-roofing' ? 'asphalt-shingles' : current,
    );
    if (!next.some((item) => item.id === slopeStructureId)) {
      setSlopeStructureId(next[0]?.id || null);
    }
  }

  function fieldAccessibility(name: string) {
    return {
      'aria-invalid': errors[name] ? (true as const) : undefined,
      'aria-describedby': errors[name] ? `quote-${name.replaceAll('.', '-')}-error` : undefined,
    };
  }

  function changePropertySelection() {
    updateStructures([]);
    setErrors({});
    setMessage(null);
  }

  function focusFirstInvalid() {
    window.requestAnimationFrame(() => {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
  }

  async function submitLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!addressConfiguration || addressConfigurationFailed) {
      setMessage('Address search is not ready yet. Please try again or call our team.');
      return;
    }
    const address = propertyAddressSchema.safeParse({
      line1: fields.line1,
      city: fields.city,
      state: fields.state,
      postalCode: fields.postalCode,
    });
    const invalid: Record<string, string> = {};
    if (
      addressConfiguration.enabled &&
      (!addressConfiguration.available || !addressSelection || addressSearching)
    )
      invalid.addressSelectionId = 'Choose a complete property address from the suggestions.';
    if (fields.name.trim().length < 2) invalid.name = 'Enter your full name.';
    const digits = fields.phone.replace(/\D/g, '');
    if (!/^[+\d\s().-]+$/.test(fields.phone) || digits.length < 10 || digits.length > 15) {
      invalid.phone = 'Enter a phone number with 10 to 15 digits.';
    }
    if (!address.success) {
      for (const issue of address.error.issues) {
        invalid[`address.${issue.path.join('.')}`] ??= issue.message;
      }
    }
    if (!fields.consent) invalid.consent = 'Please agree to be contacted about this request.';
    if (Object.keys(invalid).length || !address.success) {
      setErrors(invalid);
      setMessage('Please check the highlighted fields.');
      focusFirstInvalid();
      return;
    }
    if (!requestId.current) requestId.current = window.crypto.randomUUID();
    setPending('lead');
    setMessage(null);
    setErrors({});
    try {
      const { response, data } = await estimatorRequest('leads', {
        name: fields.name.trim(),
        email: fields.email.trim(),
        phone: fields.phone.trim(),
        address: address.data,
        ...(addressConfiguration.enabled && addressSelection
          ? { addressSelectionId: addressSelection.id }
          : {}),
        consent: true,
        website: fields.website,
        startedAt: startedAt.current,
        requestId: requestId.current,
        attribution: attribution.current || undefined,
      });
      if (response.ok && data.ok && data.active && data.estimation) applySnapshot(data.estimation);
      else {
        if (data.errors?.addressSelectionId) setAddressSelection(null);
        handleFailure(
          response.status,
          data,
          'We could not save your request. Please try again or call us.',
        );
        focusFirstInvalid();
      }
    } catch {
      setMessage(
        'We could not confirm your request. Your details are still here, so you can try again or call us.',
      );
    } finally {
      setPending(null);
    }
  }

  async function calculateEstimate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !snapshot) return;
    if (!footprintConfirmed) {
      setErrors({ footprintConfirmed: 'Confirm that the outline matches your building.' });
      return;
    }
    if (snapshot.property?.imagery && !structures.length) {
      setErrors({ footprintConfirmed: 'Choose or trace the roof you want estimated.' });
      return;
    }
    setPending('estimate');
    setMessage(null);
    setErrors({});
    try {
      const { response, data } = await estimatorRequest('estimate', {
        material,
        slope,
        ...(structures.length ? { structures } : {}),
        footprintConfirmed: true,
      });
      if (response.ok && data.ok && data.estimation) applySnapshot(data.estimation);
      else {
        handleFailure(
          response.status,
          data,
          'We could not calculate this estimate. Please try again.',
        );
        focusFirstInvalid();
      }
    } catch {
      setMessage('We could not calculate this estimate right now. Your request is saved.');
    } finally {
      setPending(null);
    }
  }

  async function requestManualAssessment() {
    if (pending) return;
    setPending('manual');
    setMessage(null);
    try {
      const { response, data } = await estimatorRequest('manual', {});
      if (response.ok && data.ok && data.estimation) applySnapshot(data.estimation);
      else handleFailure(response.status, data, 'Please call us to arrange a manual assessment.');
    } catch {
      setMessage('Your request is saved. Please call us to discuss a manual assessment.');
    } finally {
      setPending(null);
    }
  }

  function adjustEstimate() {
    const selected = snapshot?.property?.structures || structures;
    setStructures(selected);
    setSlopeStructureId(selected[0]?.id || null);
    setSlope(selected[0]?.slope || 'medium');
    setFootprintConfirmed(false);
    setPropertyChoice('manual');
    setMessage(null);
    setErrors({});
    setEditingEstimate(true);
  }

  const property = snapshot?.property;
  const estimate = snapshot?.estimate;
  const completed =
    !editingEstimate &&
    snapshot?.stage === 'completed' &&
    estimate?.status === 'completed' &&
    typeof estimate.priceLow === 'number' &&
    typeof estimate.priceHigh === 'number';
  const manual = snapshot?.stage === 'manual_assessment' && !editingEstimate;
  const canRecheckProperty =
    isLegacyPublicProperty(property) ||
    canRetryFailedPropertyMatch(property, Boolean(estimate), snapshot?.stage === 'completed');
  const identifiedProperty = Boolean(
    !completed && !manual && isMatchedRoof(property, structures) && propertyChoice !== 'manual',
  );
  const reviewProperty = identifiedProperty && propertyChoice === 'review';
  const busy = pending !== null || phase === 'checking';
  const addressCaptureBlocked =
    !addressConfiguration ||
    addressConfigurationFailed ||
    (addressConfiguration.enabled &&
      (!addressConfiguration.available || !addressSelection || addressSearching));
  const flatRoof = structures.length
    ? structures.some((item) => item.slope === 'flat')
    : slope === 'flat';
  const materialChoices = roofMaterials.filter((item) =>
    flatRoof ? item.value === 'flat-roofing' : item.value !== 'flat-roofing',
  );
  const formatted = (value: number) =>
    new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  const money = (value: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value);

  return (
    <QuoteContext.Provider value={{ openQuote, isOpen }}>
      {children}
      <QuoteTrigger className={styles.tab} floating>
        <span>Instant free quote</span>
        <span className={styles.plus} aria-hidden="true">
          +
        </span>
      </QuoteTrigger>
      <dialog
        ref={dialog}
        id="roof-quote-dialog"
        className={styles.dialog}
        aria-labelledby="roof-quote-heading"
        aria-describedby="roof-quote-description"
        onCancel={closeQuote}
        onClose={onClosed}
        onKeyDownCapture={(event) => {
          if (event.key !== 'Escape') return;
          if (
            event.target instanceof Element &&
            event.target.closest('[role="combobox"][aria-expanded="true"]')
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          closeQuote();
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const controls = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button, input, select, textarea, [tabindex]',
            ),
          ).filter(
            (element) =>
              element.tabIndex >= 0 &&
              !element.hasAttribute('disabled') &&
              !element.closest('[aria-hidden="true"]') &&
              element.getClientRects().length > 0 &&
              getComputedStyle(element).visibility !== 'hidden',
          );
          const first = controls[0];
          const last = controls.at(-1);
          if (event.shiftKey && first && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && last && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            closeQuote();
        }}
      >
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>{site.shortName}</p>
            <h2 id="roof-quote-heading">
              {completed ? 'Your preliminary estimate' : 'Get a free roof estimate'}
            </h2>
          </div>
          <button
            type="button"
            className={styles.close}
            onClick={closeQuote}
            aria-label="Close roofing estimator"
          >
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div className={styles.content}>
          <p id="roof-quote-description" className={styles.description}>
            Your estimate is free and preliminary. A professional inspection confirms the final
            price.
          </p>
          {message ? (
            <p className={styles.message} role="alert">
              {message}
            </p>
          ) : null}
          {phase === 'checking' && !snapshot ? (
            <p className={styles.loading} role="status">
              Checking your saved estimate…
            </p>
          ) : phase === 'capture' ? (
            <form
              ref={form}
              className={styles.form}
              onSubmit={submitLead}
              aria-busy={pending === 'lead'}
            >
              <div className={styles.field}>
                <label htmlFor="quote-name">Full name</label>
                <input
                  id="quote-name"
                  name="name"
                  autoComplete="name"
                  value={fields.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={busy}
                  {...fieldAccessibility('name')}
                />
                <ErrorText name="name" errors={errors} />
              </div>
              <div className={styles.twoColumns}>
                <div className={styles.field}>
                  <label htmlFor="quote-email">Email address</label>
                  <input
                    id="quote-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={fields.email}
                    onChange={(event) => updateField('email', event.target.value)}
                    required
                    maxLength={254}
                    disabled={busy}
                    {...fieldAccessibility('email')}
                  />
                  <ErrorText name="email" errors={errors} />
                </div>
                <div className={styles.field}>
                  <label htmlFor="quote-phone">Phone number</label>
                  <input
                    id="quote-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={fields.phone}
                    onChange={(event) => updateField('phone', event.target.value)}
                    required
                    maxLength={30}
                    disabled={busy}
                    {...fieldAccessibility('phone')}
                  />
                  <ErrorText name="phone" errors={errors} />
                </div>
              </div>
              {!addressConfiguration ? (
                addressConfigurationFailed ? (
                  <div className={styles.addressNotice} role="alert">
                    <p>
                      Address search is unavailable. Try again or call our team to arrange an
                      inspection.
                    </p>
                    <button
                      type="button"
                      className={styles.secondary}
                      onClick={retryAddressConfiguration}
                    >
                      Try address search again
                    </button>
                    <a href={site.phoneHref}>{site.phone}</a>
                  </div>
                ) : (
                  <p className={styles.loading} role="status">
                    Opening address search…
                  </p>
                )
              ) : addressConfiguration.enabled ? (
                addressConfiguration.available ? (
                  <AddressAutocomplete
                    value={fields.line1}
                    selection={addressSelection}
                    disabled={busy || !isOpen}
                    error={errors.addressSelectionId || errors['address.line1'] || errors.address}
                    onChange={updateAddressQuery}
                    onSelect={selectAddress}
                    onBusyChange={setAddressSearching}
                  />
                ) : (
                  <div className={styles.addressNotice} role="alert">
                    <p>Address search is unavailable right now. Your details are still here.</p>
                    <button
                      type="button"
                      className={styles.secondary}
                      onClick={retryAddressConfiguration}
                    >
                      Try address search again
                    </button>
                    <p>
                      Call <a href={site.phoneHref}>{site.phone}</a> to arrange a free inspection.
                    </p>
                  </div>
                )
              ) : (
                <>
                  <div className={styles.field}>
                    <label htmlFor="quote-address-line1">Property street address</label>
                    <input
                      id="quote-address-line1"
                      name="address-line1"
                      autoComplete="address-line1"
                      value={fields.line1}
                      onChange={(event) => updateField('line1', event.target.value)}
                      required
                      minLength={5}
                      maxLength={200}
                      disabled={busy}
                      {...fieldAccessibility('address.line1')}
                    />
                    <ErrorText name="address.line1" errors={errors} />
                  </div>
                  <div className={styles.addressColumns}>
                    <div className={styles.field}>
                      <label htmlFor="quote-address-city">City</label>
                      <input
                        id="quote-address-city"
                        name="address-city"
                        autoComplete="address-level2"
                        value={fields.city}
                        onChange={(event) => updateField('city', event.target.value)}
                        required
                        minLength={2}
                        maxLength={100}
                        disabled={busy}
                        {...fieldAccessibility('address.city')}
                      />
                      <ErrorText name="address.city" errors={errors} />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="quote-address-state">State</label>
                      <input
                        id="quote-address-state"
                        name="address-state"
                        autoComplete="address-level1"
                        autoCapitalize="characters"
                        value={fields.state}
                        onChange={(event) => updateField('state', event.target.value.toUpperCase())}
                        required
                        minLength={2}
                        maxLength={2}
                        disabled={busy}
                        {...fieldAccessibility('address.state')}
                      />
                      <ErrorText name="address.state" errors={errors} />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="quote-address-postalCode">ZIP code</label>
                      <input
                        id="quote-address-postalCode"
                        name="address-postalCode"
                        autoComplete="postal-code"
                        inputMode="numeric"
                        value={fields.postalCode}
                        onChange={(event) => updateField('postalCode', event.target.value)}
                        required
                        pattern="[0-9]{5}(-[0-9]{4})?"
                        maxLength={10}
                        disabled={busy}
                        {...fieldAccessibility('address.postalCode')}
                      />
                      <ErrorText name="address.postalCode" errors={errors} />
                    </div>
                  </div>
                </>
              )}
              <div className={styles.honeypot} aria-hidden="true">
                <label htmlFor="quote-website">Website</label>
                <input
                  id="quote-website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={fields.website}
                  onChange={(event) => updateField('website', event.target.value)}
                />
              </div>
              <div>
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    name="consent"
                    checked={fields.consent}
                    onChange={(event) => updateField('consent', event.target.checked)}
                    required
                    disabled={busy}
                    {...fieldAccessibility('consent')}
                  />
                  <span>
                    I agree to be contacted about this request and have read the{' '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer">
                      privacy policy
                    </a>
                    .
                  </span>
                </label>
                <ErrorText name="consent" errors={errors} />
              </div>
              <button
                type="submit"
                className={styles.primary}
                disabled={busy || addressCaptureBlocked}
              >
                {pending === 'lead' ? 'Saving your details…' : 'Get my free estimate'}
                <span aria-hidden="true">↗︎</span>
              </button>
            </form>
          ) : snapshot ? (
            <div className={styles.experience}>
              <p className={styles.saved}>Your request is saved</p>
              {property?.imagery && property.coordinates ? (
                <RoofPicker
                  key={snapshot.leadId}
                  property={property}
                  structures={completed || manual ? property.structures || structures : structures}
                  address={snapshot.address}
                  active={isOpen}
                  onChange={updateStructures}
                  onReadyChange={setMapReady}
                  disabled={busy}
                  readOnly={completed || manual || identifiedProperty}
                  confirmationView={identifiedProperty}
                />
              ) : (
                <p className={styles.address}>{snapshot.address}</p>
              )}
              {snapshot.stage === 'lead_saved' ? (
                <div>
                  {pending === 'property' ? (
                    <p className={styles.loading} role="status">
                      Checking the property and available roof measurements…
                    </p>
                  ) : (
                    <button
                      className={styles.secondary}
                      type="button"
                      onClick={() => void lookupProperty()}
                      disabled={busy}
                    >
                      Try property lookup again
                    </button>
                  )}
                  <p className={styles.small}>
                    You can close this window. Your request will still be available for our team to
                    follow up.
                  </p>
                </div>
              ) : completed && estimate ? (
                <section aria-label="Preliminary roofing estimate">
                  <div className={styles.price}>
                    <p>Estimated installed range</p>
                    <strong>
                      {money(estimate.priceLow!)} <span>to</span> {money(estimate.priceHigh!)}
                    </strong>
                  </div>
                  <dl className={styles.measurements}>
                    <div>
                      <dt>Roofing material</dt>
                      <dd>
                        {roofMaterials.find((item) => item.value === estimate.material)?.label}
                      </dd>
                    </div>
                    <div>
                      <dt>Estimated roof area</dt>
                      <dd>
                        {estimate.roofAreaSqFt
                          ? `${formatted(estimate.roofAreaSqFt)} sq ft`
                          : 'Inspection needed'}
                      </dd>
                    </div>
                    <div>
                      <dt>Roof pitch</dt>
                      <dd>
                        {estimate.pitchRise === null
                          ? 'Inspection needed'
                          : `${estimate.pitchRise}/12`}
                      </dd>
                    </div>
                    <div>
                      <dt>Roofing squares</dt>
                      <dd>
                        {estimate.roofAreaSqFt
                          ? formatted(estimate.roofAreaSqFt / 100)
                          : 'Inspection needed'}
                      </dd>
                    </div>
                    <div>
                      <dt>Measurement confidence</dt>
                      <dd className={styles.confidence}>{estimate.confidence}</dd>
                    </div>
                  </dl>
                  {estimate.assumptions.length ? (
                    <details className={styles.assumptions}>
                      <summary>Measurement and price assumptions</summary>
                      <ul>
                        {estimate.assumptions.map((assumption) => (
                          <li key={assumption}>{assumption}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <p className={styles.small}>
                    This preliminary estimate is based on available property data, roof
                    measurements, and selected roofing materials. Final measurements and pricing are
                    subject to an on-site professional inspection. No appointment has been
                    scheduled.
                  </p>
                  <a href={site.phoneHref} className={styles.primary}>
                    Talk through your estimate <span>{site.phone}</span>
                  </a>
                  {property &&
                    (property.status === 'located' || property.status === 'selection_required') && (
                      <button type="button" className={styles.secondary} onClick={adjustEstimate}>
                        Adjust outline or slope
                      </button>
                    )}
                  {canRecheckProperty && (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => void lookupProperty(true)}
                    >
                      {pending === 'property'
                        ? 'Checking property match…'
                        : 'Recheck property match'}
                    </button>
                  )}
                </section>
              ) : manual ? (
                <section aria-label="Manual roof assessment">
                  <h3>We couldn’t calculate an online estimate</h3>
                  <p>
                    {estimate?.message ||
                      property?.message ||
                      'This roof needs a manual assessment before we can give you a useful price range.'}
                  </p>
                  <p>
                    We’ve received your information. A member of our roofing team can provide a more
                    accurate estimate for your property through a free professional inspection.
                  </p>
                  <a href={site.phoneHref} className={styles.primary}>
                    Discuss your roof <span>{site.phone}</span>
                  </a>
                  {!estimate && canRecheckProperty ? (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => void lookupProperty(true)}
                    >
                      {pending === 'property' ? 'Checking the property…' : 'Try the roof map again'}
                    </button>
                  ) : property &&
                    (property.status === 'located' || property.status === 'selection_required') ? (
                    <button type="button" className={styles.secondary} onClick={adjustEstimate}>
                      Adjust outline or slope
                    </button>
                  ) : null}
                  <p className={styles.small}>
                    No inspection is booked yet. We’ll confirm any appointment with you directly.
                  </p>
                </section>
              ) : reviewProperty ? (
                <section className={styles.propertyConfirmation} aria-label="Confirm your property">
                  <p>
                    Confirm the highlighted building before choosing your roofing material and
                    slope. The roof measurements will remain preliminary.
                  </p>
                  {property?.propertyMatch?.postalCodeDiscrepancy && (
                    <p>
                      Your selected address uses ZIP{' '}
                      {property.propertyMatch.postalCodeDiscrepancy.submitted}; public parcel
                      records list {property.propertyMatch.postalCodeDiscrepancy.recorded}. Confirm
                      the highlighted property; our team can verify the mailing ZIP.
                    </p>
                  )}
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy || Boolean(property?.imagery && !mapReady)}
                    onClick={() => {
                      setPropertyChoice('confirmed');
                      setFootprintConfirmed(true);
                      setErrors({});
                      window.requestAnimationFrame(() =>
                        form.current?.querySelector<HTMLSelectElement>('#quote-material')?.focus(),
                      );
                    }}
                  >
                    Confirm and continue
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={busy}
                    onClick={changePropertySelection}
                  >
                    Change property selection
                  </button>
                  {property && <SourceAttribution property={property} />}
                </section>
              ) : property?.status === 'located' || property?.status === 'selection_required' ? (
                <form
                  ref={form}
                  className={styles.selection}
                  onSubmit={calculateEstimate}
                  aria-busy={pending !== null}
                >
                  {!property.imagery || !property.coordinates ? (
                    <BuildingOutline property={property} />
                  ) : null}
                  {identifiedProperty && propertyChoice === 'confirmed' && (
                    <div className={styles.confirmedProperty}>
                      <p>Property confirmed</p>
                      <button
                        type="button"
                        className={styles.secondary}
                        disabled={busy}
                        onClick={changePropertySelection}
                      >
                        Change property selection
                      </button>
                    </div>
                  )}
                  <SourceAttribution property={property} />
                  {property.footprintSqFt ? (
                    <dl className={styles.measurements}>
                      <div>
                        <dt>Mapped building footprint</dt>
                        <dd>
                          {property.footprintSqFt
                            ? `${formatted(property.footprintSqFt)} sq ft`
                            : 'Inspection needed'}
                        </dd>
                      </div>
                      <div>
                        <dt>Measurement confidence</dt>
                        <dd className={styles.confidence}>{property.confidence}</dd>
                      </div>
                    </dl>
                  ) : null}
                  <div className={styles.field}>
                    <label htmlFor="quote-material">Roofing material</label>
                    <select
                      id="quote-material"
                      value={material}
                      onChange={(event) => setMaterial(event.target.value as RoofMaterial)}
                      disabled={busy}
                      {...fieldAccessibility('material')}
                    >
                      {materialChoices.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ErrorText name="material" errors={errors} />
                  </div>
                  {structures.length > 1 && (
                    <div className={styles.field}>
                      <label htmlFor="quote-slope-structure">Choose a roof to set its slope</label>
                      <select
                        id="quote-slope-structure"
                        value={slopeStructureId || structures[0].id}
                        onChange={(event) => setSlopeStructureId(event.target.value)}
                        disabled={busy}
                      >
                        {structures.map((structure) => (
                          <option key={structure.id} value={structure.id}>
                            {structure.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <SlopeChoices
                    value={
                      structures.find((item) => item.id === slopeStructureId)?.slope ||
                      structures[0]?.slope ||
                      slope
                    }
                    onChange={(value) => {
                      setSlope(value);
                      const target = slopeStructureId || structures[0]?.id;
                      const next = structures.map((item) =>
                        item.id === target ? { ...item, slope: value } : item,
                      );
                      setStructures(next);
                      if (propertyChoice !== 'confirmed') setFootprintConfirmed(false);
                      const flat = next.length
                        ? next.some((item) => item.slope === 'flat')
                        : value === 'flat';
                      setMaterial((current) =>
                        flat
                          ? 'flat-roofing'
                          : current === 'flat-roofing'
                            ? 'asphalt-shingles'
                            : current,
                      );
                    }}
                    disabled={busy}
                  />
                  <ErrorText name="slope" errors={errors} />
                  <ErrorText name="structures" errors={errors} />
                  {!identifiedProperty && (
                    <div>
                      <label className={styles.checkbox}>
                        <input
                          type="checkbox"
                          checked={footprintConfirmed}
                          onChange={(event) => setFootprintConfirmed(event.target.checked)}
                          required
                          disabled={
                            busy || Boolean(property.imagery && (!mapReady || !structures.length))
                          }
                          {...fieldAccessibility('footprintConfirmed')}
                        />
                        <span>
                          This outline matches the building I want estimated. I understand the
                          measurements and selected slope are preliminary.
                        </span>
                      </label>
                      <ErrorText name="footprintConfirmed" errors={errors} />
                    </div>
                  )}
                  <button type="submit" className={styles.primary} disabled={busy}>
                    {pending === 'estimate'
                      ? 'Calculating your estimate…'
                      : 'Calculate my estimate'}{' '}
                    <span aria-hidden="true">↗︎</span>
                  </button>
                  {canRecheckProperty && !editingEstimate && !identifiedProperty && (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => void lookupProperty(true)}
                    >
                      {pending === 'property'
                        ? 'Checking property match…'
                        : 'Recheck property match'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => void requestManualAssessment()}
                    disabled={busy}
                  >
                    {pending === 'manual' ? 'Saving your request…' : 'Request a manual assessment'}
                  </button>
                  {editingEstimate && (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => setEditingEstimate(false)}
                    >
                      Back to your estimate
                    </button>
                  )}
                  <p className={styles.small}>
                    If the outline looks wrong or you’re unsure about the slope, our team can assess
                    it with you.
                  </p>
                </form>
              ) : null}
              {property && snapshot.stage !== 'property_located' ? (
                <SourceAttribution property={property} />
              ) : null}
            </div>
          ) : null}
          <p className={styles.contact}>
            Prefer to talk? <a href={site.phoneHref}>{site.phone}</a>
          </p>
        </div>
      </dialog>
    </QuoteContext.Provider>
  );
}
