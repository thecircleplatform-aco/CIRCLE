/**
 * App mark: source file `../logos and default stickers/logo.svg` (duplicated here for bundling).
 * The ring color in the source is #229ed9; use {@link appLogoXml} to substitute.
 */
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="2000" zoomAndPan="magnify" viewBox="0 0 1500 1499.999933" height="2000" preserveAspectRatio="xMidYMid meet" version="1.0"><defs><clipPath id="9e1f75a688"><path d="M 102.546875 102.546875 L 1397.445312 102.546875 L 1397.445312 1397.445312 L 102.546875 1397.445312 Z M 102.546875 102.546875 " clip-rule="nonzero"/></clipPath><clipPath id="df75992974"><path d="M 749.996094 102.546875 C 392.421875 102.546875 102.546875 392.421875 102.546875 749.996094 C 102.546875 1107.574219 392.421875 1397.445312 749.996094 1397.445312 C 1107.574219 1397.445312 1397.445312 1107.574219 1397.445312 749.996094 C 1397.445312 392.421875 1107.574219 102.546875 749.996094 102.546875 Z M 749.996094 102.546875 " clip-rule="nonzero"/></clipPath></defs><g clip-path="url(#9e1f75a688)"><g clip-path="url(#df75992974)"><path stroke-linecap="butt" transform="matrix(0.75, 0, 0, 0.75, 102.5483, 102.548246)" fill="none" stroke-linejoin="miter" d="M 863.263744 -0.00182849 C 386.498109 -0.00182849 -0.00189962 386.49818 -0.00189962 863.263816 C -0.00189962 1340.03466 386.498109 1726.52946 863.263744 1726.52946 C 1340.034588 1726.52946 1726.529389 1340.03466 1726.529389 863.263816 C 1726.529389 386.49818 1340.034588 -0.00182849 863.263744 -0.00182849 Z M 863.263744 -0.00182849 " stroke="#229ed9" stroke-width="200" stroke-opacity="1" stroke-miterlimit="4"/></g></g></svg>`;

const BRAND_RING = /#229ed9/gi;
const CLIP_SQUARE = '9e1f75a688';
const CLIP_CIRCLE = 'df75992974';

/**
 * @param idPrefix - Unique per mount so `clipPath` ids are valid when multiple marks appear on a page.
 */
export function appLogoXml(stroke: string, idPrefix: string): string {
  const c = (stroke && stroke.trim()) || '#229ed9';
  const safe = idPrefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'logo';
  return LOGO_SVG.replace(BRAND_RING, c)
    .replace(new RegExp(CLIP_SQUARE, 'g'), `${safe}-sq`)
    .replace(new RegExp(CLIP_CIRCLE, 'g'), `${safe}-c`);
}
