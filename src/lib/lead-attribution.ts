import { z } from 'zod';
import type { LeadAttribution } from './leads/types';

const hasNoControlCharacters = (value: string) =>
  !Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
const attributionValue = z.string().trim().max(200).refine(hasNoControlCharacters);

export const leadAttributionSchema = z
  .object({
    sourcePath: z
      .string()
      .max(200)
      .regex(/^\/(?!\/)[^?#]*$/)
      .refine(hasNoControlCharacters)
      .optional(),
    referrerHost: z
      .string()
      .max(253)
      .regex(/^[a-z\d.-]+$/i)
      .optional(),
    utmSource: attributionValue.optional(),
    utmMedium: attributionValue.optional(),
    utmCampaign: attributionValue.optional(),
    utmTerm: attributionValue.optional(),
    utmContent: attributionValue.optional(),
    gclid: attributionValue.optional(),
    gbraid: attributionValue.optional(),
    wbraid: attributionValue.optional(),
    msclkid: attributionValue.optional(),
    fbclid: attributionValue.optional(),
  })
  .strict();

export function collectLeadAttribution(location: URL, referrer = ''): LeadAttribution {
  const attribution: LeadAttribution = { sourcePath: location.pathname.slice(0, 200) };
  const parameters = {
    utm_source: 'utmSource',
    utm_medium: 'utmMedium',
    utm_campaign: 'utmCampaign',
    utm_term: 'utmTerm',
    utm_content: 'utmContent',
    gclid: 'gclid',
    gbraid: 'gbraid',
    wbraid: 'wbraid',
    msclkid: 'msclkid',
    fbclid: 'fbclid',
  } as const;
  for (const [parameter, field] of Object.entries(parameters)) {
    const value = location.searchParams.get(parameter)?.trim().slice(0, 200);
    if (value && attributionValue.safeParse(value).success) attribution[field] = value;
  }
  try {
    const host = new URL(referrer).hostname;
    if (host !== location.hostname) attribution.referrerHost = host;
  } catch {}
  const parsed = leadAttributionSchema.safeParse(attribution);
  return parsed.success ? parsed.data : {};
}
