import type { Metadata } from 'next';
import { site } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy information',
  description:
    'How the Storm Solutions website handles roofing inquiries, contact information and technical information used to protect the inquiry form.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <main id="main">
      <section className="page-heading section">
        <p className="eyebrow">STORM SOLUTIONS / PRIVACY</p>
        <h1 className="display">
          Your information.
          <br />
          Handled with care.
        </h1>
        <p className="page-lead">
          This page explains how information is handled when you use this website or ask us about
          your roof.
        </p>
      </section>
      <section className="article-section split-section section privacy-content">
        <div>
          <p className="eyebrow">WEBSITE & INQUIRIES</p>
          <h2>
            What you
            <br />
            should know.
          </h2>
        </div>
        <div className="detail-list">
          <article>
            <h3>Information you choose to share</h3>
            <p>
              The inquiry form asks for your name, phone number, email address, requested service
              and property ZIP code. You can add optional project details. It also asks for
              permission to contact you about that inquiry.
            </p>
            <p>
              Please include only the information needed to discuss your roof. Avoid sending payment
              details, identification documents or other sensitive information through the form.
            </p>
          </article>
          <article>
            <h3>How an inquiry is used</h3>
            <p>
              The information you provide is used to review your request, contact you and discuss
              assessment or roofing work. Submitting an inquiry does not subscribe you to marketing
              messages or book an appointment.
            </p>
            <p>
              When delivery is available, the website sends the validated inquiry to the business’s
              configured delivery system. A successful submission means that system accepted the
              inquiry. If delivery is unavailable, the form reports an error and offers phone and
              email contact.
            </p>
          </article>
          <article>
            <h3>Technical information and spam protection</h3>
            <p>
              The form uses submission timing, a hidden spam field and temporary request-rate
              information to reduce unwanted submissions. The server may use an IP address supplied
              by the hosting system to limit repeated requests. Contact details and inquiry text are
              not written to application logs by the form handler.
            </p>
            <p>
              The hosting system may process ordinary access and security logs to operate the
              website. Contact us if you have questions about the handling of a particular inquiry.
            </p>
          </article>
          <article>
            <h3>Cookies and external services</h3>
            <p>
              This website does not install advertising trackers or analytics cookies. Fonts and
              editorial images are served with the website. Calling or emailing us opens the phone
              or email application you choose; those applications have their own privacy practices.
            </p>
          </article>
          <article>
            <h3>Questions about your information</h3>
            <p>
              You can ask about information you have shared, request a correction or discuss a
              deletion request by contacting Storm Solutions. Please provide enough context to
              identify your inquiry without sending unnecessary sensitive information.
            </p>
            <p>
              <a className="text-link" href={`mailto:${site.email}`}>
                {site.email}
              </a>
              <br />
              <a className="text-link" href={site.phoneHref}>
                {site.phone}
              </a>
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
