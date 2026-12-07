const aliases: Record<string, string> = {};
const groups = [
  ['ALY', 'ALLEY', 'ALLY'],
  ['AVE', 'AVENUE', 'AV'],
  ['BLVD', 'BOULEVARD', 'BOUL'],
  ['CIR', 'CIRCLE', 'CIRC'],
  ['CT', 'COURT'],
  ['CV', 'COVE'],
  ['DR', 'DRIVE', 'DRV'],
  ['EXPY', 'EXPRESSWAY'],
  ['FWY', 'FREEWAY'],
  ['GLN', 'GLEN'],
  ['GRV', 'GROVE'],
  ['HL', 'HILL'],
  ['HLS', 'HILLS'],
  ['HOLW', 'HOLLOW'],
  ['HTS', 'HEIGHTS'],
  ['HWY', 'HIGHWAY'],
  ['LN', 'LANE'],
  ['LNDG', 'LANDING'],
  ['LOOP'],
  ['PASS'],
  ['PATH'],
  ['PKWY', 'PARKWAY', 'PKY', 'PKWAY'],
  ['PL', 'PLACE'],
  ['PLZ', 'PLAZA'],
  ['PT', 'POINT'],
  ['RD', 'ROAD'],
  ['RDG', 'RIDGE'],
  ['ROW'],
  ['RUN'],
  ['SQ', 'SQUARE'],
  ['ST', 'STREET', 'STR', 'SAINT'],
  ['TER', 'TERRACE', 'TERR'],
  ['TRL', 'TRAIL'],
  ['VLY', 'VALLEY'],
  ['VW', 'VIEW'],
  ['WALK'],
  ['WAY'],
  ['N', 'NORTH'],
  ['S', 'SOUTH'],
  ['E', 'EAST'],
  ['W', 'WEST'],
  ['NE', 'NORTHEAST'],
  ['NW', 'NORTHWEST'],
  ['SE', 'SOUTHEAST'],
  ['SW', 'SOUTHWEST'],
] as const;

for (const [canonical, ...values] of groups)
  for (const value of [canonical, ...values]) aliases[value] = canonical;

export function normalizeAddressText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[.'’]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/** Normalize tokens without dropping a possible word from the actual street name. */
export function normalizeStreetSearch(value: string): string {
  return normalizeAddressText(value)
    .replace(/\bCOUNTY (?:ROAD|RD)\s*/g, 'CR ')
    .replace(/\b(?:FARM TO MARKET(?: ROAD| RD)?|FARM (?:ROAD|RD)|FM)\s*(\d)/g, 'FM $1')
    .replace(/\b(?:RANCH TO MARKET(?: ROAD| RD)?|RANCH (?:ROAD|RD)|RM)\s*(\d)/g, 'RM $1')
    .replace(/\b(?:STATE (?:HIGHWAY|HWY)|SH)\s*(\d)/g, 'SH $1')
    .replace(/\b(?:UNITED STATES (?:HIGHWAY|HWY)|US (?:HIGHWAY|HWY)|US)\s*(\d)/g, 'US $1')
    .replace(/\b(?:INTERSTATE|IH|I)\s*(\d)/g, 'IH $1')
    .replace(/\bCR\s*(\d)/g, 'CR $1')
    .split(' ')
    .map((token) => aliases[token] || token)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type AddressSearchQuery = {
  number: number;
  numberPrefix: string;
  numberSuffix: string;
  street: string;
  city: string;
  postalCode: string;
  unit: string;
};

export function parseAddressSearchQuery(value: string): AddressSearchQuery | null {
  const input = value.trim();
  if (input.length < 4 || input.length > 160 || /[\u0000-\u001f\u007f]/.test(input)) return null;
  const parts = input.split(',');
  const match = parts[0].trim().match(/^(\d{1,9})([A-Za-z]?)\s+(.+)$/);
  if (!match || Number(match[1]) < 1) return null;
  const tail = parts.slice(1).join(' ');
  const postcode = input.match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1] || '';
  const stripLocation = (text: string) =>
    text
      .replace(/\b\d{5}(?:-\d{4})?\s*$/, '')
      .replace(/\b(?:TX|TEXAS)\s*$/i, '')
      .trim();
  const locationFree = stripLocation(match[3]);
  const marker = [...locationFree.matchAll(/\b(?:APT|APARTMENT|UNIT|STE|SUITE)\b|#/gi)].at(-1);
  const unitText = marker ? locationFree.slice(marker.index + marker[0].length).trim() : '';
  const hasUnit = Boolean(marker && marker.index > 0 && /^[A-Z0-9 -]{1,30}$/i.test(unitText));
  const street = normalizeStreetSearch(
    hasUnit ? locationFree.slice(0, marker!.index).trim() : locationFree,
  );
  if (street.replace(/[^A-Z]/g, '').length < 2 || street.length > 120) return null;
  return {
    number: Number(match[1]),
    numberPrefix: String(Number(match[1])),
    numberSuffix: match[2].toUpperCase(),
    street,
    city: normalizeAddressText(stripLocation(tail)),
    postalCode: postcode,
    unit: hasUnit ? normalizeAddressText(unitText).replaceAll(' ', '') : '',
  };
}
