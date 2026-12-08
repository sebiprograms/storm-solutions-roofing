import type { Metadata } from 'next';
import { DemoHero } from '@/components/demo-hero';
import { HomeStory } from '@/components/home-story';
import { HomeReviews } from '@/components/home-reviews';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function Home() {
  return (
    <main id="main">
      <DemoHero />
      <HomeStory>
        <HomeReviews />
      </HomeStory>
    </main>
  );
}
