import { z } from 'zod';
import { propertyAddressSchema } from '../estimator-contract';
import { leadAttributionSchema } from '../lead-attribution';
import type { LeadAttribution } from './types';

export { leadAttributionSchema } from '../lead-attribution';

export const leadInputSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(100),
    email: z
      .email('Enter a valid email address.')
      .max(254)
      .transform((value) => value.toLowerCase()),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine(
        (value) => /^[+\d\s().-]+$/.test(value) && /^\d{10,15}$/.test(value.replace(/\D/g, '')),
        'Enter a phone number with 10 to 15 digits.',
      ),
    address: z.union([z.string().trim().min(5).max(300), propertyAddressSchema]),
    service: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[a-z][a-z0-9_-]*$/),
    source: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[a-z][a-z0-9_-]*$/),
    notes: z.string().trim().max(3000).optional().default(''),
    consent: z.literal(true, { error: 'Please agree to be contacted about your inquiry.' }),
    requestId: z.uuid().optional(),
    attribution: leadAttributionSchema.optional().default({}),
  })
  .strict();

export const estimatorLeadSchema = z
  .object({
    name: leadInputSchema.shape.name,
    email: leadInputSchema.shape.email,
    phone: leadInputSchema.shape.phone,
    address: propertyAddressSchema,
    addressSelectionId: z
      .string()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
    consent: leadInputSchema.shape.consent,
    requestId: z.uuid(),
    attribution: leadAttributionSchema.optional().default({}),
    website: z.string().max(200).optional().default(''),
    startedAt: z.number().int().positive(),
  })
  .strict();

export function sanitizeAttribution(attribution: LeadAttribution): LeadAttribution {
  const result: LeadAttribution = {};
  for (const [key, value] of Object.entries(attribution)) {
    if (!value) continue;
    if (key === 'sourcePath') {
      const pathname = value.split(/[?#]/)[0];
      if (/^\/(?:[a-z0-9_-]+\/?)*$/i.test(pathname)) result.sourcePath = pathname;
    } else if (key === 'referrerHost') {
      if (/^[a-z0-9](?:[a-z0-9.-]{0,198}[a-z0-9])?$/i.test(value)) result.referrerHost = value;
    } else {
      result[key as keyof LeadAttribution] = Array.from(value)
        .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
        .join('');
    }
  }
  return result;
}

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path.map(String).join('.') || 'form';
    errors[field] ??= ['website', 'startedAt', 'requestId', 'form'].includes(field)
      ? 'Please refresh the page and try again.'
      : issue.message;
  }
  return errors;
}
