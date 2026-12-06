import { roofProjects } from './projects';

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

type ServicePage = {
  slug: string;
  name: string;
  description: string;
  image: string;
  imageAlt: string;
  width?: number;
  height?: number;
  inquiryService?: string;
  sectionHeading?: string;
  intro?: string;
  details: readonly { title: string; text: string }[];
  faq?: readonly { q: string; a: string }[];
  resource?: { label: string; href: string };
};

const { image: replacementImage, imageAlt: replacementAlt, width, height } = roofProjects[0];

const commercialRoofImage = {
  image: '/images/commercial-flat-roof.webp',
  imageAlt: 'Low-slope commercial roof with membrane seams and rooftop HVAC units',
};

const apartmentRoofImage = {
  image: '/images/apartment-roofs.webp',
  imageAlt: 'Aerial view of shingle roofs on apartment buildings around a courtyard',
};

const roofingPages = [
  {
    slug: 'roof-replacement',
    name: 'Roof Replacement',
    description:
      'Replacing an aging or storm-damaged roof in Houston? Compare asphalt shingles and standing seam metal, and find out what your roof needs.',
    image: replacementImage,
    imageAlt: replacementAlt,
    width,
    height,
    inquiryService: 'roof-replacement',
    sectionHeading: 'Planning your replacement',
    details: [
      {
        title: 'When replacement makes sense',
        text: 'Widespread wear, repeated leaks or damage across several slopes can point toward replacement. An inspection helps weigh the condition of the whole roof against the cost of more repairs.',
      },
      {
        title: 'What goes into the quote',
        text: 'Compare the roof covering along with tear-off, any decking repairs, underlayment, flashing and ventilation. Roof pitch and shape help determine which materials fit.',
      },
    ],
  },
  {
    slug: 'roof-repair',
    name: 'Roof Repair',
    description:
      'Houston roof repairs for leaks, missing shingles and loose flashing. Start with an inspection to locate the problem and discuss the repair.',
    image: '/images/roofing-craft.webp',
    imageAlt: 'Gloved hands aligning asphalt shingles on a roof',
    inquiryService: 'roof-maintenance-repairs',
    sectionHeading: 'Finding the source',
    details: [
      {
        title: 'Leaks around vents, valleys and walls',
        text: 'Water can travel before it stains a ceiling. Share where the stain appeared and which rains bring it back. That helps narrow the search to roof transitions, vents and the area upslope.',
      },
      {
        title: 'Missing shingles and loose roof details',
        text: 'A small area of damage may be repairable when the surrounding material is sound. If damage spans several areas, we can discuss whether a larger repair or replacement makes sense.',
      },
    ],
  },
  {
    slug: 'hail-damage',
    name: 'Hail Damage',
    description:
      'Request a hail damage roof inspection in Houston after a storm. Find out what to look for from the ground and what to tell your roofer.',
    image: '/images/hail-on-shingles.webp',
    imageAlt: 'Small hailstones scattered across wet asphalt shingles',
    inquiryService: 'roof-inspections-storm-damage',
    sectionHeading: 'After a hailstorm',
    details: [
      {
        title: 'What you can see safely',
        text: 'From the ground, look for dented downspouts, fallen shingle pieces or changes you can see from a window. Note new stains or drips inside and when they first appeared.',
      },
      {
        title: 'What a roof inspection checks',
        text: 'An inspection considers the pattern and location of marks on shingles, vents, flashing and other roof surfaces. The extent of damage and the condition of nearby material guide the repair options.',
      },
    ],
  },
  {
    slug: 'commercial-roofing',
    name: 'Commercial Roofing',
    description:
      'Roof repair, replacement and maintenance for Houston commercial properties. Discuss the condition of your roof and the needs of your building.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    sectionHeading: 'Roofing for an active building',
    details: [
      {
        title: 'Roof condition and building use',
        text: 'Roof type, drainage, rooftop equipment and previous repairs all affect the work. An inspection helps identify what needs attention now and what to budget for later.',
      },
      {
        title: 'Access and scheduling',
        text: 'Tell us about business hours, loading areas and roof access. These details help plan the inspection and any work around the people using the building.',
      },
    ],
  },
  {
    slug: 'commercial-roof-replacement',
    name: 'Commercial Roof Replacement',
    description:
      'Plan a Houston commercial roof replacement around the existing roof system, rooftop equipment and day-to-day building operations.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    sectionHeading: 'Scoping a commercial replacement',
    details: [
      {
        title: 'Review the existing roof assembly',
        text: 'The condition of the roof covering, insulation and deck helps establish what can stay and what needs removal. Drains, roof edges and equipment curbs also belong in the scope.',
      },
      {
        title: 'Plan for deliveries and equipment',
        text: 'Identify where materials can be staged and which entrances or loading lanes need to stay open. Discuss any equipment access or shutdown windows before work is scheduled.',
      },
    ],
  },
  {
    slug: 'commercial-roof-repair',
    name: 'Commercial Roof Repair',
    description:
      'Get a commercial roof leak assessed in Houston. Check seams, drains and flashing around rooftop equipment to help locate the source.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    sectionHeading: 'Tracing a commercial roof leak',
    details: [
      {
        title: 'Check roof details near the leak',
        text: 'Open seams, punctures and flashing around pipes or equipment can let water in. On a low-slope roof, the entry point can be some distance from the interior drip.',
      },
      {
        title: 'Share the building history',
        text: 'Mark the affected rooms on a floor plan and note recent rooftop equipment work or previous patches. That gives the inspector a starting point on a large roof.',
      },
    ],
  },
  {
    slug: 'commercial-roof-maintenance',
    name: 'Commercial Roof Maintenance & Inspection',
    description:
      'Schedule a commercial roof inspection in Houston and plan maintenance around drainage, seams, flashings and rooftop equipment.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    sectionHeading: 'What to keep an eye on',
    details: [
      {
        title: 'Drainage and roof traffic',
        text: 'Keep track of recurring ponding, blocked drains and wear along paths to rooftop equipment. Take note when other trades work on the roof so new penetrations can be checked.',
      },
      {
        title: 'Inspection records',
        text: 'Keep a record of previous repairs and the roof areas inspected. Use it to decide what to revisit after severe weather and which items belong in the next maintenance budget.',
      },
    ],
  },
  {
    slug: 'multi-family-roofing',
    name: 'Multi-Family Roofing',
    description:
      'Roof inspections, repairs and replacements for Houston apartments, townhomes and multi-building properties.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    sectionHeading: 'Managing more than one roof',
    details: [
      {
        title: 'Work through the property by building',
        text: 'Roofs on the same property can have different ages, materials and repair histories. A building list helps the owner or property manager prioritize the roofs that need attention.',
      },
      {
        title: 'Plan around residents',
        text: 'Share access rules, parking constraints and notice requirements up front. These details matter when the work affects busy walkways, entrances or occupied units.',
      },
    ],
  },
  {
    slug: 'multi-family-roof-replacement',
    name: 'Multi-Family Roof Replacement',
    description:
      'Plan roof replacement for Houston apartments or townhomes by building, with a scope and schedule that account for residents and property access.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    sectionHeading: 'Planning a phased replacement',
    details: [
      {
        title: 'Set the order of work',
        text: 'Start with the roof condition and leak history of each building. Grouping buildings into phases can help coordinate budgets, material staging and resident notices.',
      },
      {
        title: 'Coordinate shared spaces',
        text: 'Agree on where crews and materials can go before work starts. Identify how each phase affects parking, pedestrian routes and access to occupied units.',
      },
    ],
  },
  {
    slug: 'multi-family-roof-repair',
    name: 'Multi-Family Roof Repair',
    description:
      'Request an inspection for leaks or roof damage at a Houston apartment or townhome property. Share the affected buildings and units.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    sectionHeading: 'Reporting leaks by building and unit',
    details: [
      {
        title: 'Collect the details from residents',
        text: 'Include the building number, unit, room and date of each report. Note whether the leak returns in heavy rain or when wind comes from a particular direction.',
      },
      {
        title: 'Identify shared roof areas',
        text: 'Reports from nearby units can point toward a shared valley, wall transition or drainage area. Arrange access with the property manager so the inspector can compare what’s happening above and inside.',
      },
    ],
  },
  {
    slug: 'multi-family-roof-maintenance',
    name: 'Multi-Family Roof Maintenance & Inspection',
    description:
      'Set up roof inspections and maintenance planning for Houston apartment and townhome properties, one building at a time.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    sectionHeading: 'Tracking roof condition across the property',
    details: [
      {
        title: 'Start with a building inventory',
        text: 'Record the roof material, known installation date, previous repairs and current concerns for each building. Add photos where they help show changes over time.',
      },
      {
        title: 'Use findings to plan upcoming work',
        text: 'Log repeated leaks, loose flashing and drainage problems beside each building. Keep those notes when setting priorities for repairs and future replacement.',
      },
    ],
  },
  {
    slug: 'roof-insurance-claims',
    name: 'Roof Insurance Claims',
    description:
      'Suspect storm damage to your Houston roof? Learn what to document for your insurance company and request a roofing inspection.',
    image: '/images/storm-roof.webp',
    imageAlt: 'Shingle roof after rain with storm clouds clearing overhead',
    inquiryService: 'roof-insurance-claims',
    sectionHeading: 'What to do after roof damage',
    details: [
      {
        title: 'Record what changed',
        text: 'Write down the date of the storm and where damage or leaks appeared. Take photos from a safe location and keep receipts for any temporary work.',
      },
      {
        title: 'Talk to your insurance company',
        text: 'Report damage promptly and ask your insurer which photos, estimates and other records it needs. Your insurer can explain coverage, deductibles and the steps to file a claim.',
      },
      {
        title: 'Get the roof inspected',
        text: 'We can assess the roof, explain the visible damage and discuss repair or replacement options. Your insurer reviews the claim and makes the coverage decision.',
      },
    ],
    resource: {
      label: 'Texas Department of Insurance storm recovery guide',
      href: 'https://www.tdi.texas.gov/consumer/storms/recoverytips.html',
    },
  },
] satisfies readonly ServicePage[];

export const servicePages: readonly ServicePage[] = [...services, ...roofingPages];

export function getService(slug: string) {
  return servicePages.find((service) => service.slug === slug);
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
      { label: 'Roof replacement', href: '/services/roof-replacement' },
      { label: 'Roof repair', href: '/services/roof-repair' },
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
    links: [
      { label: 'Explore multi-family roofing', href: '/services/multi-family-roofing' },
      { label: 'Discuss your property', href: '/contact?service=multi-family-roofing' },
    ],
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
    links: [
      { label: 'Explore commercial roofing', href: '/services/commercial-roofing' },
      { label: 'Request an inspection', href: '/contact?service=commercial-roofing' },
    ],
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
  ...roofingPages
    .filter(({ slug }) => slug === 'roof-replacement' || slug === 'roof-insurance-claims')
    .map(({ slug, name, image, imageAlt }) => ({ slug, name, image, imageAlt })),
];

export const inquiryServiceSlugs = [
  ...inquiryServices.map((service) => service.slug),
  'unsure',
] as const;

export function getInquiryService(slug?: string) {
  return inquiryServices.find((service) => service.slug === slug);
}
