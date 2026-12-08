# Asset provenance

The isolated SSR hero preview uses the authentic Spring overhead project photo selected by the user, `public/images/projects/spring-overhead-roof.webp`. Its original Instagram source is recorded below. The earlier generated two-roofer concept is no longer displayed; its provenance and complete prompts remain in [demo-hero-asset.md](demo-hero-asset.md).

The site uses verified Storm Solutions project photography, user-supplied photography, generated editorial imagery and licensed stock photography, identified below. Only the verified Instagram photographs in `public/images/projects/` are presented as completed company work; the generated and stock images illustrate subjects and building types. No employee identity is claimed. At the user's request, the public photography disclaimer and provenance labels in image descriptions were removed. Image alt text describes its subject; this document retains the asset provenance.

The generated originals remain outside the repository. Optimized, locally served production assets are tracked. Image conversion uses Sharp; responsive delivery uses Next Image. The current 1200 × 630 social card places the SSR roof-and-lightning mark, Storm Solutions Roofing name and purple Houston, Texas label over the authentic finished Woodlands roof photograph. It is rendered as HTML/CSS with local fonts and the vector mark using `npm run social:render`, then compressed with Sharp. The previous cream card and hero JPEG remain available for older image links.

| Production asset                                   | Purpose                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `public/images/metal-roof.webp`                    | Original cinematic hero and standing seam service imagery                                                          |
| `public/images/shingle-roof.webp`                  | Detailed asphalt-shingle material and service imagery                                                              |
| `public/images/metal-detail.webp`                  | Macro material view in the interactive service index                                                               |
| `public/images/residential-aerial.webp`            | Residential material composition; 1536 × 1024, 332,064 bytes                                                       |
| `public/images/roofing-craft.webp`                 | Shingle installation detail; 1536 × 1024, 383,636 bytes                                                            |
| `public/images/storm-roof.webp`                    | Wet roof and clearing weather for inspection context; 1536 × 1024, 267,508 bytes                                   |
| `public/images/social.jpg`                         | 1200 × 630 social sharing composition                                                                              |
| `public/images/storm-solutions-card.png`           | Previous 1200 × 630 link preview, retained for previously shared image URLs                                        |
| `public/images/storm-solutions-woodlands-card.png` | 1200 × 630 link preview with the SSR mark, Storm Solutions Roofing and the authentic finished Woodlands roof photo |

## Generation prompts

Built-in imagegen was used, with opaque backgrounds, no reference inputs and no third-party project branding.

### Metal roof

Use case: photorealistic-natural. Asset type: full-bleed architectural website hero, landscape 3:2. Create a photographic editorial view of a real-looking single-story rural American house with a precisely installed dark graphite standing-seam metal roof, seen from a slightly elevated close three-quarter angle. The roof's clean parallel seams dominate the lower two thirds, rising diagonally toward the upper right. A small white limestone wall/eave is visible at bottom right and distant dark trees at far right. Moody grey atmospheric sky in the upper third, light breaking through after rain, silver highlights on the metal, subtle warm evening light. Confident cinematic architectural photography, tactile true-to-life materials, restrained desaturated charcoal palette, strong simple geometry. Composition must have clean dark roof/sky space on left for large white website typography. No text, logos, workers, watermarks, solar panels, fantastical construction, collage, multiple images, or dramatic lightning. Premium photographic realism, not a render.

### Shingle roof

Use case: photorealistic-natural. Asset type: architectural editorial photograph for a roofing company website, landscape 3:2. A close, elevated view of a beautifully installed graphite architectural asphalt shingle roof on an ordinary American home. Roof planes and intersecting hip and ridge lines create a strong diagonal architectural composition across the entire image, a small amount of white painted fascia and warm brick facade visible at the bottom right edge, dark leafy trees soft in the distant upper left. Tactile shingle granules, believable scale and precise straight courses, lead-free correctly detailed flashing. Soft directional late afternoon light, cool charcoal palette, warm natural highlights, realistic photo shot on medium format. No text, logos, watermarks, people, collages, solar panels, labels, fake project branding, luxury mansions, dramatic storm effects. Confident honest editorial photography of roofing craft, not a render.

### Metal detail

