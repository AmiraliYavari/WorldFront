// Turns Natural Earth data (world-atlas) into the compact map used by server and client.
import { readFileSync, writeFileSync } from 'node:fs';
import { geoArea, geoCentroid, geoEquirectangular, geoPath } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import countries from 'i18n-iso-countries';

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-110m.json', import.meta.url)));
const skip = new Set(['Antarctica', 'Fr. S. Antarctic Lands']);
const geoms = topo.objects.countries.geometries;
const features = feature(topo, topo.objects.countries).features;
const keep = features.map((_, i) => i).filter((i) => !skip.has(features[i].properties.name));
const newId = new Map(keep.map((old, i) => [old, i]));

const W = 2000, TOP = 84, BOTTOM = -58, rad = Math.PI / 180;
const scale = W / (2 * Math.PI);
const H = Math.round(scale * (TOP - BOTTOM) * rad);
const projection = geoEquirectangular().scale(scale).translate([W / 2, scale * TOP * rad]).precision(0);
const r1 = (n) => Math.round(n * 10) / 10;

function rings(geometry) {
  const out = []; let ring = [];
  const ctx = {
    moveTo: (x, y) => { ring = [r1(x), r1(y)]; },
    lineTo: (x, y) => ring.push(r1(x), r1(y)),
    closePath: () => { if (ring.length >= 6) out.push(ring); ring = []; },
    arc() {},
  };
  geoPath(projection, ctx)(geometry);
  return out;
}

const mountains = new Set(['Afghanistan','Nepal','Bhutan','Switzerland','Austria','Peru','Bolivia','Chile','Tajikistan','Kyrgyzstan','Georgia','Armenia','Ethiopia','Iran','Norway','Lesotho']);
const desert = new Set(['Algeria','Libya','Egypt','Saudi Arabia','Oman','Yemen','Chad','Niger','Mali','Mauritania','Sudan','Namibia','Mongolia','Turkmenistan','W. Sahara','Australia']);
const forest = new Set(['Brazil','Dem. Rep. Congo','Congo','Gabon','Indonesia','Malaysia','Papua New Guinea','Suriname','Guyana','Finland','Sweden','Myanmar','Cameroon','Canada','Russia']);

const territories = keep.map((old, id) => {
  const f = features[old];
  const name = f.properties.name;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const largest = polys.map((c) => ({ type: 'Polygon', coordinates: c })).sort((a, b) => geoArea(b) - geoArea(a))[0];
  const [cx, cy] = projection(geoCentroid(largest));
  return {
    id, name,
    code: countries.numericToAlpha2(features[old].id ?? '') ?? (name === 'Kosovo' ? 'XK' : null),
    terrain: mountains.has(name) ? 'mountain' : desert.has(name) ? 'desert' : forest.has(name) ? 'forest' : 'plains',
    area: Math.round(geoArea(f) * 6371 ** 2 / 1000), // thousands of km²
    center: [r1(cx), r1(cy)],
    rings: rings(f.geometry),
    land: [], sea: [],
  };
});

neighbors(geoms).forEach((list, old) => {
  if (!newId.has(old)) return;
  territories[newId.get(old)].land = list.filter((n) => newId.has(n)).map((n) => newId.get(n));
});

// Sea lanes: short crossings, then whatever is needed to make the whole world reachable.
// Which territories use each topology arc: two users = a land border, one = coastline.
const users = new Map();
const walk = (arcs, id) => Array.isArray(arcs) ? arcs.forEach((a) => walk(a, id)) : (() => {
  const k = arcs < 0 ? ~arcs : arcs;
  if (!users.has(k)) users.set(k, new Set());
  users.get(k).add(id);
})();
geoms.forEach((g, old) => newId.has(old) && walk(g.arcs, newId.get(old)));
// Sea lanes may only start on a coast, so landlocked countries get none.
const coast = territories.map(() => []);
for (const [arc, set] of users) if (set.size === 1) coast[[...set][0]].push(...feature(topo, { type: 'LineString', arcs: [arc] }).geometry.coordinates);
// Gap between coastlines in km, using precomputed unit vectors (chord length is enough here).
const KM = 6371;
const vecs = coast.map((list) => list.map(([lon, lat]) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)]));
const gap = territories.map(() => []);
for (let a = 0; a < territories.length; a++) for (let b = a + 1; b < territories.length; b++) {
  let best = Infinity;
  for (const [x, y, z] of vecs[a]) for (const q of vecs[b]) {
    const d = (x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2; if (d < best) best = d;
  }
  gap[a][b] = gap[b][a] = 2 * Math.asin(Math.sqrt(best) / 2) * KM;
}
const link = (a, b) => {
  if (territories[a].land.includes(b) || territories[a].sea.includes(b)) return;
  territories[a].sea.push(b); territories[b].sea.push(a);
};
for (let a = 0; a < territories.length; a++) for (let b = a + 1; b < territories.length; b++) if (gap[a][b] < 450) link(a, b);
for (;;) {
  const seen = new Set([0]), queue = [0];
  while (queue.length) { const t = territories[queue.pop()]; for (const n of [...t.land, ...t.sea]) if (!seen.has(n)) { seen.add(n); queue.push(n); } }
  if (seen.size === territories.length) break;
  let best = null;
  for (const a of seen) for (let b = 0; b < territories.length; b++) if (!seen.has(b) && (!best || gap[a][b] < gap[best[0]][best[1]])) best = [a, b];
  link(...best);
}

const borders = [];
for (const [arc, set] of users) {
  if (set.size !== 2) continue;
  const line = feature(topo, { type: 'LineString', arcs: [arc] }).geometry.coordinates.map((c) => projection(c).map(r1)).flat();
  borders.push({ between: [...set], line });
}

writeFileSync(new URL('../shared/map.json', import.meta.url), JSON.stringify({ width: W, height: H, territories, borders }));
console.log(territories.length, 'territories,', borders.length, 'borders,', territories.reduce((s, t) => s + t.sea.length, 0) / 2, 'sea lanes');
