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
          your home.
        </h2>
        <div className="intro-copy">
          <p>
            Storm Solutions handles metal and shingle roofing, inspections and repairs. We assess
            your roof, explain the options and help you plan the right work.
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
