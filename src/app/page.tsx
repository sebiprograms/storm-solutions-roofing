import { Hero } from '@/components/hero';
import { HomeStory } from '@/components/home-story';
export default function Home() {
  return (
    <main id="main">
      <Hero />
      <section className="intro section" id="approach">
        <p className="eyebrow">ABOVE YOUR HOME. BEYOND THE ORDINARY.</p>
        <h2>
          Protection
          <br />
          begins <span className="serif-word">above.</span>
        </h2>
        <div className="intro-copy">
          <span className="cross" aria-hidden="true">
            +
          </span>
          <p>
            A roof is more than a finishing touch. It’s the first line of protection for everything
            beneath it.
          </p>
          <p>
            From a small repair to a full replacement, Storm Solutions brings a clear, considered
            approach to your roof.
          </p>
        </div>
      </section>
      <HomeStory />
    </main>
  );
}
