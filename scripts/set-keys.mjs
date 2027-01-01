// Runs before `npm run build`. Copies settings from environment variables (e.g. on Render) into the app:
//   GOOGLE_MAPS_KEY → src/environments/keys.ts
//   API_URL         → src/environments/api.ts
// A variable that isn't set leaves its file as it is.
import { readFileSync, writeFileSync } from 'node:fs';

function set(path, name, value) {
  if (!value) return;
  const file = new URL(path, import.meta.url);
  const source = readFileSync(file, 'utf8');
  const line = new RegExp(`^export const ${name}\\b.*$`, 'm');
  writeFileSync(file, source.replace(line, () => `export const ${name}: string = ${JSON.stringify(value)};`));
  console.log(`${name} set from the environment.`);
}

set('../src/environments/keys.ts', 'GOOGLE_MAPS_KEY', process.env.GOOGLE_MAPS_KEY?.trim());
set('../src/environments/api.ts', 'API_URL', process.env.API_URL?.trim().replace(/\/+$/, ''));
