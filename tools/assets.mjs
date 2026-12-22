// Every font, image, video and audio file in docs/ must be listed in
// assets-license-manifest.json with commercial web use confirmed.
//   null  = waiting for the owner to confirm: a warning (an error with --strict)
//   false = not cleared: always an error
import { readFileSync } from 'node:fs';
import { files } from './site.mjs';

const MEDIA = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|mov|mp3|m4a|wav|ogg)$/i;
const FIELDS = [
  'path', 'type', 'source_url', 'creator_or_foundry', 'license_type', 'commercial_web_use_confirmed',
  'attribution_required', 'invoice_or_license_ref', 'expiration_date', 'ai_generated',
];
const strict = process.argv.includes('--strict');
const { assets } = JSON.parse(readFileSync(new URL('../assets-license-manifest.json', import.meta.url), 'utf8'));
const media = files().filter((name) => MEDIA.test(name)).map((name) => `docs/${name}`);
const listed = assets.map((asset) => asset.path);
const today = new Date().toISOString().slice(0, 10);

const errors = [
  ...media.filter((path) => !listed.includes(path)).map((path) => `${path}: not in the manifest`),
  ...listed.filter((path) => !media.includes(path)).map((path) => `${path}: in the manifest but not in docs/`),
  ...listed.filter((path, index) => listed.indexOf(path) !== index).map((path) => `${path}: listed twice`),
];
const pending = [];
for (const asset of assets) {
  const missing = FIELDS.filter((field) => !(field in asset));
  if (missing.length) errors.push(`${asset.path}: missing ${missing.join(', ')}`);
  if (asset.commercial_web_use_confirmed === null) pending.push(asset.path);
  else if (asset.commercial_web_use_confirmed !== true) errors.push(`${asset.path}: commercial web use not confirmed`);
  if (asset.expiration_date && asset.expiration_date < today) errors.push(`${asset.path}: licence expired ${asset.expiration_date}`);
}
if (strict) errors.push(...pending.map((path) => `${path}: waiting for the owner to confirm`));

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`${assets.length} assets listed, ${pending.length} waiting for the owner to confirm`);