Use case: photorealistic-natural. Asset type: architectural material editorial photograph for a roofing website, portrait 4:5. Extremely close photographic study of a precisely installed charcoal graphite standing seam metal roof, only metal surface visible, no house, sky or landscape. One raised folded seam runs from lower left toward upper right, adjacent parallel seams visible at left and right with beautiful strong diagonal geometry. Slightly wet metal with fine irregular beads of rain, matte coated steel texture, subtle highlights along carefully folded raised seams, authentic technically believable standing seam profile. Shot with a professional macro lens under diffuse overcast light, neutral grey and warm pewter colors, rich tonal detail, understated editorial architecture magazine style. No dramatic effects, text, logos, watermarks, people, tools or other objects. Photoreal photograph, not CGI or a diagram.

## Second refinement photography — 4 December 2026

The original three images were visually audited. The standing-seam roof, shingle geometry and metal macro remain useful, but reuse of the standing-seam photograph across the opening, services, gallery and storm context made those compositions repetitive. Three additional photographs provide a suburban property scale, human craftsmanship and a separate weather scene. They were generated independently, visually inspected and converted with Sharp to opaque WebP at quality 82. Generated PNG originals remain outside the repository.

The aerial presents a modest brick home rather than an unverifiable company project. The craft image shows anatomically credible gloved hands and a close material view without a hazardous roof edge; it is illustrative, not installation guidance. The weather image uses a naturally clearing sky with no lightning or fabricated storm damage. These are supplementary editorial scenes; none establishes business credentials, service areas, completed work or employee identity.

### Residential aerial

Use case: photorealistic-natural.
Asset type: wide landscape editorial photograph for a premium residential roofing website, 3:2 aspect ratio.
Primary request: a realistic low aerial photograph of a well-kept ordinary suburban American single-story brick home with a substantial dark charcoal architectural asphalt shingle hip roof. The roof is the main subject, with crisp believable straight shingle courses, conventional hips and valleys, correct proportions, simple unbroken roof planes. Show a little warm brick facade and white fascia along the lower edge, restrained mature trees and green yard around the house, neighboring roofs subtly in the distance.
Composition: oblique drone view from just above roof height, roof occupies lower two thirds and stretches diagonally across the frame; keep the left and center dark roof planes relatively quiet to support white website typography. Wide usable composition with roof identity clear even when cropped on mobile.
Light and style: natural overcast late afternoon with a restrained warm break of sunlight on the right, realistic property photography, gentle atmospheric depth, nuanced charcoal and grey, muted greens and warm brick, tactile granules. Professional documentary quality, not glossy CGI.
Constraints: single finished editorial photograph, not a collage; no text, watermark, logo, workers, cars, solar panels, ornamental impossible roof shapes, mansion, extreme storm or lightning. This is illustrative editorial imagery and must not contain company branding.

### Roofing craftsmanship

Use case: photorealistic-natural.
Asset type: wide landscape documentary detail photograph for a residential roofing company's service and about pages, 3:2.
Primary request: a believable close view of professional roof repair craftsmanship: one pair of work-gloved hands carefully aligning a charcoal architectural asphalt shingle course along an ordinary shallow-pitched roof. A small natural portion of dark work trousers is visible at upper right; crop excludes the person's face and body, with no implied unsafe roof edge. A conventional roofing hammer and a few loose galvanized roofing nails rest off to one side on a finished shingle course, without clutter. Show a small exposed black underlayment strip in the upper frame, correct straight aligned staggered shingle courses and tactile granule texture.
Composition: camera near the roof plane, diagonal roofing geometry and hands in right half, material detail fills foreground; shallow but not excessive depth of field; no exposed roof edge in frame.
Light/style: soft overcast daylight, real documentary photograph with natural hands and true-to-life material sizes, charcoal shingles, slightly worn leather grey gloves, subtle warm skin at wrists.
Constraints: one real-looking editorial photograph, not instructional diagram, not a render. No text, logos, brand markings, watermarks, pneumatic nailgun, cords, falling person, bizarre anatomy, loose unsafe ladders or dramatic effects. Hands must look anatomically credible and all roofing materials technically plausible.

### Storm and inspection context

