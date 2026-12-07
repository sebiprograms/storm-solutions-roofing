import { site } from './site';

export type CustomerReview = {
  name: string;
  quote: string;
  rating?: 1 | 2 | 3 | 4 | 5;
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
  {
    name: 'AnthonyFrances G.',
    quote:
      'Storm Solutions Roofing and Construction did a fantastic job installing my new roof. Chandler was a pleasure to work with from start to finish.',
    rating: 5,
    url: 'https://www.google.com/maps/contrib/104195017350456403067/reviews?hl=en',
  },
  {
    name: 'Kyle',
    quote:
      'He was easy to communicate with and did a great job following up throughout the project. His team did a fantastic job on the installation and my new roof looks great.',
    url: site.googleReviews.url,
  },
  {
    name: 'Steven C.',
    quote: 'Excellent and professional roof repair service. Prompt and courteous workers.',
    url: site.googleReviews.url,
  },
];
