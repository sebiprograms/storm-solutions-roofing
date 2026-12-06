export type RoofProject = {
  id: string;
  image: string;
  imageAlt: string;
  width: number;
  height: number;
  caption: string;
  sourceUrl: string;
};

export const roofProjects: readonly RoofProject[] = [
  {
    id: 'cypress-roof-replacement',
    image: '/images/projects/cypress-roof-replacement.webp',
    imageAlt: 'Aerial view of a completed dark shingle roof on a large brick home',
    width: 1600,
    height: 900,
    caption: 'Cypress roof replacement',
    sourceUrl: 'https://www.instagram.com/stormsolutions_roofing/p/Dfm5UFsG3fX/',
  },
  {
    id: 'spring-shingle-roof',
    image: '/images/projects/spring-shingle-roof.webp',
    imageAlt: 'Completed dark shingle roof surrounded by mature trees',
    width: 1600,
    height: 1200,
    caption: 'Spring roof replacement',
    sourceUrl: 'https://www.instagram.com/stormsolutions_roofing/p/DfStZ6mGB5_/',
  },
  {
    id: 'spring-brick-home',
    image: '/images/projects/spring-brick-home.webp',
    imageAlt: 'Finished shingle roof on a brick home beside a driveway',
    width: 1600,
    height: 1200,
    caption: 'Brick home in Spring',
    sourceUrl: 'https://www.instagram.com/stormsolutions_roofing/p/De_9TDDERiO/',
  },
  {
    id: 'spring-front-roof',
    image: '/images/projects/spring-front-roof.webp',
    imageAlt: 'Front aerial view of a brick and stone home with a completed gray shingle roof',
    width: 1280,
    height: 1600,
    caption: 'New shingle roof in Spring',
    sourceUrl: 'https://www.instagram.com/stormsolutions_roofing/p/DerSm_6jsRM/',
  },
  {
    id: 'woodlands-roofs',
    image: '/images/projects/woodlands-roofs.webp',
    imageAlt: 'Aerial view of finished shingle roofs on neighboring homes',
    width: 1200,
    height: 1600,
    caption: 'Finished roofs in The Woodlands',
    sourceUrl: 'https://www.instagram.com/stormsolutions_roofing/p/DekCAkQGwQQ/',
  },
  {
    id: 'spring-overhead-roof',
    image: '/images/projects/spring-overhead-roof.webp',
    imageAlt: 'Overhead view of a finished hip roof with a chimney and roof vents',
    width: 1600,
    height: 1200,
    caption: 'Spring roof · overhead view',
    sourceUrl: 'https://www.instagram.com/stormsolutions_roofing/p/De_9TDDERiO/',
  },
];
