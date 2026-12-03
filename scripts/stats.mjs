// Generates assets/stats.svg from the GitHub contribution calendar of the profile owner.
// Runs daily in .github/workflows/profile.yml. Locally: node scripts/stats.mjs snapshot.json
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const LOGIN = process.env.GH_LOGIN || "russelfotie777-source";
const OUT = join(here, "..", "assets", "stats.svg");

async function fetchDays() {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data.user.contributionsCollection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .map((d) => [d.date, d.contributionCount]);
}

function compute(days) {
  days.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  let total = 0, active = 0, longest = 0, run = 0, best = days[0];
  for (const d of days) {
    total += d[1];
    if (d[1] > 0) { active++; run++; longest = Math.max(longest, run); } else run = 0;
    if (d[1] > best[1]) best = d;
  }
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return { total, active, longest, best, weeks: weeks.map((w) => [w[0][0], w.reduce((s, d) => s + d[1], 0)]) };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (n) => n.toLocaleString("en-US");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nice = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

function render(s, today) {
  const fonts = JSON.parse(readFileSync(join(here, "fonts.json"), "utf8"));
  const face = Object.entries(fonts)
    .map(([k, v]) => `@font-face{font-family:'P ${k}';src:url(data:font/woff2;base64,${v.b64}) format('woff2');font-weight:${v.weight};}`)
    .join("\n");
  const F = (k) => `font-family:'P ${k}','Segoe UI',Ubuntu,'Helvetica Neue',Arial,sans-serif;font-weight:${fonts[k].weight}`;
  const W = 1200, H = 330;
  const C = { bg0: "#070B14", bg1: "#0E1628", line: "#22304D", surf: "#0F1829", txt: "#EAF0FB", muted: "#93A1BC", dim: "#5D6B87", g: "#2EE59D", a: "#FFC857", c: "#FF6B6B", b: "#5AA9FF" };
  const kpis = [
    [fmt(s.total), "contributions", "last 12 months", C.g],
    [fmt(s.active), "active days", "days with contributions", C.a],
    [`${s.longest}`, "day streak", "longest in a row", C.c],
    [fmt(s.best[1]), "in one day", `best day · ${nice(s.best[0])}`, C.b],
  ];
  let out = "";
  const kw = (W - 48 - 3 * 16) / 4;
  kpis.forEach(([v, l, sub, col], i) => {
    const x = 24 + i * (kw + 16);
    out += `<g><animate attributeName="opacity" values="0;0;1" keyTimes="0;${(0.1 + i * 0.12) / (0.6 + i * 0.12)};1" dur="${0.6 + i * 0.12}s" fill="freeze"/>`;
    out += `<rect x="${x}" y="24" width="${kw}" height="132" rx="18" fill="${C.surf}" fill-opacity="0.75" stroke="${C.line}"/>`;
    out += `<rect x="${x + 22}" y="46" width="28" height="4" rx="2" fill="${col}"/>`;
    out += `<text x="${x + 22}" y="104" style="${F("SG7")};font-size:46px;letter-spacing:-1px" fill="${C.txt}">${esc(v)}<tspan dx="8" style="${F("IN6")};font-size:17px;letter-spacing:0" fill="${col}">${esc(l)}</tspan></text>`;
    out += `<text x="${x + 22}" y="134" style="${F("IN5")};font-size:14px" fill="${C.muted}">${esc(sub)}</text></g>`;
  });
  // weekly bars
  const cx = 24, cy = 176, cw = W - 48, ch = 130;
  out += `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="18" fill="${C.surf}" fill-opacity="0.75" stroke="${C.line}"/>`;
  out += `<text x="${cx + 22}" y="${cy + 30}" style="${F("IN6")};font-size:14px;letter-spacing:1.4px" fill="${C.muted}">WEEKLY ACTIVITY</text>`;
  out += `<text x="${cx + cw - 22}" y="${cy + 30}" text-anchor="end" style="${F("IN5")};font-size:13px" fill="${C.dim}">updated ${esc(nice(today))}</text>`;
  const n = s.weeks.length, max = Math.max(1, ...s.weeks.map((w) => w[1]));
  const bx0 = cx + 22, bw = (cw - 44) / n, base = cy + ch - 34, bh = 60;
  s.weeks.forEach(([d, v], i) => {
    const h = v === 0 ? 3 : Math.max(5, (v / max) * bh);
    const x = bx0 + i * bw + 2;
    out += `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${v === 0 ? C.line : "url(#bar)"}"><animate attributeName="height" values="0;0;${h.toFixed(1)}" keyTimes="0;${((i * 0.015) / (0.5 + i * 0.015)).toFixed(3)};1" dur="${(0.5 + i * 0.015).toFixed(3)}s" fill="freeze"/><animate attributeName="y" values="${base};${base};${(base - h).toFixed(1)}" keyTimes="0;${((i * 0.015) / (0.5 + i * 0.015)).toFixed(3)};1" dur="${(0.5 + i * 0.015).toFixed(3)}s" fill="freeze"/></rect>`;
    const [y, m, dd] = d.split("-").map(Number);
    if (dd <= 7 && i > 0 && i < n - 1) out += `<text x="${(x + (bw - 4) / 2).toFixed(1)}" y="${base + 20}" text-anchor="middle" style="${F("IN5")};font-size:12px" fill="${C.dim}">${MONTHS[m - 1]}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>GitHub activity: ${esc(fmt(s.total))} contributions in the last 12 months</title><style>${face}</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.bg0}"/><stop offset="1" stop-color="${C.bg1}"/></linearGradient>
<linearGradient id="bar" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${C.g}"/><stop offset="1" stop-color="${C.a}"/></linearGradient>
<radialGradient id="o1" cx="0" cy="0" r="0.6"><stop offset="0" stop-color="${C.g}" stop-opacity="0.16"/><stop offset="1" stop-color="${C.g}" stop-opacity="0"/></radialGradient>
<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#FFFFFF" stroke-opacity="0.035"/></pattern>
<clipPath id="clip"><rect width="${W}" height="${H}" rx="24"/></clipPath></defs>
<g clip-path="url(#clip)"><rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#grid)"/><rect width="${W}" height="${H}" fill="url(#o1)"/></g>
<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="24" fill="none" stroke="${C.line}" stroke-width="1.5"/>${out}</svg>`;
}

const snapshot = process.argv[2];
const days = snapshot ? JSON.parse(readFileSync(snapshot, "utf8")) : await fetchDays();
const today = process.env.TODAY || new Date().toISOString().slice(0, 10);
writeFileSync(OUT, render(compute(days), today));
console.log(`stats.svg written (${days.length} days)`);
