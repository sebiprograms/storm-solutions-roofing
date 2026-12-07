import { Hero } from '@/components/hero';
import { HomeStory } from '@/components/home-story';
import { HomeReviews } from '@/components/home-reviews';
import { TruckJourney } from '@/components/truck-journey';
export default function Home() {
  return (
    <main id="main">
      <Hero />
      <TruckJourney />
      <HomeStory>
        <HomeReviews />
      </HomeStory>
    </main>
  );
}
