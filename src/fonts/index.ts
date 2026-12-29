import '@fontsource/permanent-marker/latin-400.css';
import '@fontsource/righteous/latin-400.css';

export const LOGO_FONT = 'Righteous';
/** Browsers fall back per character, so missing umlauts come from the second font. */
export const HAND_FONT = 'TrashHand, "Permanent Marker"';

const files = import.meta.glob<string>('./[tT]rash*.{ttf,otf,woff2,TTF,OTF}', { query: '?url', import: 'default', eager: true });

/** Labels are painted onto textures, so every font must be ready before the first one is drawn. */
export async function loadFonts() {
  const trashHand = Object.values(files)[0];
  await Promise.all([
    document.fonts.load('40px "Permanent Marker"'),
    document.fonts.load(`40px ${LOGO_FONT}`),
    trashHand && new FontFace('TrashHand', `url(${trashHand})`).load()
      .then((f) => document.fonts.add(f))
      .catch(() => console.warn('TrashHand could not be loaded, using Permanent Marker')),
  ]);
}
