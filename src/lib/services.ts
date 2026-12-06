export const services = [
  {
    slug: 'standing-seam-metal-roofing',
    name: 'Standing seam metal',
    shortName: 'Metal roofing',
    image: '/images/metal-roof.webp',
    imageAlt: 'Dark standing seam metal roof',
    description:
      'Standing seam panels with concealed fasteners. Assess the profile, gauge and installation requirements for your home.',
    intro:
      'Panel profile, gauge, flashing and roof shape determine a suitable metal roofing system.',
    details: [
      {
        title: 'Panel installation',
        text: 'Raised seams join the panels; concealed fasteners secure them. Installation must accommodate movement, drainage and roof geometry.',
      },
      {
        title: 'Material specification',
        text: 'Storm Solutions recommends considering 24-gauge panels to help limit dents and punctures. Coating, profile, installation and site conditions also affect performance.',
      },
      {
        title: 'Property assessment',
        text: 'Roof pitch, structure, ventilation and transitions inform the specification. An inspection establishes what is suitable for your home.',
      },
    ],
    faq: [
      {
        q: 'Is a metal roof right for every home?',
        a: 'No. Roof shape, pitch, structure, local conditions and budget all matter. An assessment helps establish whether standing seam metal is suitable.',
      },
      {
        q: 'Why discuss 24-gauge metal?',
        a: 'It is the company’s recommended starting point for limiting dents and punctures. Final choices depend on your property and the selected roofing system.',
      },
    ],
  },
  {
    slug: 'asphalt-shingle-roofing',
    name: 'Asphalt shingles',
    shortName: 'Shingle roofing',
    image: '/images/shingle-roof.webp',
    imageAlt: 'Graphite architectural asphalt shingles',
    description:
      'Asphalt shingle roofing and replacement, with profiles and colors to suit your home.',
    intro:
      'Choose shingles for your home and budget, with equal attention to the layers beneath them.',
    details: [
      {
        title: 'Product selection',
        text: 'Compare profile, color and specifications with your home’s architecture and budget. Product ratings vary; discuss the specific material before deciding.',
      },
      {
        title: 'Roof preparation',
        text: 'Deck condition, underlayment, ventilation, flashing and edges affect the finished roof. An assessment identifies what needs attention.',
      },
      {
        title: 'Repair or replace?',
        text: 'An isolated issue may suit a targeted repair. Widespread wear can point toward replacement. Establish the roof’s condition first.',
      },
    ],
    faq: [
      {
        q: 'Can a damaged section be repaired?',
        a: 'Sometimes. Condition, age and the availability of matching shingles affect the options. An inspection helps determine whether a local repair is appropriate.',
      },
      {
        q: 'Can I choose the color and profile?',
        a: 'Shingles come in different styles and colors. Discuss suitable choices after establishing your roof and project requirements.',
      },
    ],
  },
  {
    slug: 'roof-inspections-storm-damage',
    name: 'Inspections & storm damage',
    shortName: 'Roof inspections',
    image: '/images/storm-roof.webp',
    imageAlt: 'Suburban roof beneath storm clouds',
    description:
      'Roof assessments after storms, leaks or signs of wear. Understand the condition and your repair options.',
    intro:
      'An inspection identifies visible roofing issues and informs the next steps for your property.',
    details: [
      {
        title: 'Signs to look for',
        text: 'Missing shingles, loose metal, interior staining, debris impact or a new leak warrant an assessment. Some damage is difficult to spot from the ground.',
      },
      {
        title: 'What to share',
        text: 'Tell us what changed and when it began. Safe ground-level photos and details of interior leaks can help guide the assessment.',
      },
      {
        title: 'After the assessment',
        text: 'Review the findings and repair or replacement options. Confirm scope, pricing and scheduling directly with the team.',
      },
    ],
    faq: [
      {
        q: 'Should I climb onto my roof after a storm?',
        a: 'Stay on the ground. Note visible changes or interior leaks and take photos only from a safe location. Leave roof access to a professional.',
      },
      {
        q: 'Does an inquiry book an inspection?',
        a: 'No. The team must confirm availability, the property location and appointment details with you.',
      },
    ],
  },
  {
    slug: 'roof-maintenance-repairs',
    name: 'Maintenance & repairs',
    shortName: 'Roof repairs',
    image: '/images/roofing-craft.webp',
    imageAlt: 'Careful asphalt shingle installation',
    description:
      'Targeted roof repairs and scheduled tune-ups for damaged shingles, leaks and general wear.',
    intro: 'Assess the source of the problem, then match the repair to the roof’s condition.',
    details: [
      {
        title: 'Leak assessment',
        text: 'Water can travel before appearing inside. Consider surrounding roof details as well as the visible leak to identify the source.',
      },
      {
        title: 'Repairs and tune-ups',
        text: 'Ask about shingle repairs and maintenance. Share recent changes, previous work and signs of wear inside or outside.',
      },
      {
        title: 'Scope of work',
        text: 'Wider wear or material limitations may affect repair options. Discuss those findings before agreeing on work.',
      },
    ],
    faq: [
      {
        q: 'What kinds of repairs can I ask about?',
        a: 'Damaged or missing shingles, leaks, loose details and general wear. The team can confirm whether the work is within scope after assessment.',
      },
      {
        q: 'How often should my roof be checked?',
        a: 'The interval depends on age, material, surroundings and recent weather. Ask about a maintenance schedule suited to your property.',
      },
    ],
  },
] as const;
export type Service = (typeof services)[number];
export function getService(slug: string) {
  return services.find((service) => service.slug === slug);
}

