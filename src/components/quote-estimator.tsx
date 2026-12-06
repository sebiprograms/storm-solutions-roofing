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
import {
  propertyAddressSchema,
  roofMaterials,
  type EstimatorSnapshot,
  type RoofMaterial,
  type RoofProperty,
} from '@/lib/estimator-contract';
import { collectLeadAttribution } from '@/lib/lead-attribution';
import { site } from '@/lib/site';
import styles from './quote-estimator.module.css';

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

export function QuoteTrigger({ className, children }: { className?: string; children: ReactNode }) {
  const context = useContext(QuoteContext);
  if (!context) return null;
  return (
    <button
      type="button"
      className={className}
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
  const attribution = useRef<ReturnType<typeof collectLeadAttribution> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [phase, setPhase] = useState<'checking' | 'capture' | 'active'>('checking');
  const [snapshot, setSnapshot] = useState<EstimatorSnapshot | null>(null);
  const [fields, setFields] = useState(initialFields);
  const [pending, setPending] = useState<'lead' | 'property' | 'estimate' | 'manual' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [material, setMaterial] = useState<RoofMaterial>('asphalt-shingles');
  const [pitchRise, setPitchRise] = useState('6');
  const [footprintConfirmed, setFootprintConfirmed] = useState(false);

  useEffect(() => {
    attribution.current ??= collectLeadAttribution(
      new URL(window.location.href),
      document.referrer,
    );
  }, []);

  const applySnapshot = useCallback((value: EstimatorSnapshot) => {
    setSnapshot(value);
    setPhase('active');
    setErrors({});
    setMessage(null);
    if (value.stage === 'property_located') {
      setPitchRise(String(value.property?.pitchRise ?? 6));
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

  const lookupProperty = useCallback(async () => {
    setPending('property');
    setMessage(null);
    try {
      const { response, data } = await estimatorRequest('property', {});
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
  }, [applySnapshot, handleFailure]);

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
    dialog.current.showModal();
    setIsOpen(true);
    if (pending) return;
    setPhase('checking');
    sessionRequest.current?.abort();
    const controller = new AbortController();
    sessionRequest.current = controller;
    void checkSession(controller.signal);
  }

  function updateField<K extends keyof FormFields>(key: K, value: FormFields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
  }

  function fieldAccessibility(name: string) {
    return {
      'aria-invalid': errors[name] ? (true as const) : undefined,
      'aria-describedby': errors[name] ? `quote-${name.replaceAll('.', '-')}-error` : undefined,
    };
  }

  function focusFirstInvalid() {
    window.requestAnimationFrame(() => {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
  }

  async function submitLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const address = propertyAddressSchema.safeParse({
      line1: fields.line1,
      city: fields.city,
      state: fields.state,
      postalCode: fields.postalCode,
    });
    const invalid: Record<string, string> = {};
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
        consent: true,
        website: fields.website,
        startedAt: startedAt.current,
        requestId: requestId.current,
        attribution: attribution.current || undefined,
      });
      if (response.ok && data.ok && data.active && data.estimation) applySnapshot(data.estimation);
      else {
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
    setPending('estimate');
    setMessage(null);
    setErrors({});
    try {
      const { response, data } = await estimatorRequest('estimate', {
        material,
        pitchRise: Number(pitchRise),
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

  const property = snapshot?.property;
  const estimate = snapshot?.estimate;
  const completed =
    snapshot?.stage === 'completed' &&
    estimate?.status === 'completed' &&
    typeof estimate.priceLow === 'number' &&
    typeof estimate.priceHigh === 'number';
  const manual = snapshot?.stage === 'manual_assessment';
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
      <QuoteTrigger className={styles.tab}>
        <span>Get a free quote</span>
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
          {phase === 'checking' ? (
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
                  disabled={pending !== null}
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
                    disabled={pending !== null}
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
                    disabled={pending !== null}
                    {...fieldAccessibility('phone')}
                  />
                  <ErrorText name="phone" errors={errors} />
                </div>
              </div>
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
                  disabled={pending !== null}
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
                    disabled={pending !== null}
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
                    disabled={pending !== null}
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
                    disabled={pending !== null}
                    {...fieldAccessibility('address.postalCode')}
                  />
                  <ErrorText name="address.postalCode" errors={errors} />
                </div>
              </div>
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
                    disabled={pending !== null}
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
              <button type="submit" className={styles.primary} disabled={pending !== null}>
                {pending === 'lead' ? 'Saving your details…' : 'Get my free estimate'}
                <span aria-hidden="true">↗︎</span>
              </button>
            </form>
          ) : snapshot ? (
            <div className={styles.experience}>
              <p className={styles.saved}>Your request is saved</p>
              <p className={styles.address}>{snapshot.address}</p>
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
                      disabled={pending !== null}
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
                    This is a preliminary estimate, not a final quote. An inspection confirms the
                    roof condition, scope and price. No appointment has been scheduled.
                  </p>
                  <a href={site.phoneHref} className={styles.primary}>
                    Talk through your estimate <span>{site.phone}</span>
                  </a>
                </section>
              ) : manual ? (
                <section aria-label="Manual roof assessment">
                  <h3>A manual assessment is needed</h3>
                  <p>
                    {estimate?.message ||
                      property?.message ||
                      'This roof needs a manual assessment before we can give you a useful price range.'}
                  </p>
                  <p>
                    Your contact and property details are saved. Our team can review your roof with
                    you.
                  </p>
                  <a href={site.phoneHref} className={styles.primary}>
                    Discuss your roof <span>{site.phone}</span>
                  </a>
                  <p className={styles.small}>
                    No inspection is booked yet. We’ll confirm any appointment with you directly.
                  </p>
                </section>
              ) : property?.status === 'located' ? (
                <form
                  ref={form}
                  className={styles.selection}
                  onSubmit={calculateEstimate}
                  aria-busy={pending !== null}
                >
                  <BuildingOutline property={property} />
                  <SourceAttribution property={property} />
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
                  <div className={styles.field}>
                    <label htmlFor="quote-material">Roofing material</label>
                    <select
                      id="quote-material"
                      value={material}
                      onChange={(event) => setMaterial(event.target.value as RoofMaterial)}
                      disabled={pending !== null}
                      {...fieldAccessibility('material')}
                    >
                      {roofMaterials.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <ErrorText name="material" errors={errors} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="quote-pitch">
                      Roof pitch{' '}
                      {property.pitchRise === null ? 'assumption' : '(rise per 12 inches)'}
                    </label>
                    <div className={styles.pitch}>
                      <input
                        id="quote-pitch"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max="18"
                        step="0.5"
                        value={pitchRise}
                        onChange={(event) => setPitchRise(event.target.value)}
                        required
                        disabled={pending !== null}
                        {...fieldAccessibility('pitchRise')}
                      />
                      <span aria-hidden="true">/ 12</span>
                    </div>
                    <p className={styles.small}>
                      {property.pitchRise === null
                        ? 'A 6/12 slope is assumed unless you change it. The actual roof pitch must be confirmed by inspection.'
                        : 'This slope comes from the available property data and is subject to inspection.'}
                    </p>
                    <ErrorText name="pitchRise" errors={errors} />
                  </div>
                  <div>
                    <label className={styles.checkbox}>
                      <input
                        type="checkbox"
                        checked={footprintConfirmed}
                        onChange={(event) => setFootprintConfirmed(event.target.checked)}
                        required
                        disabled={pending !== null}
                        {...fieldAccessibility('footprintConfirmed')}
                      />
                      <span>
                        This outline matches the building I want estimated. I understand the
                        measurements and roof pitch are preliminary.
                      </span>
                    </label>
                    <ErrorText name="footprintConfirmed" errors={errors} />
                  </div>
                  <button type="submit" className={styles.primary} disabled={pending !== null}>
                    {pending === 'estimate'
                      ? 'Calculating your estimate…'
                      : 'Calculate my estimate'}{' '}
                    <span aria-hidden="true">↗︎</span>
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => void requestManualAssessment()}
                    disabled={pending !== null}
                  >
                    {pending === 'manual' ? 'Saving your request…' : 'Request a manual assessment'}
                  </button>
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
