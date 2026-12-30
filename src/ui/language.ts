/** German is the first language of the browser, or the clock is set to Germany. */
export const speaksGerman = (first = '', zone = '') => /^de\b/i.test(first) || /^Europe\/(?:Berlin|Busingen)$/.test(zone);