export const propertyServicesHeading = 'Roofing & construction services';
export const propertyServicesLead =
  'Roofing for Houston homes, businesses & multi-family properties';
export const propertyServicesIntro =
  'Every roofing job comes with its own set of variables, different structures, different budgets, and different goals. We look at what you own and build a plan around what makes the most sense for you.';

export const propertyServices = [
  {
    slug: 'residential-roofing',
    name: 'Residential Roofing',
    image: '/images/residential-roofing.webp',
    imageAlt: 'Gray home with a pitched asphalt shingle roof',
    width: 1200,
    height: 900,
    description:
      'We repair and replace asphalt shingle and metal roofs for Houston homeowners. A roof inspection is a good place to start if you’ve spotted a leak or storm damage.',
    links: [
      { label: 'Asphalt shingles', href: '/services/asphalt-shingle-roofing' },
      { label: 'Metal roofing', href: '/services/standing-seam-metal-roofing' },
    ],
  },
  {
    slug: 'multi-family-roofing',
    name: 'Multi-Family Roofing',
    image: '/images/townhome-roofing.webp',
    imageAlt: 'Attached townhomes with gabled roofs and garage entrances',
    width: 1200,
    height: 900,
    description:
      'For apartments, townhomes and properties with several buildings. We’ll work through the roof repairs or replacement with the owner or property manager.',
    links: [{ label: 'Discuss your property', href: '/contact?service=multi-family-roofing' }],
  },
  {
    slug: 'commercial-roofing',
    name: 'Commercial Roofing',
    image: '/images/commercial-building-roof.webp',
    imageAlt: 'Aerial view of a warehouse roof with loading docks and parked trucks',
    width: 1200,
    height: 900,
    description:
      'Roof trouble can interrupt a working day. Talk with us about repairs or replacement for your commercial building.',
    links: [{ label: 'Request an inspection', href: '/contact?service=commercial-roofing' }],
  },
] as const;

export const inquiryServices = [
  ...services.map(({ slug, shortName: name, image, imageAlt }) => ({
    slug,
    name,
    image,
    imageAlt,
  })),
  ...propertyServices.map(({ slug, name, image, imageAlt }) => ({
    slug,
    name,
    image,
    imageAlt,
  })),
];

export const inquiryServiceSlugs = [
  ...inquiryServices.map((service) => service.slug),
  'unsure',
] as const;

export function getInquiryService(slug?: string) {
  return inquiryServices.find((service) => service.slug === slug);
}
