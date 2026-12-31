import '@fontsource/permanent-marker/latin-400.css';
import '@fontsource/righteous/latin-400.css';
import './text.css';

import trashHand from './trashhand.ttf?url';

export const LOGO_FONT = 'Righteous';
/** The second font fills in whatever TrashHand cannot draw. */
export const HAND_FONT = 'TrashHand, "Permanent Marker"';

/**
 * TrashHand contains blank glyphs for ß, æ, ø, #, + and others. Browsers would
 * print those as gaps, so only the characters that are really drawn are listed.
 */
const TRASHHAND_CHARS =
  'U+21-22, U+26-29, U+2C-5A, U+5C, U+5F-7A, U+7C, U+A1, U+A8, U+AB, U+AD, U+B4, U+BB, U+BF-CF, ' +
  'U+D1-D6, U+D8-DD, U+E0-E5, U+E7-EF, U+F1-F6, U+F9-FD, U+FF, U+152-153, U+160-161, U+178, U+2C6-2C7, ' +
  'U+2010, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2044';

/** Labels are painted onto textures, so every font must be ready before the first one is drawn. */
export async function loadFonts() {
  const hand = new FontFace('TrashHand', `url(${trashHand})`, { unicodeRange: TRASHHAND_CHARS });
  await Promise.all([
    document.fonts.load('40px "Permanent Marker"'),
    document.fonts.load(`40px ${LOGO_FONT}`),
    hand.load().then((f) => document.fonts.add(f)),
  ]);
}

/** TrashHand is an all-capitals hand, so a written-out "ss" looks more natural than a borrowed ß. */
export const handwritten = (text: string) => text.replace(/ß/g, 'ss').replace(/æ/gi, 'ae').replace(/\s+/g, ' ').trim();
