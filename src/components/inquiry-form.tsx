'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { getInquiryService, inquiryServices } from '@/lib/services';
import { site } from '@/lib/site';
import { collectLeadAttribution } from '@/lib/lead-attribution';

type FieldName = 'name' | 'phone' | 'email' | 'service' | 'address' | 'details' | 'consent';
type Outcome =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string; errors: Partial<Record<FieldName, string>> };
const fieldNames: FieldName[] = [
  'name',
  'phone',
  'email',
  'service',
  'address',
  'details',
  'consent',
];
const fallbackMessage = 'We could not send your inquiry. Please try again or call (713) 909-4794.';

function FieldError({ name, message }: { name: FieldName; message?: string }) {
  return message ? (
    <span className="field-error" id={`inquiry-${name}-error`}>
      {message}
    </span>
  ) : null;
}

const subscribeToHydration = () => () => {};
const clientHydration = () => true;
const serverHydration = () => false;

export function InquiryForm({ initialService }: { initialService?: string }) {
  const hydrated = useSyncExternalStore(subscribeToHydration, clientHydration, serverHydration);
  const selectedService = getInquiryService(initialService)?.slug ?? 'unsure';
  const formRef = useRef<HTMLFormElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef(0);
  const requestId = useRef('');
  const submitting = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const errors = outcome?.kind === 'error' ? outcome.errors : {};

  useEffect(() => {
    startedAt.current = Date.now();
    requestId.current = crypto.randomUUID();
    return () => activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (outcome?.kind === 'success') {
      successRef.current?.focus();
    } else if (outcome?.kind === 'error') {
      const invalidField = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (invalidField) invalidField.focus();
      else statusRef.current?.focus();
    }
  }, [outcome]);

  function fieldAccessibility(name: FieldName) {
    return {
      'aria-invalid': Boolean(errors[name]),
      'aria-describedby': errors[name] ? `inquiry-${name}-error` : undefined,
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (submitting.current || !form.reportValidity()) return;
    submitting.current = true;
    setPending(true);
    setOutcome(null);
    const data = new FormData(form);
    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 12_000);

    try {
      const response = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.get('name'),
          phone: data.get('phone'),
          email: data.get('email'),
          service: data.get('service'),
          address: data.get('address'),
          details: data.get('details'),
          consent: data.get('consent') === 'on',
          website: data.get('website') || '',
          startedAt: startedAt.current,
          requestId: requestId.current,
          attribution: collectLeadAttribution(new URL(window.location.href), document.referrer),
        }),
        signal: controller.signal,
      });
      if (!response.headers.get('content-type')?.includes('application/json'))
        throw new Error('Unexpected response');
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== 'object' ||
        !('ok' in result) ||
        !('message' in result) ||
        typeof result.message !== 'string'
      )
        throw new Error('Unexpected response');
      const message = result.message.slice(0, 1_000);
      if (response.ok && result.ok === true) {
        setOutcome({ kind: 'success', message });
      } else {
        const serverErrors: Partial<Record<FieldName, string>> = {};
        if ('errors' in result && result.errors && typeof result.errors === 'object') {
          for (const field of fieldNames) {
            const value = (result.errors as Record<string, unknown>)[field];
            if (typeof value === 'string') serverErrors[field] = value.slice(0, 300);
          }
        }
        setOutcome({ kind: 'error', message: message || fallbackMessage, errors: serverErrors });
      }
    } catch {
      setOutcome({ kind: 'error', message: fallbackMessage, errors: {} });
    } finally {
      window.clearTimeout(timeout);
      activeRequest.current = null;
      submitting.current = false;
      setPending(false);
    }
  }

  function startAgain() {
    startedAt.current = Date.now();
    requestId.current = crypto.randomUUID();
    setOutcome(null);
    window.requestAnimationFrame(() =>
      formRef.current?.querySelector<HTMLInputElement>('[name="name"]')?.focus(),
    );
  }

  return (
    <div className="inquiry-form">
      {outcome?.kind === 'success' ? (
        <div className="form-status" ref={successRef} role="status" tabIndex={-1}>
          <h2>Thank you for reaching out</h2>
          <p>{outcome.message}</p>
          <button className="text-link" type="button" onClick={startAgain}>
            Start a new inquiry
          </button>
        </div>
      ) : (
        <form
          hidden={!hydrated}
          ref={formRef}
          action="/api/inquiries"
          method="post"
          noValidate
          onSubmit={submit}
          aria-busy={pending}
        >
          {outcome?.kind === 'error' && (
            <div className="form-status" ref={statusRef} role="alert" tabIndex={-1}>
              <p>{outcome.message}</p>
            </div>
          )}
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="inquiry-name">Your name</label>
              <input
                id="inquiry-name"
                name="name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
                disabled={pending}
                {...fieldAccessibility('name')}
              />
              <FieldError name="name" message={errors.name} />
            </div>
            <div className="form-field">
              <label htmlFor="inquiry-phone">Phone number</label>
              <input
                id="inquiry-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={30}
                pattern="[+0-9\(\) .\-]{10,30}"
                title="Enter your phone number, including area code."
                disabled={pending}
                {...fieldAccessibility('phone')}
              />
              <FieldError name="phone" message={errors.phone} />
            </div>
            <div className="form-field field-wide">
              <label htmlFor="inquiry-email">Email address</label>
              <input
                id="inquiry-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                disabled={pending}
                {...fieldAccessibility('email')}
              />
              <FieldError name="email" message={errors.email} />
            </div>
            <div className="form-field">
              <label htmlFor="inquiry-service">How can we help?</label>
              <select
                id="inquiry-service"
                name="service"
                required
                defaultValue={selectedService}
                disabled={pending}
                {...fieldAccessibility('service')}
              >
                <option value="unsure">I’m not sure yet</option>
                {inquiryServices.map((service) => (
                  <option key={service.slug} value={service.slug}>
                    {service.name}
                  </option>
                ))}
              </select>
              <FieldError name="service" message={errors.service} />
            </div>
            <div className="form-field">
              <label htmlFor="inquiry-address">Property address</label>
              <input
                id="inquiry-address"
                name="address"
                type="text"
                autoComplete="street-address"
                placeholder="Street address, city, state"
                required
                minLength={5}
                maxLength={300}
                title="Enter the property address."
                disabled={pending}
                {...fieldAccessibility('address')}
              />
              <FieldError name="address" message={errors.address} />
            </div>
            <div className="form-field field-wide">
              <label htmlFor="inquiry-details">
                A little about your project <span>(optional)</span>
              </label>
              <textarea
                id="inquiry-details"
                name="details"
                rows={4}
                maxLength={3000}
                disabled={pending}
                {...fieldAccessibility('details')}
              />
              <FieldError name="details" message={errors.details} />
            </div>
          </div>
          <div className="form-honeypot" aria-hidden="true">
            <label htmlFor="inquiry-website">Leave this field empty</label>
            <input
              id="inquiry-website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>
          <div className="form-consent">
            <label htmlFor="inquiry-consent">
              <input
                id="inquiry-consent"
                name="consent"
                type="checkbox"
                required
                disabled={pending}
                {...fieldAccessibility('consent')}
              />
              <span>
                I agree to be contacted about this inquiry and have read the{' '}
                <Link href="/privacy">privacy information</Link>.
              </span>
            </label>
            <FieldError name="consent" message={errors.consent} />
          </div>
          <button className="button button-violet" type="submit" disabled={pending}>
            {pending ? 'Sending your inquiry…' : 'Send inquiry'}
            <span aria-hidden="true">+</span>
          </button>
          <p className="form-note">
            An inquiry starts a conversation. Appointment details are confirmed with you directly.
          </p>
        </form>
      )}
      <noscript>
        <p>
          Online inquiries need JavaScript. Please call <a href={site.phoneHref}>{site.phone}</a> or
          email <a href={`mailto:${site.email}`}>{site.email}</a> to discuss your roof.
        </p>
      </noscript>
    </div>
  );
}
