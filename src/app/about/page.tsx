import type { Metadata } from 'next';
import { ProjectGallery } from '@/components/project-gallery';
import { SocialLinks } from '@/components/social-links';

export const metadata: Metadata = {
  title: 'About Storm Solutions',
  description:
    'Storm Solutions Roofing & Construction provides metal roofing, asphalt shingles, roof inspections and repairs, with a practical approach to your property.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <main id="main">
      <section className="page-heading section about-heading">
        <h1 className="display">About Storm Solutions</h1>
        <p className="page-lead">
          Roofing, inspections and repairs. We help homeowners assess their roof and choose the
          right work for their property.
        </p>
      </section>
      <section className="about-layout section" aria-labelledby="about-approach">
        <ProjectGallery layout="mosaic" eager />
        <div className="about-copy">
          <h2 id="about-approach">A practical approach</h2>
          <p className="page-lead">
            Storm Solutions Roofing & Construction is a Houston roofing company built around
            straightforward, reliable workmanship. Serving homeowners across Greater Houston, we
            handle standing seam metal, asphalt shingles, storm damage restoration, and routine
            maintenance. We start every job by evaluating your existing roof and what you’ve noticed
            inside or out. Whether you’re dealing with shingles lifted by wind, hail bruising, or
            leaks after a Gulf storm, our findings guide an honest repair or replacement discussion.
          </p>
          <p className="page-lead">
            Before any work begins, we lay out suitable materials, scope, cost, and timing so you
            can make an informed decision with zero guesswork. In Southeast Texas, a lasting roof
            depends just as much on what sits beneath the surface as the finish on top. That’s why
            we pay close attention to decking integrity, underlayment, tight flashing, and proper
            attic ventilation to make sure your roof is built to handle Houston’s heat, humidity,
            and heavy rain.
          </p>
          <SocialLinks />
        </div>
      </section>
    </main>
  );
}
