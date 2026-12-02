# Asset provenance

All production photography is generated editorial imagery, created with the built-in imagegen tool. None is represented as a completed Storm Solutions project. No photos from the company website are republished because ownership and usage permissions could not be established. The editorial gallery and image captions disclose this distinction.

The generated originals remain outside the repository. Only optimized, locally served WebP production assets are tracked. Image conversion uses Sharp; responsive delivery uses Next Image. The social JPEG is a browser capture of the website's own hero.

| Production asset                  | Purpose                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| `public/images/metal-roof.webp`   | Cinematic architectural opening, roofing study and service imagery |
| `public/images/shingle-roof.webp` | Asphalt-shingle study and service imagery                          |
| `public/images/metal-detail.webp` | Macro material view in the interactive service index               |
| `public/images/social.jpg`        | 1200 × 630 social sharing composition                              |

## Generation prompts

Built-in imagegen was used, with opaque backgrounds, no reference inputs and no third-party project branding.

### Metal roof

Use case: photorealistic-natural. Asset type: full-bleed architectural website hero, landscape 3:2. Create a photographic editorial view of a real-looking single-story rural American house with a precisely installed dark graphite standing-seam metal roof, seen from a slightly elevated close three-quarter angle. The roof's clean parallel seams dominate the lower two thirds, rising diagonally toward the upper right. A small white limestone wall/eave is visible at bottom right and distant dark trees at far right. Moody grey atmospheric sky in the upper third, light breaking through after rain, silver highlights on the metal, subtle warm evening light. Confident cinematic architectural photography, tactile true-to-life materials, restrained desaturated charcoal palette, strong simple geometry. Composition must have clean dark roof/sky space on left for large white website typography. No text, logos, workers, watermarks, solar panels, fantastical construction, collage, multiple images, or dramatic lightning. Premium photographic realism, not a render.

### Shingle roof

Use case: photorealistic-natural. Asset type: architectural editorial photograph for a roofing company website, landscape 3:2. A close, elevated view of a beautifully installed graphite architectural asphalt shingle roof on an ordinary American home. Roof planes and intersecting hip and ridge lines create a strong diagonal architectural composition across the entire image, a small amount of white painted fascia and warm brick facade visible at the bottom right edge, dark leafy trees soft in the distant upper left. Tactile shingle granules, believable scale and precise straight courses, lead-free correctly detailed flashing. Soft directional late afternoon light, cool charcoal palette, warm natural highlights, realistic photo shot on medium format. No text, logos, watermarks, people, collages, solar panels, labels, fake project branding, luxury mansions, dramatic storm effects. Confident honest editorial photography of roofing craft, not a render.

### Metal detail

Use case: photorealistic-natural. Asset type: architectural material editorial photograph for a roofing website, portrait 4:5. Extremely close photographic study of a precisely installed charcoal graphite standing seam metal roof, only metal surface visible, no house, sky or landscape. One raised folded seam runs from lower left toward upper right, adjacent parallel seams visible at left and right with beautiful strong diagonal geometry. Slightly wet metal with fine irregular beads of rain, matte coated steel texture, subtle highlights along carefully folded raised seams, authentic technically believable standing seam profile. Shot with a professional macro lens under diffuse overcast light, neutral grey and warm pewter colors, rich tonal detail, understated editorial architecture magazine style. No dramatic effects, text, logos, watermarks, people, tools or other objects. Photoreal photograph, not CGI or a diagram.

## Fonts and brand

Barlow Condensed 700 and Manrope variable 400–700, Latin WOFF2, downloaded from Google Fonts. Both use SIL OFL 1.1; license text is included beside each font in `public/fonts`. Font loading is local through `next/font/local` with no Google runtime requests.

The geometric three-bar digital mark is original SVG/CSS, echoing roof seams. The violet accent preserves a connection to the original purple brand. The business should approve the typographic presentation and provide a master logo before migration if it requires its original SSR mark.
