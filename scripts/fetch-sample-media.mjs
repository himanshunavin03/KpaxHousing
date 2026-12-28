/**
 * Downloads free sample photos + 360° panoramas, resizes them, stamps a "SAMPLE" watermark
 * and links them to the sample listings.
 *
 *   npm install          (once, installs "sharp")
 *   npm run sample-media
 *
 * Photos: Unsplash (https://unsplash.com/license) — free to use and modify.
 * 360° panoramas: Poly Haven (https://polyhaven.com/license) — CC0, free for any use.
 * Replace them with each home's real photos before going live.
 */
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT = 'public/images/sample';
const U = id => `https://images.unsplash.com/photo-${id}?fm=jpg&q=82&w=1600&h=1067&fit=crop`;
const P = slug => `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${slug}.jpg`;

// photos: [front, living room, kitchen, primary bedroom, second exterior]
const PLAN = {
  'kp-1001': { photos: ['1787094497609-5efe6029b950', '1583847268964-b28dc8f51f92', '1600489000022-c2086d79f9d4', '1616594039964-ae9021a400a0', '1583608205776-bfd35f0d9f83'],
               panos: [['Living room', 'lythwood_lounge'], ['Primary bedroom', 'lythwood_room'], ['Den', 'fireplace']] },
  'kp-1002': { photos: ['1588835743485-5845e40364fe', '1616047006789-b7af5afb8c20', '1617228069096-4638a7ffc906', '1774578342100-f779e988c83d', '1784853879843-f3c5aacf2569'],
               panos: [['Living room', 'relax_inn_seaview_suite'], ['Bedroom', 'hotel_room']] },
  'kp-1003': { photos: ['1600596542815-ffad4c1539a9', '1774199679021-db3b421867c3', '1786053538161-501fbdd89629', '1768487422639-7ba3900d0f02', '1512917774080-9991f1c4c750'],
               panos: [['Great room', 'kiara_interior'], ['Office', 'reading_room'], ['Bathroom', 'modern_bathroom']] },
  'kp-1004': { photos: ['1782061817947-f1bf3c0a7e0e', '1763827513396-5917fc6c84f3', '1622372738946-62e02505feb3', '1560185893-a55cbc8c57e8', '1782116987589-046f4908e130'], panos: [] },
  'kp-1005': { photos: ['1781797221329-c3d083ab6d99', '1772797583328-f83bc3f94f80', '1785535573585-8f962fa3cda5', '1778731525620-ae459167c176', '1580587771525-78b9dba3b914'],
               panos: [['Living room', 'combination_room'], ['Bonus loft', 'pine_attic']] },
  'kp-1006': { photos: ['1758158452965-ef267a639880', '1631679706909-1844bbd07221', '1484154218962-a197022b5858', '1758060215425-303300b1c7e2', '1568605114967-8130f3a36994'], panos: [] },
  'kp-1007': { photos: ['1786550860372-116b871a1697', '1605774337664-7a846e9cdf17', '1588854337221-4cf9fa96059c', '1615874959474-d609969a20ed', '1523217582562-09d0def993a6'], panos: [] },
  'kp-1008': { photos: ['1777428762767-e3a797da389a', '1784790601988-7915393bc5a1', '1778731660397-6a66493be391', '1770941633927-b7a15557e0e1', '1628624747186-a941c476b7ef'],
               panos: [['Living room', 'cayley_interior'], ['Family room', 'anniversary_lounge']] },
  'kp-1009': { photos: ['1570129477492-45c003edd2be', '1564078516393-cf04bd966897', '1769326541248-5e09a8ace25b', '1566665797739-1674de7a421a', '1598228723793-52759bba239c'], panos: [] },
  'kp-1010': { photos: ['1605297507265-a46432d9c44d', '1598928506311-c55ded91a20c', '1632583824020-937ae9564495', '1616486029423-aaa4789e8c9a', '1576375801517-45814f908aa4'], panos: [] },
  'kp-1011': { photos: ['1775733924031-521cd86c69cc', '1773578978637-c9771e7a9913', '1771372125074-5c7c4332095f', '1616594039964-ae9021a400a0', '1762172453959-38ab954a7aa4'],
               panos: [['Living room', 'lebombo'], ['Bedroom', 'hotel_room']] },
  'kp-1012': { photos: ['1781264896316-f47aef24272d', '1618221195710-dd6b41faaea6', '1556911220-bff31c812dba', '1778731525620-ae459167c176', '1625283518755-6047df2fb180'], panos: [] },
};

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const photoMark = (w, h) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <text x="${w / 2}" y="${h / 2}" font-family="Arial, Helvetica, sans-serif" font-size="${Math.round(w / 7)}" font-weight="800"
    fill="#ffffff" fill-opacity="0.16" text-anchor="middle" dominant-baseline="middle" transform="rotate(-24 ${w / 2} ${h / 2})">SAMPLE</text>
  <rect x="${w - 330}" y="${h - 58}" width="310" height="40" rx="8" fill="#000" fill-opacity="0.45"/>
  <text x="${w - 175}" y="${h - 31}" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" fill="#fff" text-anchor="middle">${esc('SAMPLE PHOTO · Kpax demo')}</text>
