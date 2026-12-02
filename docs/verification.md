# Verification and implementation report

Verified locally on 1 December 2026 (America/Chicago). This report records actual checks and observed limits, not a claim of field performance or a production launch.

## Delivered experience

The visual direction treats a roof as architecture: large condensed typography, chalk and graphite, a restrained violet brand accent, architectural photography and contrasting editorial scales. The homepage moves through the opening, brand introduction, interactive services, roof assembly, material gallery, storm guidance, process and contact invitation.

Implemented pages: home, services overview, standing seam metal, asphalt shingles, inspections/storm damage, maintenance/repairs, about, contact and privacy. A custom 404, sitemap, robots, social sharing image, canonical metadata, business structured data and seven legacy redirects are included. No fabricated company portfolio or credentials are used.

Next.js App Router, React, TypeScript and custom CSS provide the application. Fonts and images are self-hosted. Server-rendered pages limit client JavaScript to the service index, roof assembly, navigation disclosure and inquiry form. No heavy animation or 3D dependency is used.

## Signature interaction and refinement

The roof assembly separates into surface, weather barrier and deck as desktop visitors scroll. Selecting a layer takes control from the scroll animation and explains that layer in plain language. A direct open/close control and keyboard/touch layer buttons provide the lightweight alternative. Reduced-motion and older-browser visitors keep manual access.

Desktop and mobile browser captures informed more than two refinement passes:

1. Established the cinematic opening and adjusted responsive type scale and photographic crops before expanding the site.
2. Increased body copy to readable sizes, tightened the mobile assembly composition, improved image labels and strengthened control contrast after an axe finding.
3. Added a close material photograph to vary visual scale, refined the editorial gallery and contact composition, and replaced cramped tablet navigation with the tested disclosure.
4. Improved LCP image priority and mobile rendering, eliminated unnecessary source upscaling, added responsive image sizes and deferred the inactive service photo until requested. Its predecessor remains visible while the replacement loads.

A final engineering review also fixed strict loopback-origin handling in development, skip-link clipping, accessible brand spacing, Next scroll restoration and the JavaScript-disabled form path.

## Checks

| Check                          | Result                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                     | Pass                                                                                                                        |
| ESLint                         | Pass                                                                                                                        |
| Production build               | Pass; nine content routes plus metadata/API/404 routes generated                                                            |
| API/handler tests              | 16 pass                                                                                                                     |
| Chromium browser tests         | 18 pass                                                                                                                     |
| axe WCAG 2 A/AA + 2.1 AA rules | No violations across all nine content pages at 390px                                                                        |
| Responsive layout              | No horizontal overflow at 375, 390, 430, 768, 1024, 1440 and 1920px                                                         |
| Mobile/tablet disclosure       | Navigation, close-after-link and Escape tested at 390 and 768px                                                             |
| Service interaction            | Deferred image loading, service selection, matching detail link and FAQ tested                                              |
| Motion                         | Actual scroll separation and manual takeover tested; keyboard/reduced-motion controls tested                                |
| Inquiry flow                   | Preselection, native validation, real API/local file write, truthful unsent confirmation, errors and preserved input tested |
| No JavaScript                  | Core content and phone/email alternatives visible; online form hidden to avoid an unsupported native submission             |
| Metadata/migration             | Canonical, sitemap, preview robots, seven 308 redirects and custom 404 tested                                               |
| Dependency audit               | Zero known vulnerabilities in the installed dependency set                                                                  |

API coverage includes malformed/oversized requests, consent and field errors, honeypot/timing checks, origin rejection, bounded rate limits, production configuration failure, webhook failure/timeout/success and production refusal of local capture. The browser local-capture test uses synthetic details and removes its file. No third-party inquiry or email was sent.

Automated accessibility checks supplement manual visual and keyboard inspection. They do not establish full accessibility conformance. Chromium was tested; physical devices, VoiceOver/NVDA and full WebKit/Firefox coverage remain external verification opportunities.

## Performance measurements

Lighthouse 13.6.0 audited the local production server. Mobile uses simulated throttling: 150ms RTT, 1,638.4 Kbps throughput and 4× CPU slowdown at a 412 × 823 viewport. Desktop uses the desktop preset. These are lab snapshots; local image cache and host scheduling can affect results.

The first mobile run scored 68 with LCP 2.958s, CLS 0 and TBT 1,781ms. After image priority and mobile-motion changes it scored 95 with LCP 2.828s, CLS 0 and TBT 68ms. The initial long task was unattributed in the report; its exact cause was not established. The application interaction bundle did not exceed the audit's 50ms bootup reporting threshold. A final run after deferring the unused service image is recorded below.

| Latest production lab result         | Mobile | Desktop |
| ------------------------------------ | -----: | ------: |
| Performance score                    |     96 |     100 |
| Accessibility score                  |    100 |     100 |
| Best practices score                 |    100 |     100 |
| SEO score (preview indexing blocked) |     69 |      69 |
| LCP                                  | 2.706s |  0.607s |
| CLS                                  |      0 |       0 |
| TBT                                  |   56ms |     0ms |
| FCP                                  | 0.796s |  0.214s |
| Speed Index                          | 0.796s |  0.278s |

The final mobile initial load makes no inactive shingle-image request, saving another 58.4KB compared with the preceding pass (328,450 versus 386,859 bytes; 18 versus 20 requests). Neither final audit recorded a raw main-thread task over 50ms. Mobile simulated LCP remains **206ms above the 2.5-second target**; this is an outstanding performance margin to verify under real hosting conditions, not a passing claim. CLS meets the stated target. No further low-risk image improvement was indicated for LCP; the remaining audit opportunity concerns framework JavaScript.

Full local reports and traces were retained outside the repository as `/tmp/storm-research/lighthouse-mobile-final.json` and `/tmp/storm-research/lighthouse-desktop-final.json` (plus the baseline/refined runs). Raw generated audit bundles are not committed. The final snapshots below are the documentation artifacts.

Real-user INP has not been measured. TBT is a lab responsiveness indicator and must not be reported as INP. Field Core Web Vitals require the production site and representative traffic. Preview SEO is deliberately reduced by `noindex` and robots disallow; enable indexing only for an authorized production build.

## Screenshots

Captured from the actual production render, then stored as compact WebP documentation images:

- [Desktop opening](screenshots/home-desktop.webp)
- [Mobile opening](screenshots/home-mobile.webp)
- [Photographic service index](screenshots/service-explorer.webp)
- [Mobile roof assembly, opened](screenshots/roof-system-mobile.webp)
- [Desktop contact page](screenshots/contact-desktop.webp)

## Outstanding launch dependencies

Production delivery credentials, a durable business inbox/notification receiver, a shared perimeter limiter where multiple instances are used, final business branding approval, actual service-area confirmation and operational privacy details are still required. See [launch and migration](launch.md) and [lead delivery](lead-delivery.md). Authentic company project imagery needs documented permission before it can replace the clearly labelled editorial studies.

The existing live site and DNS remain unchanged. Search indexing is off by default. The code never claims an appointment is booked or an inquiry delivered when the integration is unavailable.
