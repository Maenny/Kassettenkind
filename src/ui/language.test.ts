import { expect, it } from 'vitest';
import { speaksGerman } from './language';

it('starts in German for people who speak it or are in Germany', () => {
  for (const [first, zone] of [['de-DE', 'Europe/London'], ['de', ''], ['en-US', 'Europe/Berlin'], ['de-AT', 'Europe/Vienna']]) expect(speaksGerman(first, zone)).toBe(true);
  for (const [first, zone] of [['en-GB', 'Europe/London'], ['fr', 'Europe/Paris'], ['den', 'America/Yellowknife']]) expect(speaksGerman(first, zone)).toBe(false);
});
