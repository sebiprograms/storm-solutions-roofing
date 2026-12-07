import Link from 'next/link';
import { Hero } from '@/components/hero';
import { HomeStory } from '@/components/home-story';
import { TextArrow } from '@/components/text-arrow';
import { ClientReviews } from '@/components/client-reviews';
import { TruckJourney } from '@/components/truck-journey';
export default function Home() {
  return (
    <main id="main">
      <Hero />
      <TruckJourney />
      <HomeStory>
        <section className="intro section" id="approach" aria-labelledby="clients-heading">
          <h2 id="clients-heading">
            Hear from
            <br />
            our clients
          </h2>
          <div className="intro-copy">
            <h3>Our Mission:</h3>
            <p>
              From Katy to Clear Lake, we specialize in hail claims, windstorm-rated shingles, and
              standing-seam metal roofs.
            </p>
            <Link href="/about" className="text-link">
              About Storm Solutions <TextArrow />
            </Link>
          </div>
          <ClientReviews />
        </section>
      </HomeStory>
    </main>
  );
}
