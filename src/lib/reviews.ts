export type CustomerReview = {
  name: string;
  quote: string;
  rating: 1 | 2 | 3 | 4 | 5;
  url: string;
};

export const customerReviews: readonly CustomerReview[] = [
  {
    name: 'Lloyd Everson',
    quote:
      'Outstanding new roof replacement! Very Professional and experienced team … Cleanup was exceptional! Highly recommended!!',
    rating: 5,
    url: 'https://www.google.com/maps/contrib/105791496619639882996/reviews?hl=en',
  },
  {
    name: 'AnthonyFrances Gaeta',
    quote:
      'The installation team was professional, efficient, and did great work. They also kept my property clean throughout the project, which I really appreciated.',
    rating: 5,
    url: 'https://www.google.com/maps/contrib/104195017350456403067/reviews?hl=en',
  },
];
