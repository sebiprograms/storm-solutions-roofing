import { site } from './site';

export type CustomerReview = {
  name: string;
  quote: string;
  rating: 1 | 2 | 3 | 4 | 5;
  url: string;
};

export const customerReviews: readonly CustomerReview[] = [
  {
    name: 'Lloyd E.',
    quote:
      'Outstanding new roof replacement! Very Professional and experienced team … Cleanup was exceptional! Highly recommended!!',
    rating: 5,
    url: 'https://www.google.com/maps/contrib/105791496619639882996/reviews?hl=en',
  },
  {
    name: 'Chris M.',
    quote:
      'I can’t say enough good things about Chandler and Storm Solutions Roofing & Construction. From start to finish, Chandler was extremely professional, transparent, patient, and responsive throughout the entire process.',
    rating: 5,
    url: site.googleReviews.url,
  },
  {
    name: 'Lynn S.',
    quote:
      'They did very clean work and completed the roof in one day. Highly recommend Chandler and Storm Solutions Roofing / SSR Construction.',
    rating: 5,
    url: site.googleReviews.url,
  },
  {
    name: 'Tom M.',
    quote:
      'The site preparation was methodical and detailed, ensuring the safety of our personal property. The installation and cleanup were performed as agreed, and the new roof looks great.',
    rating: 5,
    url: 'https://www.google.com/maps/contrib/104112330279972281751/reviews?hl=en-US',
  },
];
