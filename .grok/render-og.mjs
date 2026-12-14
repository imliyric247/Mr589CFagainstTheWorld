import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";
import { geoContains, geoGraticule10, geoNaturalEarth1, geoPath } from "d3-geo";

const W = 1200;
const H = 630;
const topo = JSON.parse(readFileSync("/workspace/.grok/countries-110m.json", "utf8"));
const all = feature(topo, topo.objects.countries);
const land = {
  type: "FeatureCollection",
  features: all.features.filter((f) => String(f.id) !== "010"),
};

const ramps = ["#14352c", "#1b4a3c", "#215847", "#2a6b56", "#2f7a64", "#3c8b72", "#184438"];

function shade(id) {
  let h = 2166136261;
  const s = String(id);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ramps[Math.abs(h) % ramps.length];
}

const projection = geoNaturalEarth1();
projection.fitExtent(
  [
    [-20, -10],
    [W + 20, H + 36],
  ],
  land,
);
const scale = projection.scale();
const [tx, ty] = projection.translate();
projection.scale(scale * 1.18).translate([tx, ty + 26]);

const path = geoPath(projection);
const graticule = path(geoGraticule10());

const countries = land.features
  .map((f) => {
    const d = path(f);
    if (!d) return "";
    return `<path d="${d}" fill="${shade(f.id)}" stroke="#0c1210" stroke-width="0.7" stroke-linejoin="round"/>`;
  })
  .join("");

const candidates = [
  ["Lisbon", -9.14, 38.72],
  ["Reykjavik", -21.9, 64.15],
  ["Tokyo", 139.69, 35.69],
  ["Seoul", 126.98, 37.57],
  ["Sydney", 151.21, -33.87],
  ["São Paulo", -46.63, -23.55],
  ["Lagos", 3.38, 6.52],
  ["Nairobi", 36.82, -1.29],
  ["Denver", -104.99, 39.74],
  ["Mexico City", -99.13, 19.43],
];

const placed = candidates.map(([name, lon, lat]) => {
  const [x, y] = projection([lon, lat]);
  const onLand = land.features.some((f) => geoContains(f, [lon, lat]));
  return { name, x, y, onLand };
});
console.log(placed.map((p) => `${p.name} ${p.x?.toFixed(1)},${p.y?.toFixed(1)} land=${p.onLand}`).join("\n"));

// Pin sits on land, clear of the centered lockup (roughly x 280–920, y 230–420).
const pin = placed.find((p) => p.name === "Seoul");
const pinSvg = `
  <g transform="translate(${pin.x.toFixed(2)} ${pin.y.toFixed(2)}) scale(1.7)">
    <ellipse cx="0" cy="4" rx="10" ry="3.2" fill="#000" opacity="0.45"/>
    <path d="M0 2 C-18-22 -20-40 0-52 C20-40 18-22 0 2 Z" fill="#e25d45"/>
    <circle cy="-34" r="7.2" fill="#0c1210"/>
  </g>`;

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#0c1210"/>
  <g fill="none" stroke="#1a3330" stroke-width="0.6" opacity="0.55">
    <path d="${graticule}"/>
  </g>
  ${countries}
  <defs>
    <radialGradient id="scrim" cx="50%" cy="50%" r="46%">
      <stop offset="0%" stop-color="#0c1210" stop-opacity="0.55"/>
      <stop offset="55%" stop-color="#0c1210" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#0c1210" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#scrim)"/>
  ${pinSvg}
  <text x="600" y="356" text-anchor="middle" font-family="Bitstream Charter, Liberation Serif, Times New Roman, serif" font-size="168" fill="#e7efe9" letter-spacing="-2.2">Standing</text>
  <text x="600" y="426" text-anchor="middle" font-family="Liberation Sans, sans-serif" font-size="20" fill="#b7cfc4" letter-spacing="3.6">WHERE YOU STAND AMONG DEVELOPERS</text>
</svg>`;

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  html, body { margin: 0; padding: 0; background: #0c1210; width: ${W}px; height: ${H}px; overflow: hidden; }
  svg { display: block; }
</style>
</head>
<body>
${svg}
</body>
</html>`;

writeFileSync("/workspace/.grok/og-card.svg", svg);
writeFileSync("/workspace/.grok/og-card.html", html);
console.log("wrote svg", pin.name);