</svg>`);
const panoMark = (w, h) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  ${[0.125, 0.375, 0.625, 0.875].map(f => `<text x="${w * f}" y="${h * 0.9}" font-family="Arial, Helvetica, sans-serif" font-size="${Math.round(h / 22)}" font-weight="800"
    fill="#ffffff" fill-opacity="0.55" stroke="#000" stroke-opacity="0.35" stroke-width="2" text-anchor="middle">SAMPLE · Kpax demo</text>`).join('')}
</svg>`);

async function get(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'kpax-template-setup' } });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      console.warn(`  HTTP ${r.status} for ${url}`);
    } catch (e) { console.warn(`  try ${i} failed: ${e.message}`); }
  }
  return null;
}
const exists = f => fs.access(f).then(() => true, () => false);

await fs.mkdir(OUT, { recursive: true });
const media = {};
const panoCache = new Map();
let ok = 0, fail = 0;

for (const [id, plan] of Object.entries(PLAN)) {
  console.log(`\n${id}`);
  const photos = [], panoramas = [];
  for (let i = 0; i < plan.photos.length; i++) {
    const file = path.join(OUT, `${id}-${i + 1}.jpg`);
    if (!(await exists(file))) {
      const buf = await get(U(plan.photos[i]));
      if (!buf) { fail++; continue; }
      await sharp(buf).resize(1600, 1067, { fit: 'cover' }).composite([{ input: photoMark(1600, 1067) }]).jpeg({ quality: 80, mozjpeg: true }).toFile(file);
      console.log(`  photo ${i + 1} ✓`);
    }
    photos.push(`images/sample/${id}-${i + 1}.jpg`); ok++;
  }
  for (const [room, slug] of plan.panos) {
    const file = path.join(OUT, `pano-${slug}.jpg`);
    if (!panoCache.has(slug)) {
      if (!(await exists(file))) {
        console.log(`  downloading 360° ${slug} (large file)…`);
        const buf = await get(P(slug));
        if (!buf) { fail++; panoCache.set(slug, false); continue; }
        await sharp(buf, { limitInputPixels: false }).resize(4096, 2048, { fit: 'fill' }).composite([{ input: panoMark(4096, 2048) }]).jpeg({ quality: 78, mozjpeg: true }).toFile(file);
        console.log(`  360° ${slug} ✓`);
      }
      panoCache.set(slug, true);
    }
    if (panoCache.get(slug)) { panoramas.push({ room, url: `images/sample/pano-${slug}.jpg` }); ok++; }
  }
  media[id] = { photos, panoramas };
}

const ts = `// Generated by scripts/fetch-sample-media.mjs — sample media with a SAMPLE watermark.
// Photos: Unsplash License. 360° panoramas: Poly Haven (CC0). Replace with real listing media before launch.
export interface ListingMedia { photos: string[]; panoramas: { room: string; url: string }[]; }
export const MEDIA: Record<string, ListingMedia> = ${JSON.stringify(media, null, 2)};
`;
await fs.writeFile('src/app/data/media.ts', ts);
await fs.writeFile(path.join(OUT, 'CREDITS.txt'),
  'Sample photos from Unsplash (https://unsplash.com/license).\n360° panoramas from Poly Haven (https://polyhaven.com), CC0.\nAll images carry a SAMPLE watermark and are placeholders for the Kpax template.\n');
console.log(`\nDone: ${ok} files ready, ${fail} failed. Restart "npm start" if it is running.`);
