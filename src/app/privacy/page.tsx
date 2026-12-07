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
        <h1 className="display">Privacy information</h1>
        <p className="page-lead">
          This page explains how information is handled when you use this website or ask us about
          your roof.
        </p>
      </section>
      <section className="article-section split-section section privacy-content">
        <h2>Website & inquiries</h2>
        <div className="detail-list">
          <article>
            <h3>Information you choose to share</h3>
            <p>
              The inquiry and estimate forms ask for your name, phone number, email address and
              property address. The estimate form includes the city, state and ZIP code. You can
              share your requested service and optional project details. Each form asks for
              permission to contact you about your request.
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
              A successful submission means your request was saved in the business’s lead database.
              Configured CRM and notification services receive updates from a delivery queue. If a
              delivery service is temporarily unavailable, your saved request remains available for
              follow-up and delivery can be retried. If the request cannot be saved, the form
              reports an error and offers phone and email contact.
            </p>
          </article>
          <article>
            <h3>Roof estimates and property information</h3>
            <p>
              Your contact information is saved before the estimator begins a property lookup. The
              business can follow up even if you leave before completing an estimate. After you
              submit the estimate form, the website sends the property address to configured
              geographic-data services to locate the building. These include Texas StratMap address
              points and Harris County Appraisal District parcels, with Census address lookup as a
              fallback. Available data, its source and any measurement assumptions are shown during
              the estimate.
            </p>
            <p>
              Building measurements, your roofing selections and a preliminary price range can be
              added to the same lead record. An estimate is free and subject to professional
              inspection. Uncertain or unavailable property data is referred for manual assessment.
              Submitting a request does not confirm an inspection appointment.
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
              The estimator uses a necessary, temporary session cookie to associate your estimate
              with your saved request and let you resume it. The session expires after inactivity or
              its maximum lifetime. Contact information is not stored in that cookie or in browser
              local storage.
            </p>
            <p>
              When you submit a form, campaign tags and advertising click identifiers already
              present in the page URL may be saved with the request to identify its source. The
              referring website’s hostname may also be recorded. Storm Solutions does not add
              advertising trackers or analytics cookies. Website photographs and fonts are served
              with the website. The optional roof map loads after your contact details have been
              saved. Depending on the configured provider, it requests public aerial imagery from
              USDA and USGS or displays ArcGIS imagery supplied by Esri. These services receive the
              requested map area and ordinary network request information. We do not send your name,
              phone number or email address to geographic providers. Calling or emailing us opens
              the application you choose; those applications have their own privacy practices.
            </p>
            <p>
              When ArcGIS imagery is enabled, Esri receives requests for the displayed map area and
              ordinary technical information such as your IP address and browser information. Its
              handling of this information is described in the{' '}
              <a
                href="https://www.esri.com/en-us/privacy/privacy-statements/privacy-statement"
                target="_blank"
                rel="noopener noreferrer"
              >
                Esri Privacy Statement
              </a>{' '}
              and applicable{' '}
              <a
                href="https://www.esri.com/en-us/privacy/privacy-statements/privacy-supplement"
                target="_blank"
                rel="noopener noreferrer"
              >
                Products &amp; Services supplement
              </a>
              . See our <a href="/terms">website terms</a> for map and estimate information.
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
