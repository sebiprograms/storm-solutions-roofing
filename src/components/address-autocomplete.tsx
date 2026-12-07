'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { AddressSuggestion } from '@/lib/address-search-contract';
import { site } from '@/lib/site';
import styles from './address-autocomplete.module.css';

function readSuggestions(value: unknown): AddressSuggestion[] | null {
  if (!value || typeof value !== 'object' || !('suggestions' in value)) return null;
  const suggestions = value.suggestions;
  if (!Array.isArray(suggestions) || suggestions.length > 10) return null;
  if (
    suggestions.some(
      (item) =>
        !item ||
        typeof item !== 'object' ||
        typeof item.id !== 'string' ||
        !item.id ||
        item.id.length > 300 ||
        typeof item.label !== 'string' ||
        !item.label ||
        item.label.length > 500 ||
        typeof item.line1 !== 'string' ||
        !item.line1 ||
        item.line1.length > 200 ||
        typeof item.city !== 'string' ||
        !item.city ||
        item.city.length > 100 ||
        item.state !== 'TX' ||
        typeof item.postalCode !== 'string' ||
        !/^\d{5}(?:-\d{4})?$/.test(item.postalCode) ||
        typeof item.county !== 'string' ||
        item.county.length > 100,
    )
  )
    return null;
  if (new Set(suggestions.map((item) => item.id)).size !== suggestions.length) return null;
  return suggestions as AddressSuggestion[];
}

