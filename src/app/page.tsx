import Link from 'next/link';
import { Hero } from '@/components/hero';
import { HomeStory } from '@/components/home-story';
import { TextArrow } from '@/components/text-arrow';
export default function Home() {
  return (
    <main id="main">
      <Hero />
      <section className="intro section" id="approach">
        <h2>
          Roofing for
          <br />
          your home
        </h2>
        <div className="intro-copy">
          <h3>Our mission</h3>
          <p>
            From Katy to Clear Lake, we handle hail claims, windstorm-rated shingles, and
            standing-seam metal roofs.
          </p>
          <Link href="/about" className="text-link">
            About Storm Solutions <TextArrow />
          </Link>
        </div>
      </section>
      <HomeStory />
    </main>
  );
}
