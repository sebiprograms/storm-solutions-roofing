export const workLink = { href: '/gallery', label: 'Our work' };

export const navigationGroups = [
  {
    href: '/services/roof-replacement',
    label: 'Roof Replacement',
    overview: 'Roof Replacement Overview',
    links: [
      { href: '/services/asphalt-shingle-roofing', label: 'Asphalt Shingle Roofing' },
      { href: '/services/standing-seam-metal-roofing', label: 'Standing Seam Metal Roofing' },
      { href: '/contact?service=roof-replacement', label: 'Request an Inspection' },
    ],
  },
  {
    href: '/services/roof-repair',
    label: 'Roof Repair',
    overview: 'Roof Repair Overview',
    links: [
      { href: '/services/roof-inspections-storm-damage', label: 'Inspections & Storm Damage' },
      { href: '/services/hail-damage', label: 'Hail Damage' },
      { href: '/services/roof-maintenance-repairs', label: 'Maintenance & Repairs' },
    ],
  },
  {
    href: '/services/commercial-roofing',
    label: 'Commercial Roofing',
    overview: 'Commercial Roofing Overview',
    links: [
      { href: '/services/commercial-roof-replacement', label: 'Commercial Roof Replacement' },
      { href: '/services/commercial-roof-repair', label: 'Commercial Roof Repair' },
      { href: '/services/commercial-roof-maintenance', label: 'Commercial Roof Maintenance' },
    ],
  },
  {
    href: '/services/multi-family-roofing',
    label: 'Multi-Family Roofing',
    overview: 'Multi-Family Roofing Overview',
    links: [
      { href: '/services/multi-family-roof-replacement', label: 'Multi-Family Roof Replacement' },
      { href: '/services/multi-family-roof-repair', label: 'Multi-Family Roof Repair' },
      { href: '/services/multi-family-roof-maintenance', label: 'Multi-Family Roof Maintenance' },
    ],
  },
  {
    href: '/services/roof-insurance-claims',
    label: 'Roof Insurance Claims',
    overview: 'Roof Insurance Claims Overview',
    links: [
      { href: '/services/roof-inspections-storm-damage', label: 'Inspections & Storm Damage' },
      { href: '/services/hail-damage', label: 'Hail Damage' },
      { href: '/contact?service=roof-insurance-claims', label: 'Request an Inspection' },
    ],
  },
  {
    href: '/about',
    label: 'About',
    overview: 'About Storm Solutions',
    links: [
      { href: '/about/our-process', label: 'Our Process' },
      { href: workLink.href, label: 'Project Gallery' },
      { href: '/#approach', label: 'Reviews' },
    ],
  },
] as const;