Use case: photorealistic-natural.
Asset type: wide landscape atmospheric editorial photograph for a roof inspections and storm assessment website section, 3:2.
Primary request: a quiet authentic American suburban scene just after heavy rain: the dark charcoal shingle roof of a modest brick home occupies the lower third, with mature trees beyond and a broad layered grey storm sky clearing gently toward the right. Fine wet highlights on believable shingle courses, white fascia visible at lower right. Ordinary lived-in home, no visible damage staged for drama.
Composition: roof seen from a modestly elevated angle, long simple ridge runs across lower frame, grey sky dominates top half, treetops soften right and far background. Subject clearly distinct from a close metal roofing photograph.
Light/style: moody but naturally exposed documentary weather photography, restrained blue grey and charcoal with muted green foliage, soft silver light after rain, tactile realistic material detail. Premium editorial realism, never cinematic fantasy.
Constraints: no lightning, funnel cloud, tornado, fake catastrophic damage, text, logos, watermarks, humans, dramatic beams, oversaturation, mountains, impossible roof geometries, or collage. This image illustrates weather conditions, not an actual company project.

## Fonts and brand

Manrope variable 400–800, Latin WOFF2, is served locally through `next/font/local`: primary headings use weight 800, supporting headings and navigation use 700, and body copy uses 400. The font file's available weight axis is 200–800. It uses SIL OFL 1.1, with the license beside the font in `public/fonts`. The previous Barlow Condensed asset remains for historical references and is no longer loaded by the site. There are no Google font runtime requests.

The SSR mark is a flat vector trace of the roof, window, lightning bolt and italic SSR lettering in the user's supplied business card (`36339.jpg`). The black roof and lettering with purple bolt are served as `public/images/ssr-logo.svg`; the reusable inline mark uses the same geometry and adapts to the dark footer. The business-card background, contact details and surrounding wordmark are excluded from the SVG. The company name is rendered separately beside the header and footer mark. The mark also appears in the favicon, branded share card and low-opacity decorative section backgrounds. The original card remains outside the repository.

## Services-section photography — 5 December 2026

The approved property-based services section is now part of the homepage. Its three photographs replace the images used in the initial test. The images illustrate building types; their locations and projects are not attributed to Storm Solutions.

