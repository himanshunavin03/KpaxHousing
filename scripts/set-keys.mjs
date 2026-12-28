// Runs before `npm run build`. If GOOGLE_MAPS_KEY is set (e.g. on Render), writes it into keys.ts.
// Without it, keys.ts is left as it is.
import { readFileSync, writeFileSync } from 'node:fs';

const key = process.env.GOOGLE_MAPS_KEY?.trim();
if (key) {
  const file = new URL('../src/environments/keys.ts', import.meta.url);
  const source = readFileSync(file, 'utf8');
  writeFileSync(
    file,
    source.replace(/^export const GOOGLE_MAPS_KEY = .*$/m, () => `export const GOOGLE_MAPS_KEY = ${JSON.stringify(key)};`),
  );
  console.log('Google Maps key added from GOOGLE_MAPS_KEY.');
}
