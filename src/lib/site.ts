export const site = {
  name: 'Storm Solutions Roofing & Construction',
  shortName: 'Storm Solutions',
  phone: '(713) 909-4794',
  phoneHref: 'tel:+17139094794',
  email: 'ceo@stormsolutionsroofing.net',
  serviceArea: 'Houston, Texas',
  instagramUrl: 'https://www.instagram.com/stormsolutions_roofing/',
  googleReviews: {
    rating: '5.0',
    url: 'https://www.google.com/maps?cid=13712813624426170649',
  },
  url: process.env.SITE_URL || 'https://www.stormsolutionsroofing.net',
} as const;

export const socialImage = {
  url: new URL(
    '/images/storm-solutions-woodlands-card.png',
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : site.url,
  ).href,
  width: 1200,
  height: 630,
  type: 'image/png',
  alt: `Storm Solutions Roofing logo and name over finished roofs in The Woodlands — ${site.serviceArea}`,
} as const;
