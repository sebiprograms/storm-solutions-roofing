export const services = [
  {
    slug: 'standing-seam-metal-roofing',
    name: 'Standing seam metal',
    shortName: 'Metal roofing',
    eyebrow: 'CLEAN LINES. CONSIDERED PROTECTION.',
    image: '/images/metal-roof.webp',
    imageAlt: 'Generated editorial photograph of a dark standing seam metal roof',
    description:
      'A crisp architectural profile. Concealed fasteners. A roofing system chosen as carefully for its function as its finish.',
    intro:
      'Metal roofing begins with the details: panel profile, gauge, fastening, flashing and the shape of your roof. We help you understand the choices before deciding on a system.',
    details: [
      {
        title: 'A system, not just a surface',
        text: 'Raised seams connect the panels while concealed fasteners keep the main roof surface clean. The right installation must account for movement, drainage and roof geometry.',
      },
      {
        title: 'A considered specification',
        text: 'Storm Solutions recommends considering 24-gauge panels to help reduce the risk of dents and punctures. Gauge alone does not determine performance; coating, profile, installation and site conditions matter too.',
      },
      {
        title: 'Start with your property',
        text: 'Roof pitch, existing structure, ventilation and transitions all inform a metal roof assessment. An inspection is the place to establish what is suitable for your home.',
      },
    ],
    faq: [
      {
        q: 'Is a metal roof right for every home?',
        a: 'Not necessarily. Roof shape, pitch, structure, local conditions and budget all matter. An assessment can help establish whether a standing seam system is a suitable choice.',
      },
      {
        q: 'Why discuss 24-gauge metal?',
        a: 'It is the company’s recommended starting point for limiting dents and punctures. Final material choices should follow the requirements of your property and the selected roofing system.',
      },
    ],
  },
  {
    slug: 'asphalt-shingle-roofing',
    name: 'Asphalt shingles',
    shortName: 'Shingle roofing',
    eyebrow: 'FAMILIAR MATERIAL. THOUGHTFUL EXECUTION.',
    image: '/images/shingle-roof.webp',
    imageAlt: 'Generated editorial photograph of graphite architectural asphalt shingles',
    description:
      'Versatile in style and practical for many homes. A familiar roofing material, installed with attention to the details that matter.',
    intro:
      'Shingles offer a wide choice of profiles and finishes. The lasting value comes from choosing an appropriate product and treating the whole roof as one connected system.',
    details: [
      {
        title: 'Find the right fit',
        text: 'Consider the profile, color and specifications alongside your home’s architecture and budget. Product ratings vary, so we discuss the actual material rather than make blanket promises.',
      },
      {
        title: 'Look beneath the shingles',
        text: 'Deck condition, underlayment, ventilation, flashing and edges deserve as much attention as the visible finish. An assessment helps identify what the roof needs.',
      },
      {
        title: 'Repair or replace?',
        text: 'An isolated issue may call for a targeted repair. Widespread wear can point toward replacement. Start by understanding the condition of the roof before choosing a direction.',
      },
    ],
    faq: [
      {
        q: 'Can a damaged section be repaired?',
        a: 'Sometimes. The condition, age and availability of matching shingles influence the options. An inspection helps determine whether a local repair is appropriate.',
      },
      {
        q: 'Can I choose the color and profile?',
        a: 'Shingles are available in different styles and colors. We can discuss suitable choices after understanding your roof and project requirements.',
      },
    ],
  },
  {
    slug: 'roof-inspections-storm-damage',
    name: 'Inspections & storm damage',
    shortName: 'Roof inspections',
    eyebrow: 'CLARITY AFTER THE WEATHER.',
    image: '/images/storm-roof.webp',
    imageAlt: 'Generated editorial photograph of a suburban roof beneath storm clouds',
    description:
      'A closer look when something feels wrong. Understand the condition of your roof and make your next decision with clearer information.',
    intro:
      'A storm, a leak or an aging roof can raise a lot of questions. An inspection starts with the condition of your property, so you can understand the issues and discuss sensible next steps.',
    details: [
      {
        title: 'Know when to ask',
        text: 'Missing shingles, loose metal, staining inside the home, debris impact or a new leak are reasons to request a roof assessment. Some damage is difficult to identify from the ground.',
      },
      {
        title: 'Let someone take a closer look',
        text: 'Tell us what you have noticed and when it began. We can discuss an assessment of visible roofing conditions and the areas that need further attention.',
      },
      {
        title: 'Understand your options',
        text: 'Talk through the findings and possible repair or replacement options before deciding what to do. Any scheduling, scope and pricing should be confirmed directly.',
      },
    ],
    faq: [
      {
        q: 'Should I climb onto my roof after a storm?',
        a: 'Stay on the ground. You can note visible changes or interior leaks and share photos taken safely. Leave closer access and assessment to a roofing professional.',
      },
      {
        q: 'Does an inquiry book an inspection?',
        a: 'No. Your inquiry starts a conversation. The team must confirm availability, the property location and any appointment details with you.',
      },
    ],
  },
  {
    slug: 'roof-maintenance-repairs',
    name: 'Maintenance & repairs',
    shortName: 'Roof repairs',
    eyebrow: 'SMALL DETAILS. REAL DIFFERENCE.',
    image: '/images/roofing-craft.webp',
    imageAlt: 'Generated editorial photograph of careful asphalt shingle installation',
    description:
      'Targeted repairs and scheduled tune-ups. Give the small things attention before they become bigger decisions.',
    intro:
      'A loose shingle, a worn transition or a persistent leak deserves a closer look. Maintenance begins with understanding what is happening, then matching the work to the issue.',
    details: [
      {
        title: 'Target the source',
        text: 'Water can travel before it appears inside. A repair assessment considers the visible issue and surrounding details rather than assuming the first sign tells the whole story.',
      },
      {
        title: 'Keep an eye on the details',
        text: 'Shingle repairs and scheduled tune-ups are part of our services. Tell us about recent changes, previous work and anything you have noticed inside or outside.',
      },
      {
        title: 'Choose a proportionate response',
        text: 'A repair should fit the roof’s condition. If wider wear or material limitations affect the options, discuss those before agreeing on work.',
      },
    ],
    faq: [
      {
        q: 'What kinds of repairs can I ask about?',
        a: 'Start with the issue you have noticed: damaged or missing shingles, a leak, a loose detail or general wear. The team can discuss whether it is within scope after assessment.',
      },
      {
        q: 'How often should my roof be checked?',
        a: 'The right interval depends on age, material, surroundings and recent weather. Ask about an appropriate maintenance schedule for your property.',
      },
    ],
  },
] as const;
export type Service = (typeof services)[number];
export function getService(slug: string) {
  return services.find((service) => service.slug === slug);
}
