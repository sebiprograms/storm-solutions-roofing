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
  paragraphs?: readonly string[];
  intro?: string;
  details?: readonly { title: string; text: string }[];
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
    description: 'Houston is hard on a roof in a slow, steady way.',
    image: replacementImage,
    imageAlt: replacementAlt,
    width,
    height,
    inquiryService: 'roof-replacement',
    paragraphs: [
      'Houston is hard on a roof in a slow, steady way. Months of heat and humidity, afternoon downpours and the occasional tropical system can accelerate the deterioration of roofing materials. A roof that looks fine from the street can still be shedding granules into the gutters, curling at the edges or letting moisture into the decking. These can be more useful indicators of roof condition than age alone.',
      'Architectural asphalt shingles are a popular choice for Houston homes because they balance cost and durability well. Impact-resistant and high wind-rated shingles are worth considering in a part of the country that sees both hail and hurricane-season wind. Standing seam metal costs more up front but offers excellent durability and sheds heavy rain effectively when properly installed. Underlayment and attic ventilation also deserve attention, especially given how hot Houston attics can get.',
      'Storm Solutions Roofing can handle all necessary roofing permits for your replacement, whether your property is within the City of Houston or a surrounding municipality. Many neighborhoods also have deed restrictions or HOA guidelines covering shingle style and color. We can help you understand these requirements before selecting materials and getting the project underway.',
    ],
  },
  {
    slug: 'roof-repair',
    name: 'Roof Repair',
    description: 'Roof leaks rarely show up directly beneath the point where water gets in.',
    image: '/images/roofing-craft.webp',
    imageAlt: 'Gloved hands aligning asphalt shingles on a roof',
    inquiryService: 'roof-maintenance-repairs',
    paragraphs: [
      'Roof leaks rarely show up directly beneath the point where water gets in. Water can run along the decking and rafters before reaching a ceiling, so a stain in the hallway may come from a vent or wall transition several feet away. Some of the most common areas we inspect are plumbing vents, valleys, chimney flashing and the places where a roof meets a dormer or addition.',
      'Wind and storms contribute to much of the roof damage seen throughout Greater Houston. A few lifted or missing shingles after a strong thunderstorm can often be repaired if the surrounding shingles are still in good condition. On an older roof, we also consider whether nearby materials have deteriorated enough to make further problems likely.',
      'If you notice a leak, it helps to keep track of when it appears. Does it happen during wind-driven rain, a long soaking rain or only after a particular storm? That information helps our team narrow down the source. In the meantime, protect the affected interior area where possible and leave climbing onto the roof to us.',
    ],
  },
  {
    slug: 'hail-damage',
    name: 'Hail Damage',
    description: 'Hailstorms in Houston can be surprisingly localized.',
    image: '/images/hail-on-shingles.webp',
    imageAlt: 'Small hailstones scattered across wet asphalt shingles',
    inquiryService: 'roof-inspections-storm-damage',
    paragraphs: [
      'Hailstorms in Houston can be surprisingly localized. One neighborhood may experience significant hail while another just a few streets away sees only rain. The extent of roof damage depends on the size of the hailstones, wind conditions and the age and condition of the roofing material. An older roof can be more vulnerable to impacts than a recently installed one.',
      'Dented gutters, downspouts and outdoor metal fixtures can indicate that hail has passed through your neighborhood. During an inspection, we look for impact marks, displaced granules, cracks and other signs of damage across the roofing surface. Ordinary wear, blistering and foot traffic can sometimes leave similar marks, making a closer examination worthwhile.',
      'Keep a record of the storm date and take photographs of any visible damage from a safe location. Texas homeowners may have separate wind and hail deductibles, depending on their insurance policy. Our team can inspect your roof, document visible damage and explain whether repairs or replacement should be considered.',
    ],
  },
  {
    slug: 'commercial-roofing',
    name: 'Commercial Roofing',
    description:
      'Commercial roofing in Houston often comes down to how effectively a building handles water, heat and wind.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    paragraphs: [
      'Commercial roofing in Houston often comes down to how effectively a building handles water, heat and wind. Many commercial properties have low-slope roofing systems where drainage plays a particularly important role. Clogged drains, restricted scuppers and areas that collect standing water can turn relatively minor roofing defects into interior leaks during heavy rainfall.',
      'Roofing systems vary considerably between buildings. TPO, modified bitumen, built-up roofing and metal panels are common throughout Greater Houston, with each material presenting different maintenance and repair considerations. Rooftop air conditioning units, skylights, pipes and other equipment also create areas that require particular attention.',
      'At Storm Solutions Roofing, we consider the condition of the entire roofing system alongside the needs of the building. Whether the property is a warehouse, office building, retail center or industrial facility, we can help identify immediate concerns and develop a practical approach to repairs, maintenance or replacement.',
    ],
  },
  {
    slug: 'commercial-roof-replacement',
    name: 'Commercial Roof Replacement',
    description:
      'Replacing a commercial roof is often as much about what lies beneath the surface as the roof covering itself.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    paragraphs: [
      'Replacing a commercial roof is often as much about what lies beneath the surface as the roof covering itself. Moisture can accumulate within damaged roofing systems, compromising insulation and contributing to problems that remain hidden for years. Evaluating the existing assembly helps determine which components can remain and which need to be removed or replaced.',
      'Commercial roofing projects in Houston can involve permitting, energy efficiency requirements and considerations surrounding insulation and reflective roofing materials. Storm Solutions Roofing can handle the necessary roofing permits and help determine which requirements apply to your building. We also consider drainage, roof edges, equipment curbs and other details that influence the performance of the finished system.',
      "Scheduling is particularly important for businesses that need to remain operational during construction. We work with property owners and facility managers to plan material deliveries, equipment access, parking and work areas around daily operations. Houston's unpredictable weather also needs to be considered when establishing a realistic construction schedule.",
    ],
  },
  {
    slug: 'commercial-roof-repair',
    name: 'Commercial Roof Repair',
    description:
      'On a flat or low-slope roof, the place where water drips inside can be a considerable distance from where it enters.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    paragraphs: [
      "On a flat or low-slope roof, the place where water drips inside can be a considerable distance from where it enters. Moisture can travel along the roof deck, structural beams or insulation before finding a way into the building. That is why our approach to commercial leak repairs begins with understanding the roof system and the property's history rather than simply examining the ceiling stain.",
      "Common problems include open membrane seams, damaged flashing, loose edge metal, deteriorating sealant and standing water. Houston's prolonged exposure to heat and sunlight can contribute to the deterioration of these materials. Rooftop equipment is another frequent source of problems, particularly when previous installation or servicing has disturbed the surrounding roofing components.",
      'Our team can assess the affected areas and determine whether a targeted repair is appropriate. Information about previous repairs, affected rooms and the weather conditions surrounding a leak can help us locate the source and identify any underlying issues that deserve attention.',
    ],
  },
  {
    slug: 'commercial-roof-maintenance',
    name: 'Commercial Roof Maintenance & Inspection',
    description:
      'Commercial roof problems often develop gradually before becoming apparent during heavy rainfall.',
    ...commercialRoofImage,
    inquiryService: 'commercial-roofing',
    paragraphs: [
      'Commercial roof problems often develop gradually before becoming apparent during heavy rainfall. A blocked drain, lifted membrane seam or deteriorating pipe flashing can remain unnoticed until water enters the building. Routine inspections give us an opportunity to identify these issues before they develop into more extensive repairs.',
      'During a commercial roof inspection, we pay particular attention to drains, scuppers, seams, flashing, rooftop equipment and areas where water tends to collect. With hurricane season running from June through November, a spring inspection can be especially useful for Houston property owners. Additional inspections following significant storms or rooftop equipment work are also worth considering.',
      'Keeping photographs and records of previous inspections provides a clearer picture of how a roofing system is aging. We can help property owners and facility managers identify recurring problems, prioritize maintenance and prepare for larger roofing expenses before they become urgent.',
    ],
  },
  {
    slug: 'multi-family-roofing',
    name: 'Multi-Family Roofing',
    description:
      'Apartment and townhome communities throughout Houston often contain buildings constructed at different times, with different roofing materials and repair histories.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    paragraphs: [
      'Apartment and townhome communities throughout Houston often contain buildings constructed at different times, with different roofing materials and repair histories. One building may have a relatively new roof while another is beginning to show significant wear. Treating the entire property as a single roofing system can make it difficult to establish where attention is needed most.',
      "Houston's summer storms, hurricane-season wind and occasional hail events can affect buildings within the same community differently depending on their exposure, surrounding trees and roof design. At Storm Solutions Roofing, we can assess properties building by building, taking individual roof conditions and previous maintenance into account.",
      'Residents are an important part of any multifamily roofing project. Work near walkways, entrances and parking areas requires coordination, particularly on occupied properties. We work with property managers to establish access requirements, material staging and project schedules while considering the people who live there.',
    ],
  },
  {
    slug: 'multi-family-roof-replacement',
    name: 'Multi-Family Roof Replacement',
    description:
      'Replacing roofs across an apartment community or townhome development requires a different approach from replacing the roof on a single home.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    paragraphs: [
      'Replacing roofs across an apartment community or townhome development requires a different approach from replacing the roof on a single home. Completing the work in phases can help property owners manage expenses, prioritize buildings with the greatest need and limit how many residents are affected at one time.',
      'We begin by considering the condition of each building, including roof age, existing roofing layers, decking and previous repairs. Storm Solutions Roofing can handle the necessary roofing permits for the project and coordinate the scope of work with property management. For larger communities, this information helps establish a realistic replacement schedule.',
      "Communication is particularly important throughout a multifamily roofing project. We work with property managers to coordinate construction schedules, parking arrangements, material staging and resident access. Houston's weather can introduce unexpected delays, so allowing flexibility within the schedule helps keep the overall project manageable.",
    ],
  },
  {
    slug: 'multi-family-roof-repair',
    name: 'Multi-Family Roof Repair',
    description:
      'When leaks are reported in several apartments or townhomes, the cause may be a shared section of roofing.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    paragraphs: [
      'When leaks are reported in several apartments or townhomes, the cause may be a shared section of roofing. A single valley, stretch of wall flashing or blocked drainage outlet can allow water to reach multiple units. Understanding how the buildings are connected helps our team determine whether the damage is isolated or part of a larger roofing problem.',
      'The most useful information for our inspection includes the affected building number, unit, room and date of each leak report. A leak that appears only during wind-driven rain may have a different source from one that develops after several hours of steady rainfall. Photographs of interior stains and previous repairs can also help establish where to begin.',
      'We coordinate with property managers to arrange appropriate roof and interior access where necessary. Examining both the affected units and the roofing system above them allows us to better understand the problem and determine what repairs are needed.',
    ],
  },
  {
    slug: 'multi-family-roof-maintenance',
    name: 'Multi-Family Roof Maintenance & Inspection',
    description:
      'For a property with numerous buildings, keeping a straightforward inventory of each roof can make maintenance decisions considerably easier.',
    ...apartmentRoofImage,
    inquiryService: 'multi-family-roofing',
    paragraphs: [
      'For a property with numerous buildings, keeping a straightforward inventory of each roof can make maintenance decisions considerably easier. Roof type, installation date, previous repairs and recurring concerns all provide useful information when determining which buildings need attention first.',
      "Houston's climate makes roof maintenance an ongoing consideration. Heat, humidity and prolonged sunlight affect roofing materials, while heavy rainfall can expose weaknesses in flashing and drainage systems. Properties with mature trees may also experience debris accumulation in gutters and drains, contributing to moisture problems around roof edges and fascia.",
      'Storm Solutions Roofing can help property managers establish a maintenance approach suited to the needs of their community. Inspections before hurricane season and following major storms can provide useful information for annual repair budgets, reserve planning and future roof replacements.',
    ],
  },
  {
    slug: 'roof-insurance-claims',
    name: 'Roof Insurance Claims',
    description:
      'After a storm, the first priority is making sure your property is safe and preventing further damage where possible.',
    image: '/images/storm-roof.webp',
    imageAlt: 'Shingle roof after rain with storm clouds clearing overhead',
    inquiryService: 'roof-insurance-claims',
    paragraphs: [
      'After a storm, the first priority is making sure your property is safe and preventing further damage where possible. Note the date of the storm, photograph any visible damage from the ground or a window and keep receipts for temporary protective work. Events such as the May 2024 Houston derecho and Hurricane Beryl are reminders of how quickly severe weather can affect properties across Greater Houston.',
      'Texas has specific insurance rules that homeowners should understand. Roofing contractors cannot waive or absorb your insurance deductible, and contractors performing the roofing work cannot act as your public insurance adjuster. Deductibles, coverage and claim deadlines vary by policy, so it is worth reviewing your insurance documents and speaking directly with your insurer.',
      'Storm Solutions Roofing can inspect your property, document visible roof damage and provide a written estimate for recommended repairs or replacement. We can explain our findings and the construction work involved, while your insurance company determines coverage under your policy. Additional guidance is available through the Texas Department of Insurance storm recovery guide or its consumer help line at 800-252-3439.',
    ],
    resource: {
      label: 'Texas Department of Insurance storm recovery guide',
      href: 'https://www.tdi.texas.gov/consumer/storms/recoverytips.html',
    },
  },
] satisfies readonly ServicePage[];

export const roofingProcess = {
  description: 'Every project begins with understanding the condition of your roof.',
  paragraphs: [
    "Every project begins with understanding the condition of your roof. We examine the roofing surface, flashing, vents, drainage and accessible underlying areas where appropriate. We also ask about the property's history, including previous repairs, recurring leaks and any recent storm damage. Understanding these details helps guide our inspection.",
    'After the inspection, we go over what we found and explain which repair or replacement options make sense for your property. We discuss materials, labor, pricing, cleanup and scheduling so you have a clear understanding of the proposed work before making a decision. Storm Solutions Roofing can also handle all necessary roofing permits as part of the project.',
    'Once the work is complete, we review the finished roof with you and discuss any relevant maintenance or care recommendations. We provide the applicable project and warranty documentation for your records, giving you the information you need to look after your roofing system in the years ahead.',
  ],
} as const;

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
