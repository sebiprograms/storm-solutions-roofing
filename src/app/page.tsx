import { Hero } from '@/components/hero';
import { HomeStory } from '@/components/home-story';
import { HomeReviews } from '@/components/home-reviews';
export default function Home() {
  return (
    <main id="main">
      <Hero />
      <HomeStory>
        <HomeReviews />
      </HomeStory>
    </main>
  );
}