| Asset                                         | Photographer and source                                                                                                                                               | Optimized dimensions      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `public/images/residential-roofing.webp`      | User-supplied Curtis Adams photograph, `pexels-curtis-adams-1694007-5502227.jpg`                                                                                      | 1200 × 900; 233,632 bytes |
| `public/images/townhome-roofing.webp`         | [Curtis Adams, Pexels photo 10486073](https://www.pexels.com/photo/houses-with-garages-10486073/)                                                                     | 1200 × 900; 157,846 bytes |
| `public/images/commercial-building-roof.webp` | User-supplied [Marcin Jozwiak, Unsplash photo oh0DITWoHi4](https://unsplash.com/photos/oh0DITWoHi4), used under the [Unsplash license](https://unsplash.com/license/) | 1200 × 900; 137,474 bytes |

The Pexels photographs use the [Pexels license](https://www.pexels.com/license/); the commercial image uses the linked Unsplash license. Both permit website use and modification without mandatory attribution. The photographs are not used to imply endorsement. JPEG source downloads remain outside the repository; Sharp converts the selected crops to quality-82 WebP without EXIF, IPTC or XMP metadata.

## Google review badge — 5 December 2026

The 5.0 rating was checked directly on the [Google Maps listing](https://www.google.com/maps?cid=13712813624426170649), matching the company name, phone number and website. The badge links to that listing and does not display a review count. The rating is a manually verified snapshot, not a live feed. Google’s multicolor G identifies the review destination and does not imply endorsement.

## Customer review excerpts — 7 December 2026

The user supplied the Google review text and reviewer names. Eight homepage excerpts come from Lloyd Everson, Chris Martin, Lynn Shuler, Tom Maxwell, AnthonyFrances Gaeta, Kyle, Steven Christian and Kevin Herrod. Names use the first name and last initial; Kyle's supplied display name has no surname, so none is invented. The [Lloyd profile](https://www.google.com/maps/contrib/105791496619639882996/reviews?hl=en), [Tom profile](https://www.google.com/maps/contrib/104112330279972281751/reviews?hl=en-US) and [AnthonyFrances profile](https://www.google.com/maps/contrib/104195017350456403067/reviews?hl=en) were supplied by the user; the others link to the business profile because their individual profile URLs were not provided. The ellipsis in Lloyd's excerpt marks an omission. Kyle, Steven and Kevin's supplied text did not include individual star values, so those entries do not display an invented rating. No reviewer photos, prices or insurance outcomes are added. These are manually maintained excerpts, not a live review feed.

On 7 December 2026, the public contributor pages' embedded Google review records confirmed publication dates for Lloyd (9 October 2026), Tom (8 November 2026) and AnthonyFrances (10 October 2026). Each record matched the author, excerpt and business CID `13712813624426170649`; created and modified timestamps agreed. The user chose these verified dates and supplied November 2026 for Chris, September 2026 for Lynn and Kevin, and periods relative to 7 December 2026 for Kyle (two months earlier, October 2026) and Steven (one month earlier, November 2026). Each byline displays month and year between the abbreviated name and Google profile link.

## Storm-damage section photograph — 5 December 2026

`public/images/storm-damage-roofing.webp` is the user's supplied `dji_fly_20240406_114426_378_1712339010156_photo.webp`, showing an aerial view of a shingle roof replacement in progress. It replaces only the homepage photograph beside “Storm damage?”. The image is not attributed to a named crew, company or location. Sharp preserves its 1714 × 1211 dimensions and converts it to quality-85 WebP (600,496 bytes), removing EXIF and XMP metadata. The source remains outside the repository.

## Homepage hero photograph — 5 December 2026

`public/images/residential-roofing-hero.webp` is the user's supplied Curtis Adams photograph, `pexels-curtis-adams-1694007-5178034.jpg` (Pexels photo 5178034), used under the [Pexels license](https://www.pexels.com/license/). It shows an aerial view of a shingle-roofed home with neighboring homes and a golf course behind it. No location or completed Storm Solutions project is claimed. Sharp preserves the source composition and aspect ratio, resizing the 4000 × 2998 original to 2400 × 1799 at WebP quality 82 (1,057,156 bytes), without EXIF, IPTC or XMP metadata. Responsive crops are handled by CSS and Next Image. The JPEG source remains outside the repository; `metal-roof.webp` remains available for its other service uses.

The hero preloads its full-resolution image and includes an unblurred 512-pixel WebP preview in the initial HTML so a recognizable photo is present while the larger image loads. `npm run hero:preview` regenerates `src/lib/hero-image.ts` from the same master (26,348 image bytes). Preview and full image share the responsive crop position. The image has no entrance animation; headline motion remains independent.

## Completed-roof project photographs — 5 December 2026

At the user’s request, six original photos from five public posts on the verified [Storm Solutions Instagram profile](https://www.instagram.com/stormsolutions_roofing/) are used for the project gallery, homepage previews and a three-photo mosaic on About. The profile identifies the company and links to its .net website. The selected post captions describe roof replacements completed by Storm Solutions; the images show finished roofs. The captions and location tags support the short project labels. No insurance outcome, warranty, completion time or customer identity from the posts is repeated on the website.

| Production asset                                       | Original source post                                                                  | Dimensions  | Bytes   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- | ----------- | ------- |
| `public/images/projects/cypress-roof-replacement.webp` | [Dfm5UFsG3fX-1.jpg](https://www.instagram.com/stormsolutions_roofing/p/Dfm5UFsG3fX/)  | 1600 × 900  | 477,672 |
| `public/images/projects/spring-shingle-roof.webp`      | [DfStZ6mGB5\_-1.jpg](https://www.instagram.com/stormsolutions_roofing/p/DfStZ6mGB5_/) | 1600 × 1200 | 715,880 |
| `public/images/projects/spring-brick-home.webp`        | [De_9TDDERiO-1.jpg](https://www.instagram.com/stormsolutions_roofing/p/De_9TDDERiO/)  | 1600 × 1200 | 561,988 |
| `public/images/projects/spring-front-roof.webp`        | [DerSm_6jsRM-1.jpg](https://www.instagram.com/stormsolutions_roofing/p/DerSm_6jsRM/)  | 1280 × 1600 | 483,046 |
| `public/images/projects/woodlands-roofs.webp`          | [DekCAkQGwQQ-1.jpg](https://www.instagram.com/stormsolutions_roofing/p/DekCAkQGwQQ/)  | 1200 × 1600 | 598,466 |
| `public/images/projects/spring-overhead-roof.webp`     | [De_9TDDERiO-2.jpg](https://www.instagram.com/stormsolutions_roofing/p/De_9TDDERiO/)  | 1600 × 1200 | 486,154 |

The source JPEGs and public post metadata remain in temporary files outside the repository. Sharp rotates according to orientation and resizes within 1600 × 1600, preserving each original aspect ratio, at WebP quality 82 without EXIF, IPTC or XMP metadata. No photo content or branding is retouched. CSS crops the homepage previews, which open the matching photo at `/gallery#project-id`. The gallery preserves the original aspect ratios and provides each Instagram source link. These photographs are served locally rather than hotlinking Instagram CDN URLs or embedding a live feed. “Our work” navigation opens `/gallery`. At the user's request, the expanding roof assembly is no longer rendered; its component remains in source for possible reuse.

## Homepage work video — 5 December 2026

The user supplied `SaveClip.App_AQNerxc05qcuslAE1g-ElhCUBUUuDods9E3Q8fli7CGbU-kF2Wl6PV9UcyZoZkyAsMC5IBIVbNHQRXQ_EXfcFEcODceoObdBBdVkCwk.mp4`. It shows a continuous drone pullback from finished shingle details to the completed house and neighboring homes. No exact Instagram post, address, customer or completion date is attributed to the clip.

`public/videos/roof-projects.mp4` retains the full eight-second sequence at 1276 × 720 and 30 fps: H.264 High level 3.1, yuv420p, no audio, faststart, 2,320,578 bytes. The original sequence is compressed without cropping, retouching or watermark changes. The source remains outside the repository. `public/images/projects/roof-projects-poster.webp` is the clear frame at 4.5 seconds, 1276 × 720 and 192,564 bytes, without EXIF, IPTC or XMP metadata.

The background video loads near the work section and pauses outside it or when the document is hidden. If the browser interrupts eligible playback, the player makes one recovery attempt; scrolling or returning to the page allows another attempt. It does not poll or repeatedly retry blocked autoplay. The visible motion control pauses both the video and automatic photo movement. Hovering or focusing the photo strip pauses only the photos; touch and arrow navigation switch the photos to manual scrolling while the backdrop keeps playing. Reduced-motion visitors see the still poster with manually scrollable photos. All photo previews remain ordinary links to the on-site gallery, including without JavaScript.

The homepage uses one faint, repeating SSR background field from the client-review section through “What to expect.” `public/images/ssr-background.svg` places the existing vector mark at half its former width, alternating left and right with generous vertical space. The standalone services and inspection pages use the same decorative pattern. Its layer stays behind the content and cannot intercept clicks. Homepage services use the three-card layout. The dark video showcase remains visually unchanged.

## Roofing service page photography — 6 December 2026

The roof replacement and process pages use verified Storm Solutions Instagram photos from the Cypress and Spring projects listed above. Built-in ImageGen supplied the three editorial illustrations below. Sharp converted them to 1536 × 1024 WebP at quality 82. The commercial and apartment roofs illustrate building types, and the hail photo illustrates weather on a shingle surface.

- `public/images/commercial-flat-roof.webp` (141,022 bytes). **Prompt.** Use case: photorealistic-natural. Wide landscape 3:2 documentary architectural roof photo for a Houston commercial roofing service page. Elevated diagonal view across the pale gray low-slope membrane roof of an ordinary single-story light-industrial building, realistic welded seams, low parapet and several simple rooftop HVAC curbs. Roof fills the frame, just a little parking and industrial greenery beyond. Bright soft overcast, natural colors, physically plausible roof geometry. No people, logos, lettering or watermark. One illustrative building, no connection to an actual contractor.
- `public/images/apartment-roofs.webp` (496,766 bytes). **Prompt.** Use case: photorealistic-natural. Wide landscape 3:2 editorial roof photo for multi-family roofing. Low oblique drone view of several distinct ordinary two-story garden apartment buildings around a landscaped courtyard in the Houston area. Show broad gray asphalt shingle roof planes, believable hips and ridges, warm brick and muted siding at a distance, mature oaks, simple sidewalks. The roofs are clearly the focus and show building-to-building layout. Natural afternoon light, straightforward architectural documentary photo. No people, logos, lettering, watermarks or luxury stylization.
- `public/images/hail-on-shingles.webp` (425,436 bytes). **Prompt.** Use case: photorealistic-natural. Wide 3:2 roofing editorial close-up photo. Show small melting hailstones scattered on rain-darkened gray architectural asphalt shingles shortly after a storm, in realistic varied sizes, with water droplets and natural overlapping shingle courses. Eye-level with the roof plane, diffuse gray daylight, charcoal tones. Picture the hail and the roof surface, with no diagnosis or exaggerated holes, no people, text, logos, watermark or graphics.

## ArcGIS map adapter — 7 December 2026

The official `@esri/maplibre-arcgis` adapter is pinned to version 1.3.3. Its unmodified Apache 2.0 license is distributed at `public/licenses/esri-maplibre-arcgis.txt`. ArcGIS imagery remains hosted by the authenticated service; no imagery is copied into site assets. The live map retains the official plugin’s Esri and source-provider attribution. Imagery licensing and public NAIP provenance are documented in [arcgis-imagery.md](arcgis-imagery.md) and [imagery-quality.md](imagery-quality.md).

## SSR truck animation — 7 December 2026

The truck is currently removed from the homepage. Its component and [truck depth refinement](truck-artwork.md), a shallow front three-quarter body and textured tires with recessed rims, are retained for possible future use. The following records the original side-profile version retained as a source reference.

`public/images/ssr-truck-body.webp` is a decorative three-dimensional-style truck render generated with the built-in image tool using the user's supplied SSR truck photograph as its reference. It is separate from the authentic company project gallery and makes no additional certification claims. The original transparent PNG remains outside the repository; Sharp resizes it to 1600 × 533 and converts it to WebP at quality 90 with full alpha quality. The local `public/images/ssr-truck-wheel.svg` is original vector artwork with separate rotating wheels. No Swell Roofing image, truck artwork or source code is copied.

The body and wheels are layered in `TruckJourney`; scrolling determines their translation and wheel rotation. Reduced-motion preferences retain a stationary centred truck. The asset is decorative and hidden from assistive technology.

**Final generation prompt:** Use case: product-mockup. Asset type: transparent truck body for a premium roofing website's scroll animation. Reference image: the attached black and purple SSR Storm Solutions wrapped crew-cab work pickup. Create ONE clean high-quality 3D product render of this same heavy-duty four-door pickup in a strict perfectly side-on right-facing profile (nose RIGHT, bed LEFT), with flat side visible, chrome bumpers, dark windows, subtle studio highlights, black body and sharp violet-purple wrap ribbons like reference, ladder in bed. Crucial animation requirement: render the TRUCK BODY ONLY WITH NO WHEELS OR TIRES. Leave both circular wheel arches EMPTY AND TRANSPARENT down to the bottom; separate rotating wheels will be inserted by code. The side of the truck is mostly black with purple wrap streaks, exact large white 'SSR' house-and-lightning emblem on the two doors, and small white 'STORM SOLUTIONS' with 'ROOFING & CONSTRUCTION' underneath. Keep lettering crisp readable rather than mirrored. No phone number, no website, no third-party certification emblems. Full body centered, entirely visible and uncropped with transparent background, no floor, no cast shadow, no scene, no text outside the truck. Long wide profile with wheels absent, approximate vehicle aspect 3.0:1. This is a small elegant realistic 3D brand vehicle asset, not a cartoon, no scenic background. Preserve the black/purple identity and recognizable work truck silhouette from the supplied photo.

## Services background pattern — 7 December 2026

`public/images/ssr-pattern.svg` repeats the existing SSR vector mark in grey on a diagonal grid. It is decorative brand artwork spread across the upper-left of the homepage’s uniform charcoal services section. Its extended canvas adds more marks while CSS preserves their original displayed size. The standalone services page retains its light background. The original logo geometry is unchanged.