export function AddressAutocomplete({
  value,
  selection,
  disabled,
  error,
  onChange,
  onSelect,
  onBusyChange,
}: {
  value: string;
  selection: AddressSuggestion | null;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
  onSelect: (suggestion: AddressSuggestion) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const identity = useId();
  const listId = `quote-address-options-${identity}`;
  const helpId = `quote-address-help-${identity}`;
  const errorId = `quote-address-error-${identity}`;
  const wrapper = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const pointerWithin = useRef(false);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(!selection && value.trim().length >= 3);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [popup, setPopup] = useState({ placement: 'below', maxHeight: 280 });
  const expanded = open && suggestions.length > 0;

  useEffect(() => {
    const request = ++generation.current;
    const query = value.trim();
    if (disabled || selection || query.length < 3) return;

    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    const timer = window.setTimeout(async () => {
      setLoading(true);
      onBusyChange(true);
      try {
        const response = await fetch(`/api/estimator/addresses?q=${encodeURIComponent(query)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const data: unknown = await response.json();
        const results = readSuggestions(data);
        if (
          !response.ok ||
          !data ||
          typeof data !== 'object' ||
          !('ok' in data) ||
          data.ok !== true ||
          !('enabled' in data) ||
          data.enabled !== true ||
          !('available' in data) ||
          data.available !== true ||
          !results
        )
          throw new Error('Address search unavailable.');
        if (!active || generation.current !== request) return;
        setSuggestions(results);
        setOpen(wrapper.current?.contains(document.activeElement) ?? false);
      } catch {
        if (active && generation.current === request) {
          setFailed(true);
          setOpen(false);
        }
      } finally {
        window.clearTimeout(timeout);
        if (active && generation.current === request) {
          setLoading(false);
          onBusyChange(false);
        }
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      controller.abort();
      onBusyChange(false);
    };
  }, [disabled, onBusyChange, retry, selection, value]);

  useEffect(() => {
    let timer: number | undefined;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) {
        pointerWithin.current = false;
        setOpen(false);
      }
    };
    const release = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        pointerWithin.current = false;
      }, 0);
    };
    window.addEventListener('pointerdown', outside, { passive: true });
    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', release, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);

  useLayoutEffect(() => {
    if (!expanded) return;
    const measure = () => {
      const field = input.current;
      if (!field) return;
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const header = field.closest('dialog')?.querySelector(':scope > header');
      const visibleTop = Math.max(top, header?.getBoundingClientRect().bottom ?? top);
      const bounds = field.getBoundingClientRect();
      const below = Math.max(0, bottom - bounds.bottom - 12);
      const above = Math.max(0, bounds.top - visibleTop - 12);
      const placement = below < 112 && above > below ? 'above' : 'below';
      const maxHeight = Math.max(44, Math.min(280, placement === 'above' ? above : below));
      setPopup((current) =>
        current.placement === placement && current.maxHeight === maxHeight
          ? current
          : { placement, maxHeight },
      );
    };
    measure();
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', measure, { passive: true });
    window.visualViewport?.addEventListener('scroll', measure, { passive: true });
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('scroll', measure);
    };
  }, [expanded]);

  useEffect(() => {
    if (expanded && activeIndex >= 0) {
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, expanded, listId]);

  function choose(suggestion: AddressSuggestion) {
    generation.current += 1;
    setOpen(false);
    setSuggestions([]);
    setActiveIndex(-1);
    setLoading(false);
    onBusyChange(false);
    onSelect(suggestion);
    input.current?.focus({ preventScroll: true });
  }

  return (
    <div
      className={styles.field}
      ref={wrapper}
      onPointerDownCapture={(event) => {
        if (event.target instanceof Element && event.target.closest('[role="option"]'))
          pointerWithin.current = true;
      }}
      onBlurCapture={(event) => {
        if (
          !pointerWithin.current &&
          !(
            event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
          )
        )
          setOpen(false);
      }}
    >
      <label htmlFor="quote-address-line1">Property street address</label>
      <div className={styles.control}>
        <input
          ref={input}
          id="quote-address-line1"
          name="address-query"
          role="combobox"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={
            expanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
          }
          aria-describedby={`${helpId}${error ? ` ${errorId}` : ''}`}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          enterKeyHint={selection ? 'next' : 'search'}
          spellCheck={false}
          required
          maxLength={200}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            generation.current += 1;
            setSuggestions([]);
            setActiveIndex(-1);
            setOpen(false);
            setFailed(false);
            setLoading(event.target.value.trim().length >= 3);
            onBusyChange(event.target.value.trim().length >= 3);
            onChange(event.target.value);
          }}
          onFocus={() => {
            if (suggestions.length && !selection) setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && expanded) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if (
              (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
              suggestions.length
            ) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((current) =>
                event.key === 'ArrowDown'
                  ? Math.min(current + 1, suggestions.length - 1)
                  : current <= 0
                    ? suggestions.length - 1
                    : current - 1,
              );
            } else if (event.key === 'Enter' && !selection) {
              event.preventDefault();
              if (expanded) choose(suggestions[Math.max(0, activeIndex)]);
            } else if (event.key === 'Tab') setOpen(false);
          }}
        />
        <ul
          id={listId}
          className={styles.options}
          role="listbox"
          aria-label="Matching addresses"
          hidden={!expanded}
          data-placement={popup.placement}
          style={{ maxHeight: popup.maxHeight }}
        >
          {suggestions.map((suggestion, index) => (
            <li key={suggestion.id} role="presentation">
              <button
                id={`${listId}-${index}`}
                type="button"
                role="option"
                aria-selected={activeIndex === index}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(suggestion)}
              >
                <span>{suggestion.label}</span>
                <small>{suggestion.county.replace(/ County$/i, '')} County</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div id={helpId} className={styles.help} aria-live="polite" aria-atomic="true">
        {selection ? (
          <p className={styles.selected}>
            <strong>Selected address</strong>
            <span>{selection.label}</span>
          </p>
        ) : loading ? (
          <p>Searching addresses…</p>
        ) : failed ? (
          <p>
            Address search is unavailable.{' '}
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setLoading(true);
                onBusyChange(true);
                setRetry((current) => current + 1);
                input.current?.focus({ preventScroll: true });
              }}
            >
              Try again
            </button>{' '}
            or <a href={site.phoneHref}>call our team</a>.
          </p>
        ) : suggestions.length ? (
          <p>{suggestions.length} matching addresses. Choose your full address.</p>
        ) : value.trim().length >= 3 ? (
          <p>
            No matching address yet. Check the number or add more of the street name. You can also{' '}
            <a href={site.phoneHref}>call our team</a>.
          </p>
        ) : (
          <p>Start with the street number and name, then choose your full address.</p>
        )}
      </div>
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
