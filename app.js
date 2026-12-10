{
/* =====================================================================
   Joxat Sweden – kund, joxare och admin i en app.
   Data: claude db (delad, realtid). Identitet: claude user. Filer: assets.
   ===================================================================== */
const SUPPORT_EMAIL = 'support@joxat.se';
const CONTACT_EMAIL = 'contact@joxat.se', INFO_EMAIL = 'info@joxat.se';
const COMMISSION = 0.15; // plattformens avgift – resten (85 %) blir joxarens kredit
const MAX_CODE_TRIES = 5;
const REGRET_MS = 3 * 60 * 1000;
const LATE_MS = 24 * 3600 * 1000;

const S = {
  db: null, user: null, assets: null, uid: null, admin: false, ready: false, slow: false, noDb: false,
  d: { customers: {}, workers: {}, verifications: {}, blocks: {}, paid: {}, payouts: {}, teams: {}, teamok: {}, teampay: {}, teampayreq: {} }, treqs: [],
  myReports: {}, myPayReq: [],
  listings: [], interests: [], reviews: [], notifs: [],
  priv: {}, idcheck: null, cpriv: null, tickets: [],
  msgs: {}, photos: {}, ov: null, ui: { nl: null, radarMode: 'list', bookTab: 'now', adminTab: 'home', reviewSeen: {}, err: {} },
  dragging: false, busy: false, adminTickets: null
};

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const DAYS = ['Sön', 'Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör'];
const fmtDT = t => t ? new Date(t).toLocaleString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–';
const fmtD = t => t ? new Date(t).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
const fmtT = t => new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
const kr = n => Math.round(n).toLocaleString('sv-SE') + ' kr';
const blob = id => id ? (window.JOXAT_BLOB ? window.JOXAT_BLOB(id) : '/_blob/' + encodeURIComponent(id)) : '';
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2800); t.onclick = () => t.classList.remove('show'); }
document.addEventListener('toggle', e => { const d = e.target; if (!(d instanceof HTMLDetailsElement)) return; if (d.classList.contains('editbox')) S.ui.editOpen = d.open; if (d.classList.contains('idalt')) S.ui.idvOff = d.open; }, true);
// Tangentbord: Tab stannar inne i en öppen ruta
document.addEventListener('keydown', e => { if (e.key !== 'Tab') return; const sh = document.querySelector('#overlay-root .sheet'); if (!sh) return;
  const f = [...sh.querySelectorAll('button:not([disabled]),a[href],input:not([type=hidden]):not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null); if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); } });
function toastHide() { const t = $('#toast'); if (t) { clearTimeout(toast.h); t.classList.remove('show'); } }
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const codeHash = (lid, code) => sha('joxat:' + lid + ':' + code);
const rand4 = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
const fmtDur = (h) => { const m = Math.round((h || 1) * 60); const hh = Math.floor(m / 60), mm = m % 60; return (hh ? hh + ' h' : '') + (hh && mm ? ' ' : '') + (mm ? mm + ' min' : ''); };
const stars = (a) => { const r = Math.round(a || 0); return r ? '★★★★★'.slice(0, r) + '☆☆☆☆☆'.slice(0, 5 - r) : '<span class="newbadge">Ny</span>'; };
const HOSTED = window.JOXAT_HOSTED || null; // set when running on the own website (Cloudflare) instead of inside Claude
function dbErr(e) { if (HOSTED && e && e.message && typeof e.message === 'string') return e.message; const c = e && e.code; if (c === 'quota_exceeded') return 'Databasen är full – kontakta admin.'; if (c === 'invalid_argument') return 'Du saknar behörighet att spara här (be ägaren ge dig rollen Contributor).'; if (c === 'resource_exhausted') return 'För många anrop – vänta en stund.'; return 'Kunde inte spara – försök igen.'; }
async function guard(fn) { if (S.busy) return; S.busy = true; try { await fn(); } catch (e) { console.error(e); toast(dbErr(e)); } finally { S.busy = false; render(true); } }

const I = {
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M17 14.5c2.4 0 4 1.5 4.6 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  cog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>'
};

/* ---------- categories ---------- */
const CATS = [
  { id: 'tradgard', em: '🌿', name: 'Trädgård', q: 'Ungefär hur stor yta?', tpl: ['Klippa gräs', 'Kratta löv', 'Rensa ogräs', 'Vattna blommor och rabatter', 'Klippa häck', 'Plantera blommor', 'Beskära buskar', 'Rensa rabatter', 'Sopa gångar och altan', 'Tömma och rengöra krukor', 'Kratta grus', 'Samla ihop trädgårdsavfall', 'Plocka frukt och bär', 'Ställa undan utemöbler'] },
  { id: 'sno', em: '❄️', name: 'Snö & is', q: 'Vad ska skottas? (t.ex. uppfart, trappa)', tpl: ['Skotta snö', 'Sanda uppfart', 'Skotta tak/altan', 'Skotta trappa och entré', 'Skotta brevlådan fri', 'Borsta snö av bilen', 'Skrapa isfläckar', 'Salta gångväg', 'Skotta fram soptunnor', 'Skotta altan och balkong'] },
  { id: 'stad', em: '🧽', name: 'Städning', q: 'Hur många rum?', tpl: ['Dammsuga & torka', 'Putsa fönster', 'Diska & plocka undan', 'Städa badrum', 'Städa kök', 'Våttorka golv', 'Byta sängkläder', 'Tvätta och vika kläder', 'Rensa kylskåpet', 'Damma av hyllor', 'Städa balkong', 'Städa efter fest', 'Städa trapphus/hall'] },
  { id: 'arenden', em: '🛒', name: 'Handla & ärenden', q: 'Vad ska handlas eller hämtas?', tpl: ['Handla mat', 'Hämta paket', 'Lämna återvinning', 'Hämta ut medicin på apotek', 'Lämna paket på posten', 'Köpa blommor eller present', 'Lämna kläder på kemtvätt', 'Hämta på bibliotek', 'Lämna pant', 'Handla från apoteket', 'Köpa tidning och fika'] },
  { id: 'bara', em: '📦', name: 'Bära & flytta', q: 'Finns det tunga saker eller trappor?', tpl: ['Bära möbler', 'Bära in varor', 'Tömma förråd', 'Packa flyttkartonger', 'Bära upp/ner till källaren', 'Flytta möbler inom bostaden', 'Bära ut grovsopor', 'Hjälpa till vid flytt', 'Montera av/på möbler', 'Bära in ved', 'Packa upp efter flytt'] },
  { id: 'teknik', em: '📱', name: 'Teknikhjälp', q: 'Vilken enhet gäller det?', tpl: ['Hjälp med mobilen', 'Hjälp med datorn', 'Koppla in TV', 'Installera appar', 'Sätta upp wifi', 'Lära sig videosamtal', 'Hjälp med BankID och Swish', 'Skriva ut dokument', 'Koppla skrivare', 'Flytta bilder till ny telefon', 'Ställa in e-post', 'Hjälp med surfplatta'] },
  { id: 'djur', em: '🐕', name: 'Djur', q: 'Vilket djur och hur många?', tpl: ['Rasta hund', 'Mata katt', 'Gå ut med hunden i helgen', 'Byta kattsand', 'Rengöra bur eller akvarium', 'Mata smådjur', 'Leka med och sällskapa djur', 'Borsta pälsen', 'Följa med till veterinär', 'Passa djur över dagen'] },
  { id: 'annat', em: '✏️', name: 'Annat', q: '', tpl: [] }
];
/* ---------- figurer: enkel 3D-tecknad stil (lera/cartoon), ritade som SVG ---------- */
const shade = (h, a) => { const n = parseInt(h.slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(a < 0 ? c * (1 + a) : c + (255 - c) * a))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, '0')).join(''); };
const gid = c => 'g' + c.slice(1);
const grad = c => `<radialGradient id="${gid(c)}" cx=".34" cy=".26" r=".9"><stop offset="0" stop-color="${shade(c, .38)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -.3)}"/></radialGradient>`;
const ball = (c, shape) => shape.replace('/>', ` fill="url(#${gid(c)})"/>`);
const FIG = {
  tradgard: { sk: '#F2C29B', ou: '#4FB06D', hat: ['straw', '#E9C46A'], hair: '#7B4B2A', prop: c => `${ball('#B9784A', '<path d="M68 70h20l-3 15H71z"/>')}${ball('#4FB06D', '<path d="M78 70c-9-1-12-9-10-14 8 0 12 5 10 14z"/>')}${ball('#6CCB86', '<path d="M79 70c1-9 7-13 13-12 0 7-5 12-13 12z"/>')}`, c: ['#B9784A', '#4FB06D', '#6CCB86'] },
  sno: { sk: '#F6D0B0', ou: '#3E8BE0', hat: ['beanie', '#F5821F'], hair: '#4A3426', prop: () => `<rect x="76" y="48" width="4" height="38" rx="2" fill="#9A7650"/>${ball('#9FD3F5', '<path d="M68 38h20l-2 14H70z"/>')}<circle cx="64" cy="44" r="1.8" fill="#fff"/><circle cx="92" cy="40" r="1.6" fill="#fff"/><circle cx="60" cy="56" r="1.4" fill="#fff"/>`, c: ['#9FD3F5'] },
  stad: { sk: '#E9B58A', ou: '#E0569B', hat: ['band', '#fff'], hair: '#2E2A28', prop: () => `${ball('#58B7E8', '<path d="M66 66h22l-3 20H69z"/>')}<ellipse cx="77" cy="66" rx="11" ry="3.4" fill="#BFE7FA"/><circle cx="72" cy="58" r="3.4" fill="#E8F6FD" opacity=".9"/><circle cx="82" cy="53" r="2.6" fill="#E8F6FD" opacity=".9"/><circle cx="78" cy="61" r="1.8" fill="#E8F6FD" opacity=".9"/>`, c: ['#58B7E8'] },
  arenden: { sk: '#F6D0B0', ou: '#8E6CE0', hat: ['hair', '#C9732F'], hair: '#C9732F', prop: () => `${ball('#F5821F', '<rect x="66" y="62" width="24" height="24" rx="5"/>')}<path d="M72 62c0-9 12-9 12 0" fill="none" stroke="#C4650F" stroke-width="3" stroke-linecap="round"/><circle cx="78" cy="74" r="3" fill="#FFE2C2" opacity=".85"/>`, c: ['#F5821F'] },
  bara: { sk: '#D9A178', ou: '#E2564C', hat: ['cap', '#2E3A59'], hair: '#2E2A28', prop: () => `${ball('#D9A25E', '<rect x="62" y="60" width="30" height="26" rx="4"/>')}<rect x="73" y="60" width="8" height="26" fill="#EBC184" opacity=".85"/>`, c: ['#D9A25E'] },
  teknik: { sk: '#F6D0B0', ou: '#34B3A0', hat: ['hair', '#3A2A20'], hair: '#3A2A20', prop: () => `${ball('#2F3B52', '<rect x="70" y="52" width="16" height="30" rx="4"/>')}<rect x="72.5" y="55" width="11" height="22" rx="2" fill="#7FD4F0"/><circle cx="78" cy="79.5" r="1.2" fill="#8FA0BD"/>`, c: ['#2F3B52'] },
  djur: { sk: '#F2C29B', ou: '#F0B429', hat: ['hair', '#8A5A33'], hair: '#8A5A33', prop: () => `${ball('#C99A63', '<ellipse cx="76" cy="76" rx="12" ry="10"/>')}${ball('#8A5A33', '<ellipse cx="66" cy="70" rx="4" ry="7"/>')}${ball('#8A5A33', '<ellipse cx="86" cy="70" rx="4" ry="7"/>')}<circle cx="72" cy="75" r="1.7" fill="#2b2118"/><circle cx="80" cy="75" r="1.7" fill="#2b2118"/><ellipse cx="76" cy="80" rx="3" ry="2.2" fill="#3A2A20"/>`, c: ['#C99A63', '#8A5A33'] },
  annat: { sk: '#E9B58A', ou: '#5A6B8C', hat: ['hair', '#2E2A28'], hair: '#2E2A28', prop: () => `${ball('#FFC93C', '<path d="M78 50l4.2 8.6 9.4 1.2-6.9 6.5 1.8 9.3-8.5-4.6-8.5 4.6 1.8-9.3-6.9-6.5 9.4-1.2z"/>')}`, c: ['#FFC93C'] },
  kund: { sk: '#F6D0B0', ou: '#3E7BE0', hat: ['hair', '#7B4B2A'], hair: '#7B4B2A', prop: () => `${ball('#F2E3C8', '<rect x="62" y="64" width="28" height="22" rx="3"/>')}${ball('#E2564C', '<path d="M59 66l19-17 19 17z"/>')}<rect x="73" y="73" width="8" height="13" rx="2" fill="#9A6A3E"/>`, c: ['#F2E3C8', '#E2564C'] },
  joxare: { sk: '#F2C29B', ou: '#F5821F', hat: ['cap', '#F5821F'], hair: '#3A2A20', prop: () => `${ball('#FFC93C', '<path d="M78 48l3.4 7 7.6 1-5.6 5.3 1.5 7.5-6.9-3.8-6.9 3.8 1.5-7.5-5.6-5.3 7.6-1z"/>')}`, c: ['#FFC93C'] },
};
function fig(kind, px = 48) {
  const f = FIG[kind] || FIG.annat; const cols = [f.sk, f.ou, f.hat[1], f.hair, ...(f.c || [])];
  const head = `<circle cx="42" cy="38" r="19" fill="url(#${gid(f.sk)})"/>`;
  const H = f.hat[0], hc = f.hat[1];
  const hat = H === 'straw' ? `${ball(hc, '<ellipse cx="42" cy="26" rx="26" ry="6.5"/>')}${ball(hc, '<path d="M28 26c0-14 28-14 28 0z"/>')}<path d="M29 24h26" stroke="#C0392B" stroke-width="3"/>`
    : H === 'beanie' ? `${ball(hc, '<path d="M23 31c0-20 38-20 38 0z"/>')}<rect x="23" y="28" width="38" height="6" rx="3" fill="${shade(hc, .25)}"/><circle cx="42" cy="12" r="4.5" fill="#fff"/>`
    : H === 'cap' ? `${ball(hc, '<path d="M24 30c0-18 36-18 36 0z"/>')}${ball(shade(hc, -.1), '<path d="M44 28h22c0 4-9 6-22 5z"/>')}`
    : H === 'band' ? `${ball(f.hair, '<path d="M23 34c-2-22 40-22 38 0-8-8-30-8-38 0z"/>')}<rect x="24" y="23" width="36" height="4.5" rx="2.2" fill="${hc}"/>`
    : `${ball(f.hair, '<path d="M23 36c-4-24 42-26 38 0-4-9-10-12-19-12s-15 3-19 12z"/>')}`;
  const face = '<circle cx="35.5" cy="40" r="2.5" fill="#2b2118"/><circle cx="48.5" cy="40" r="2.5" fill="#2b2118"/><circle cx="36.3" cy="39.2" r=".9" fill="#fff"/><circle cx="49.3" cy="39.2" r=".9" fill="#fff"/><path d="M37 46c2.5 3 7.5 3 10 0" fill="none" stroke="#2b2118" stroke-width="1.9" stroke-linecap="round"/><circle cx="30" cy="45" r="3" fill="#F08A7A" opacity=".45"/><circle cx="54" cy="45" r="3" fill="#F08A7A" opacity=".45"/>';
  const body = `${ball(f.ou, '<path d="M22 86c0-16 8-26 20-26s20 10 20 26z"/>')}<path d="M28 68c4-5 10-7 14-7" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>`;
  const arms = `${ball(f.sk, '<circle cx="21" cy="72" r="5"/>')}${ball(f.sk, '<circle cx="63" cy="68" r="5"/>')}`;
  return `<svg class="fig" viewBox="0 0 96 96" width="${px}" height="${px}" aria-hidden="true" focusable="false"><defs>${[...new Set(cols)].map(grad).join('')}<radialGradient id="gShadow"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse cx="48" cy="89" rx="34" ry="5" fill="url(#gShadow)"/>${f.prop()}${body}${arms}${head}${hat}${face}</svg>`;
}
const TPL_EM = { 'Klippa gräs': '🌱', 'Kratta löv': '🍂', 'Rensa ogräs': '🌾', 'Vattna blommor och rabatter': '💧', 'Klippa häck': '✂️', 'Plantera blommor': '🌷', 'Beskära buskar': '🌳', 'Rensa rabatter': '🪴', 'Sopa gångar och altan': '🧹', 'Tömma och rengöra krukor': '🏺', 'Kratta grus': '🪨', 'Samla ihop trädgårdsavfall': '🗑️', 'Plocka frukt och bär': '🍎', 'Ställa undan utemöbler': '🪑',
  'Skotta snö': '❄️', 'Sanda uppfart': '🧂', 'Skotta tak/altan': '🏠', 'Skotta trappa och entré': '🚪', 'Skotta brevlådan fri': '📬', 'Borsta snö av bilen': '🚗', 'Skrapa isfläckar': '🧊', 'Salta gångväg': '🧂', 'Skotta fram soptunnor': '🗑️', 'Skotta altan och balkong': '🌨️',
  'Dammsuga & torka': '🧹', 'Putsa fönster': '🪟', 'Diska & plocka undan': '🍽️', 'Städa badrum': '🛁', 'Städa kök': '🍳', 'Våttorka golv': '🧽', 'Byta sängkläder': '🛏️', 'Tvätta och vika kläder': '👕', 'Rensa kylskåpet': '🧊', 'Damma av hyllor': '📚', 'Städa balkong': '🌇', 'Städa efter fest': '🎉', 'Städa trapphus/hall': '🚪',
  'Handla mat': '🛒', 'Hämta paket': '📦', 'Lämna återvinning': '♻️', 'Hämta ut medicin på apotek': '💊', 'Lämna paket på posten': '📮', 'Köpa blommor eller present': '💐', 'Lämna kläder på kemtvätt': '👔', 'Hämta på bibliotek': '📖', 'Lämna pant': '🥤', 'Handla från apoteket': '🧴', 'Köpa tidning och fika': '☕',
  'Bära möbler': '🛋️', 'Bära in varor': '🛍️', 'Tömma förråd': '🗄️', 'Packa flyttkartonger': '📦', 'Bära upp/ner till källaren': '🪜', 'Flytta möbler inom bostaden': '🪑', 'Bära ut grovsopor': '🗑️', 'Hjälpa till vid flytt': '🚚', 'Montera av/på möbler': '🔧', 'Bära in ved': '🪵', 'Packa upp efter flytt': '🏡',
  'Hjälp med mobilen': '📱', 'Hjälp med datorn': '💻', 'Koppla in TV': '📺', 'Installera appar': '⬇️', 'Sätta upp wifi': '📶', 'Lära sig videosamtal': '🎥', 'Hjälp med BankID och Swish': '🔐', 'Skriva ut dokument': '🖨️', 'Koppla skrivare': '🔌', 'Flytta bilder till ny telefon': '🖼️', 'Ställa in e-post': '✉️', 'Hjälp med surfplatta': '📲',
  'Rasta hund': '🐕', 'Mata katt': '🐈', 'Gå ut med hunden i helgen': '🦮', 'Byta kattsand': '🪣', 'Rengöra bur eller akvarium': '🐠', 'Mata smådjur': '🐹', 'Leka med och sällskapa djur': '🎾', 'Borsta pälsen': '🪮', 'Följa med till veterinär': '🩺', 'Passa djur över dagen': '🏠' };
const tplEm = (c, t) => TPL_EM[t] || c.em;
// Joxat finns bara i Kronobergs län: man väljer ort och skola i listor, ingen fritext
const ORTER = ['Växjö', 'Alvesta', 'Lessebo', 'Ljungby', 'Markaryd', 'Tingsryd', 'Uppvidinge', 'Älmhult'];
const SCHOOLS = [['Växjö', ['Katedralskolan', 'Kungsmadskolan', 'Teknikum', 'Ingelstadgymnasiet', 'ProCivitas Privata Gymnasium Växjö', 'Växjö Fria Gymnasium', 'Växjö Fria Fordongymnasium', 'Realgymnasiet Växjö', 'LBS Kreativa Gymnasiet Växjö', 'Praktiska Gymnasiet Växjö', 'Skanskagymnasiet', 'Thoren Framtid Växjö']],
  ['Nära Växjö', ['Allbo lärcenter (Alvesta)', 'Wasaskolan (Tingsryd)', 'Sunnerbogymnasiet (Ljungby)', 'Haganässkolan (Älmhult)']], ['Annat', ['Annan gymnasieskola i Kronobergs län']]];
const UNIS = ['Linnéuniversitetet (Växjö)'];
const ALL_SCHOOLS = SCHOOLS.flatMap(g => g[1]).concat(UNIS);
const levelOf = sch => UNIS.includes(sch) ? 'uni' : 'gy';
const ortSelect = (cur, label = 'Ort') => `<label class="f"><span class="fq">${label}</span> <span class="hint">Joxat finns i Kronobergs län.</span><select class="i" name="ort" required><option value="" disabled ${cur ? '' : 'selected'}>Välj ort</option>${ORTER.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;
// Först väljer man om man går på gymnasiet eller universitetet, sedan skolan i en lista
const schoolSelect = cur => { const lv = cur ? levelOf(cur) : 'gy';
  return `<fieldset class="lvl stack" style="border:0;padding:0;margin:0"><legend class="fq" style="margin-bottom:6px">Vad studerar du?</legend>
   <div class="seg" role="radiogroup"><label class="segopt"><input type="radio" name="level" value="gy" ${lv === 'gy' ? 'checked' : ''}><span>Gymnasieelev</span></label><label class="segopt"><input type="radio" name="level" value="uni" ${lv === 'uni' ? 'checked' : ''}><span>Universitetsstudent</span></label></div>
   <label class="f sch-gy"><span class="fq">Gymnasieskola</span><select class="i" name="school_gy"><option value="" disabled ${cur && levelOf(cur) === 'gy' && ALL_SCHOOLS.includes(cur) ? '' : 'selected'}>Välj skola</option>${SCHOOLS.map(([g, l]) => `<optgroup label="${g}">${l.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</optgroup>`).join('')}</select></label>
   <label class="f sch-uni"><span class="fq">Universitet</span><select class="i" name="school_uni">${UNIS.map(x => `<option ${x === cur || UNIS.length === 1 ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></fieldset>`; };
const schoolOf = v => v.level === 'uni' ? v.school_uni : v.school_gy;
const catOf = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];
const PHOTO = { both: 'Båda tar bilder', delegate: 'Bara joxaren tar bilder', none: 'Inga bilder (äldre bokning)' };
const PHOTO_CHOICES = ['both', 'delegate'];
const PHOTO_DESC = { both: 'Du och joxaren tar varsin bild före och efter jobbet.', delegate: 'Joxaren tar bilder före och efter. Du behöver inte göra något.', none: 'Bokningen gjordes innan bilder blev obligatoriska.' };
const photoLabel = m => m ? PHOTO[m] : 'Före och efter – kunden väljer vem som tar dem på plats';
const STATUS = { open: 'Väntar på val', booked: 'Bokad', onway: 'På väg', arrived: 'Väntar på koden', verified: 'Koden verifierad', started: 'Jobbet pågår', awaiting: 'Väntar på kund', after: 'Efter-bild krävs', approved: 'Godkänd', done: 'Godkänt & klart', cancelled: 'Avbokad' };
const ACTIVE = ['booked', 'onway', 'arrived', 'verified', 'started', 'awaiting', 'after', 'approved'];
const LIVE = ['onway', 'arrived', 'verified', 'started', 'awaiting', 'after', 'approved'];
const isNowJob = x => LIVE.includes(x.status) || (x.when === 'now' && ['open', 'booked'].includes(x.status));

/* ---------- derived ---------- */
const L = id => S.listings.find(x => x.id === id);
// Efternamn: bara första bokstaven ligger i den publika profilen, hela efternamnet ligger privat.
const lastInit = l => { const t = String(l || '').trim(); return t ? t[0].toUpperCase() : ''; };
const myLastName = app => (app === 'kund' ? (S.cpriv || {}).lastName : (S.idcheck || {}).lastName) || (app === 'kund' ? S.d.customers[S.uid] : S.d.workers[S.uid])?.lastName || '';
const fullOrInit = u => `${u.firstName || ''} ${u.lastName || ''}${String(u.lastName || '').length === 1 ? '.' : ''}`.trim();
const pubName = p => p ? `${p.firstName || ''} ${(p.lastName || '').slice(0, 1)}${p.lastName ? '.' : ''}`.trim() : 'Okänd';
function rating(uid, fromRole) { const r = S.reviews.filter(x => x.to === uid && x.role === fromRole); const n = r.length; return { n, avg: n ? r.reduce((a, b) => a + b.stars, 0) / n : 0, list: r }; }
const isJob = x => x.billing === 'job';
const ratePrice = (rate, min) => Math.round(rate * Math.max(60, min) / 60);
const workedMin = x => x.startedAt ? Math.max(0, Math.ceil(((x.status === 'started' ? now() : (x.endReqAt || now())) - x.startedAt) / 60000)) : 0;
function priceNote(x) {
  if (!isJob(x)) return `Bokad tid: ${fmtDur(x.dur)}`;
  if (x.pay && x.pay.final) return `Slutpris för ${x.pay.minutes} min verklig arbetstid (minst 1 timme).`;
  return `Preliminärt pris för ungefär ${fmtDur(x.dur)}. Slutpriset räknas på tiden joxaren faktiskt arbetar (minst 1 timme).`;
}
async function finalizePrice(x) {
  if (!isJob(x) || !x.pay || x.pay.final) return x;
  const mins = Math.max(60, Math.ceil(((x.endReqAt || now()) - x.startedAt) / 60000)); let pay;
  if (window.JOXAT_RPC && window.JOXAT_RPC.finalizePrice) pay = await window.JOXAT_RPC.finalizePrice(x.id);
  else { const price = ratePrice(x.pay.rate, mins), fee = Math.round(price * COMMISSION); pay = { ...x.pay, price, fee, payout: price - fee, minutes: mins, final: true }; await doc('listings/' + x.id).update({ pay }); }
  return { ...x, pay };
}
function workerRate(wid) { if (DEMO.w[wid]) return DEMO.rate(wid); const done = S.listings.filter(x => x.workerId === wid && x.status === 'done').length; const r = rating(wid, 'kund'); const good = r.list.filter(x => x.stars >= 4).length; const rate = Math.min(200, 90 + good * 5); return { rate, done, good, ...r }; }
function events(uid, kind) { let n = 0; for (const x of S.listings) for (const e of (x.events || [])) if (e.by === uid && e.kind === kind && (kind !== 'cancel' || e.late)) n++; return n; }
function inSchool(w, t = now()) {
  if (!SCHEDULE_ON || !w) return false; const d = new Date(t); const ds = d.toISOString().slice(0, 10);
  if (lovOn(ds)) return false;
  const hm = d.toTimeString().slice(0, 5);
  const day = (w.schedule || []).filter(s => +s.d === d.getDay()).sort((a, b) => a.f.localeCompare(b.f));
  if (day.some(s => hm >= s.f && hm < s.t)) return true;
  // En rast mellan två lektioner måste vara minst 1,5 timme för att man ska kunna jobba – annars räknas den som skoltid.
  const mins = v => +v.slice(0, 2) * 60 + +v.slice(3, 5);
  return day.some((s, i) => { const n = day[i + 1]; return n && hm >= s.t && hm < n.f && mins(n.f) - mins(s.t) < MIN_BREAK; });
}
const MIN_BREAK = 90; // minuter
/* Skolschemasystemet – lov (arkiverat, av när SCHEDULE_ON = false). Skollov i Växjö kommun (grundskola och kommunal gymnasieskola).
   Hämtningen (lov-sync) är avstängd just nu – se archive/skolschemasystemet. Senast hämtade lov ligger i config/lov.
   Listan nedan används bara om config/lov saknas (läsåret 2026/27). */
const LOV_FALLBACK = [
  { n: 'Jullov', from: '2026-12-23', to: '2027-01-11' },
  { n: 'Sportlov', from: '2027-02-22', to: '2027-02-26' },
  { n: 'Påsklov', from: '2027-03-29', to: '2027-04-02' },
  { n: 'Kristi himmelsfärd', from: '2027-05-06', to: '2027-05-07' },
  { n: 'Sommarlov', from: '2027-06-12', to: '2027-08-16' }
];
const kommunLov = () => (S.lovCfg && Array.isArray(S.lovCfg.lov) && S.lovCfg.lov.length ? S.lovCfg.lov : LOV_FALLBACK);
const lovOn = ds => kommunLov().find(h => ds >= h.from && ds <= h.to) || null;
const lovDate = d => new Date(d + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });
function lovCard() {
  if (!SCHEDULE_ON) return '';
  const today = new Date().toISOString().slice(0, 10); const all = kommunLov().filter(h => h.to >= today);
  const end = (all.find(h => h.n === 'Sommarlov') || {}).to || '9999'; const up = all.filter(h => h.from <= end);
  return `<div class="card stack"><div class="row between"><h2>Lov</h2><span class="pill">Växjö kommun</span></div>
   <p class="mute small">Loven hämtas automatiskt från Växjö kommuns läsårstider. Du behöver inte göra något. Här visas det här läsåret.</p>
   ${up.length ? `<ul class="lovlist">${up.map(h => { const now = today >= h.from; return `<li${now ? ' class="on"' : ''}><span><strong>${esc(h.n)}</strong>${now ? ' <span class="pill ok">Pågår nu</span>' : ''}</span><span class="mute small">${h.from === h.to ? lovDate(h.from) : lovDate(h.from) + ' – ' + (h.open ? 'skolstart' : lovDate(h.to))}</span></li>`; }).join('')}</ul>` : '<p class="mute small">Inga kommande lov inlagda än.</p>'}
   <p class="mute small">${S.lovCfg && S.lovCfg.at ? 'Uppdaterad ' + fmtD(S.lovCfg.at) + ' · ' : ''}Källa: <a href="https://www.vaxjo.se/sidor/forskola-och-skola/skola-6---16-ar/lasarstider-grundskola.html" target="_blank" rel="noopener">vaxjo.se – läsårstider</a></p></div>`;
}
const SCHEDULE_ON = false; // Skolschemasystemet (skolschema + lov) är arkiverat tills vidare – se archive/skolschemasystemet. Sätt true för att slå på.
const endOf = x => (x.startAt || x.createdAt) + (x.dur || 1) * 3600e3;
const overlaps = (a, b) => (a.startAt || 0) < endOf(b) && (b.startAt || 0) < endOf(a);
function myRole(x) { const c = x.customerId === S.uid, w = x.workerId === S.uid; if (c && w) { const a = appOf(route()); return a === 'joxare' ? 'joxare' : 'kund'; } return c ? 'kund' : w ? 'joxare' : null; }
const codeOf = (lid, role) => (S.priv.codes || {})[lid + '_' + role] || (S.priv.codes || {})[lid];
const needPhoto = (x, role) => x.photoMode === 'both' || (x.photoMode === 'delegate' && role === 'joxare');
const phKey = (kind, role) => kind + (role === 'joxare' ? 'W' : 'C');
const hasPh = (x, kind, role) => !!(x.ph || {})[phKey(kind, role)];
const phaseDone = (x, kind) => !!x.photoMode && ['kund', 'joxare'].every(r => !needPhoto(x, r) || hasPh(x, kind, r));
const SKIP_EMAIL = 'aymad.ha74320@gmail.com'; // TEMPORARY test bypass – remove before launch
function canSkip(role) { if (HOSTED) return !!HOSTED.tester; const c = role === 'kund' ? S.cpriv : S.idcheck; return !!(S.admin && c && (c.email || '').toLowerCase() === SKIP_EMAIL); }
const SKIP_NEXT = { booked: 'onway', onway: 'arrived', arrived: 'verified', verified: 'started', started: 'awaiting', awaiting: 'after', after: 'done', approved: 'done' };
const skipBtn = (x, role) => canSkip(role) && SKIP_NEXT[x.status] ? `<button class="btn skip" data-act="skip" data-id="${x.id}">⏭ Hoppa över steg <span class="small">(testläge)</span></button>` : '';
const reqLoc = () => !S.cfg || S.cfg.requireLoc !== false;
const locOk = x => !!(x.loc && now() - x.loc.at < 10 * 60e3);
const isPart = (x, app) => app === 'kund' ? x.customerId === S.uid : x.workerId === S.uid;
function gateFor(x, role) {
  if (x.status === 'verified' && !x.photoMode) return role === 'kund' ? { t: 'choice' } : null;
  if (x.status === 'verified' && needPhoto(x, role) && !hasPh(x, 'before', role)) return { t: 'camera', kind: 'before' };
  if (x.status === 'awaiting' && role === 'kund') return { t: 'decide' };
  if (x.status === 'after' && needPhoto(x, role) && !hasPh(x, 'after', role)) return { t: 'camera', kind: 'after' };
  // När jobbet är helt klart måste kunden swisha innan appen går att använda vidare
  if (role === 'kund' && mustPay(x)) return { t: 'pay' };
  return null;
}
const mustPay = x => x.status === 'done' && x.customerId === S.uid && x.pay && !paidOf(x.id) && !(S.myReports || {})[x.id] && !!swishInfo();
// Öppnar Swish-appen med mottagare, belopp och meddelande ifyllda och låsta (Swish egna länkformat).
// Swish dokumenterar inte formatet officiellt; manuella uppgifter visas alltid som reserv.
// Meddelandet i Swish: "Joxat (Elias N.) 280 kr JX1A2B3C". Swish tillåter max 50 tecken och bara
// bokstäver, siffror, mellanslag och :;.,?!()- – referensen sist kopplar betalningen till bokningen.
function swishMsg(x) {
  const clean = t => String(t || '').replace(/[^0-9A-Za-zÅÄÖåäöÉéÜü :;.,?!()\-]/g, '').replace(/\s+/g, ' ').trim();
  const tail = ` ${x.pay.price} kr ${x.pay.ref}`; const name = clean(x.teamName || pubName(S.d.workers[x.workerId]) || 'joxare');
  let head = `Joxat (${name})`; if ((head + tail).length > 50) head = `Joxat (${name.slice(0, Math.max(1, 50 - tail.length - 8))})`;
  return (head + tail).slice(0, 50);
}
function swishPayee() { const d = (swishInfo()?.nr || '').replace(/\D/g, ''); return /^0\d{8,9}$/.test(d) ? '46' + d.slice(1) : d; }
function swishAppLink(x) { return 'swish://payment?data=' + encodeURIComponent(JSON.stringify({ version: 1, payee: { value: swishPayee() }, amount: { value: Number(x.pay.price) }, message: { value: swishMsg(x) } })); }
function swishLink(x) { return `https://app.swish.nu/1/p/sw/?sw=${encodeURIComponent(swishPayee())}&amt=${encodeURIComponent(String(x.pay.price))}&cur=SEK&msg=${encodeURIComponent(swishMsg(x))}&src=qr`; }
function swishButton(x) { const sw = swishInfo(); const p = x.pay; const msg = swishMsg(x); const nr = sw.nr.replace(/\D/g, '');
  const row = (k, v, c, big) => `<div class="swrow"><span class="mute small">${k}</span><strong class="${big ? 'swbig' : ''}">${v}</strong><button class="btn sm" data-act="copy" data-text="${esc(c)}">Kopiera</button></div>`;
  return `<div class="card swcard-pay"><p class="swhow">Fyll i i Swish:</p>
   ${row('1. Till', `${esc(sw.nr)} <span class="mute small">(${esc(sw.name)})</span>`, nr)}${row('2. Belopp', `${p.price} kr`, String(p.price), true)}${row('3. Meddelande', esc(msg), msg)}
   <p class="mute small" style="margin:6px 0 0">Meddelandet kopieras när du trycker på Öppna Swish.</p></div>
   <a class="btn big swishbtn" href="swish://" data-act="swishopen" data-id="${x.id}"><span class="sw-logo" aria-hidden="true"></span>Öppna Swish</a>`; }
function swishSteps(x) { const sw = swishInfo(); const p = x.pay;
  return `<ol class="paysteps"><li>Öppna Swish-appen.</li><li>Swisha till <strong>${esc(sw.nr)}</strong> (${esc(sw.name)}) <button class="linkbtn" data-act="copy" data-text="${esc(sw.nr.replace(/\s/g, ''))}">kopiera</button></li><li>Belopp <strong>${p.price} kr</strong> <button class="linkbtn" data-act="copy" data-text="${p.price}">kopiera</button></li><li>Meddelande <strong>${esc(swishMsg(x))}</strong> <button class="linkbtn" data-act="copy" data-text="${esc(swishMsg(x))}">kopiera</button></li></ol>`; }
function myGate() {
  const app = appOf(route()); if ((app !== 'kund' && app !== 'joxare') || route().endsWith('-login') || !S.ready || !S.uid || !sess(app)) return null;
  if (!(app === 'kund' ? S.d.customers[S.uid] : S.d.workers[S.uid])) return null;
  for (const x of S.listings) { if (!isPart(x, app)) continue; const g = gateFor(x, app); if (g) return { ...g, id: x.id, role: app, key: [g.t, g.kind, x.id, app].join(':') }; }
  return null;
}
function unread(app) { return S.notifs.filter(n => !n.read && n.app === app).length; }

/* ---------- db helpers ---------- */
const doc = p => S.db.doc(p);
async function notify(to, app, text, lid) { if (!to) return; try { await S.db.collection('notifications').add({ to, app, text, lid: lid || null, at: now(), read: false }); } catch (e) { console.warn(e); } }
async function privSet(name, patch) { const cur = S.priv[name] || {}; const next = { ...cur, ...patch }; for (const k in next) if (next[k] === undefined) delete next[k]; S.priv[name] = next; await doc(`data/users/${S.uid}/${name}`).set(next); }
async function upload(file, kinds, scope) {
  if (!S.assets) throw { code: 'x', msg: 'Uppladdning är inte tillgänglig för din roll här.' };
  if (!file) throw { msg: 'Ingen fil vald.' };
  if (file.size > 10 * 1024 * 1024) throw { msg: 'Filen är större än 10 MB.' };
  const ok = kinds === 'image' ? /^image\/(png|jpe?g|webp|gif)$/.test(file.type) : file.type === 'application/pdf';
  if (!ok) throw { msg: kinds === 'image' ? 'Välj en bild (JPG, PNG eller WebP).' : 'CV måste vara en PDF.' };
  // webbversionen: CV och jobbfoton sparas privat (scope), övriga bilder publikt
  const r = HOSTED ? await S.assets.upload(file, { scope: scope || (kinds === 'pdf' ? 'cv' : 'public') }) : await S.assets.upload(file); return r.id;
}
async function setListing(lid, patch, ev) {
  const x = L(lid); const body = { ...patch };
  if (ev) body.events = [...((x && x.events) || []), { ...ev, at: now() }];
  await doc('listings/' + lid).update(body);
}

/* ---------- theme ---------- */
function mode(app) {
  let m = null; try { m = localStorage.getItem('jx-mode-' + app); } catch (e) {}
  return m === 'dark' ? 'dark' : 'light'; // standard är ljust; mörkt är ett val
}
const GLASS_APPS = ['joxare', 'admin'];
function modePref(app) { try { return localStorage.getItem('jx-mode-' + app) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; } }

/* ---------- sessions (en per roll) ---------- */
// Login is remembered on this device for 30 days (until "Logga ut"), so leaving the page doesn't log you out.
const SESS_DAYS = 30;
const sess = app => { if (HOSTED) return true; if (S.ui['s' + app]) return true;
  try { const v = JSON.parse(localStorage.getItem('jx-s-' + app) || 'null'); if (v && v.uid === S.uid && v.exp > Date.now()) return true; } catch (e) {}
  try { return sessionStorage.getItem('jx-s-' + app) === S.uid; } catch (e) { return false; } };
function setSess(app, on) {
  try { on ? localStorage.setItem('jx-s-' + app, JSON.stringify({ uid: S.uid, exp: Date.now() + SESS_DAYS * 864e5 })) : localStorage.removeItem('jx-s-' + app); } catch (e) {}
  try { on ? sessionStorage.setItem('jx-s-' + app, S.uid) : sessionStorage.removeItem('jx-s-' + app); } catch (e) {}
  S.ui['s' + app] = on; }

/* =====================================================================
   RENDER
   ===================================================================== */
let pend = false;
function isBusy() { const a = document.activeElement; return S.dragging || (a && a.matches && a.matches('input.i,textarea.i,select.i,input.code')); }
function keepForms() {
  const snap = {};
  document.querySelectorAll('form[data-form]').forEach(f => { const k = f.dataset.form + (f.dataset.id || ''); const v = snap[k] = {}; for (const el of f.elements) { if (!el.name || el.type === 'file' || el.type === 'hidden') continue; v[el.name + (el.type === 'radio' ? ':' + el.value : '')] = (el.type === 'checkbox' || el.type === 'radio') ? el.checked : el.value; } });
  return () => document.querySelectorAll('form[data-form]').forEach(f => { const v = snap[f.dataset.form + (f.dataset.id || '')]; if (!v) return; for (const el of f.elements) { const key = el.name + (el.type === 'radio' ? ':' + el.value : ''); if (!(key in v)) continue; if (el.type === 'checkbox' || el.type === 'radio') el.checked = v[key]; else el.value = v[key]; } });
}
function gateChanged() { const g = myGate(); return g ? (!S.ov || S.ov.key !== g.key) : !!S.ov?.gate; }
addEventListener('joxat:rerender', () => render());
function render(force) { if (!force && isBusy() && !gateChanged()) { pend = true; return; } pend = false; const restore = keepForms(); draw(); drawOv(); restore(); afterDraw(); fixLinks(); }
document.addEventListener('focusout', () => setTimeout(() => { if (pend && !isBusy()) render(); }, 30));
// Adresser. Webbversionen: joxat.se/kund, joxat.se/joxare/schema, joxat.se/kund/svc/tradgard,
// admin.joxat.se (eller joxat.se/admin). Claude-versionen: #kund, #joxare-schema, #kund-svc/tradgard.
const PATHS = !!window.JOXAT_PATHS;
const BASEP = window.JOXAT_BASE || '/';
const ADMIN_HOST = /^admin\./.test(location.hostname);
const pathOf = r => { if (!r || (ADMIN_HOST && r === 'admin')) return BASEP; const i = r.indexOf('-'); return BASEP + (i < 0 ? r : r.slice(0, i) + '/' + r.slice(i + 1)); };
function routeOfPath() {
  let p = location.pathname; if (p.startsWith(BASEP)) p = p.slice(BASEP.length);
  const s = p.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  if (!s.length) return ADMIN_HOST ? 'admin' : '';
  return s[0] + (s.length > 1 ? '-' + s.slice(1).join('/') : '');
}
// Gamla adresser (/ryckare…, #ryckare…) leder till de nya (/joxare…)
const route = () => (PATHS ? routeOfPath() : (location.hash || '').slice(1)).replace(/^ryckare(?=$|-)/, 'joxare');
// gamla länkar som joxat.se/#kund-schema skickas till joxat.se/kund/schema
if (PATHS && /^#[a-z]/.test(location.hash) && !/access_token|error=/.test(location.hash)) history.replaceState(null, '', pathOf(location.hash.slice(1)));
/* Tillbaka-knappen (Android/webbläsare) stänger en öppen ruta i stället för att lämna sidan */
let ovPushed = false, skipPop = false;
addEventListener('popstate', e => {
  if (skipPop) { skipPop = false; e.stopImmediatePropagation(); return; }
  if (ovPushed && S.ov) { ovPushed = false; e.stopImmediatePropagation(); if (S.ov.type === 'gate' || S.ov.gate) { history.pushState({ jxov: 1 }, '', location.href); ovPushed = true; return; } openOv(null, true); }
});
function go(r, replace) {
  r = r || '';
  if (ovPushed && history.state && history.state.jxov) { replace = true; ovPushed = false; }
  if (!PATHS) { if (replace) { history.replaceState(null, '', '#' + r); onNav(); } else if (location.hash.slice(1) === r) onNav(); else location.hash = '#' + r; return; }
  const u = pathOf(r); if (u !== location.pathname) history[replace ? 'replaceState' : 'pushState'](null, '', u); onNav();
}
// länkar som skrivs som href="#x" får riktiga adresser i webbversionen (fungerar även i ny flik)
function fixLinks() {
  if (!PATHS) return;
  document.querySelectorAll('#app a[href^="#"], #overlay-root a[href^="#"]').forEach(a => { const r = a.getAttribute('href').slice(1); a.dataset.r = r; a.setAttribute('href', pathOf(r)); });
}
if (PATHS) document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[data-r]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
  e.preventDefault(); go(a.dataset.r);
});
const appOf = r => r.startsWith('kund') ? 'kund' : r.startsWith('joxare') ? 'joxare' : r === 'admin' ? 'admin' : 'portal';

function setHTML(el, html) { if (window.jxMini && html.indexOf('class="empty"') > -1) html = html.replace(/<div class="empty">/g, () => '<div class="empty"><div class="jx-emptyfig">' + jxMini() + '</div>'); if (el._html === html) return false; el._html = html; el.innerHTML = html; try { initOsm(el); } catch (e) {} return true; }
function draw() {
  const r = route(); const app = appOf(r); const root = $('#app');
  root.dataset.app = app; root.dataset.mode = mode(app);
  const ovr = $('#overlay-root'); ovr.dataset.app = app; ovr.dataset.mode = mode(app);
  if (['faq', 'villkor', 'integritet'].includes(r)) { root.dataset.app = 'portal'; setHTML(root, infoPage(r)); return; }
  if (app === 'portal') {
    // ingen startsida: man hamnar automatiskt efter roll (joxarprofil → joxare, annars kund)
    if (!S.ready) { setHTML(root, `<div class="shell"><main class="page">${S.noDb ? `<div class="empty">${noDbMsg()}</div>` : jxLoading()}</main></div>`); return; }
    // Startsida: väljer kund eller joxare. Har man bara en profil går man direkt dit.
    const hasK = !!S.d.customers[S.uid], hasJ = !!S.d.workers[S.uid];
    if (hasK !== hasJ) { const to = hasJ ? 'joxare' : 'kund'; setTimeout(() => { if (!route()) go(to, true); }, 0); return; }
    setHTML(root, startPage()); return;
  }
  if (!S.ready) { setHTML(root, `<div class="shell"><main class="page">${S.noDb ? `<div class="empty">${noDbMsg()}</div>` : jxLoading(S.slow ? 'Det tar lite längre tid än vanligt. Sidan försöker igen av sig själv.' : '')}</main></div>`); return; }
  if (app === 'admin') { setHTML(root, adminView()); return; }
  const prof = app === 'kund' ? S.d.customers[S.uid] : S.d.workers[S.uid];
  if (r.endsWith('-login') || !prof || !sess(app)) { setHTML(root, loginView(app, prof)); return; }
  if (S.d.blocks[S.uid]?.blocked) { setHTML(root, shell(app, `<div class="note bad">Ditt konto är spärrat. Kontakta kundtjänst: ${esc(SUPPORT_EMAIL)}</div>`, '')); return; }
  setHTML(root, app === 'kund' ? kundView(r) : joxareView(r));
}
function noDbMsg() { if (HOSTED) return 'Kunde inte ansluta till Joxats server. Kontrollera internet och ladda om sidan.'; return 'Appen behöver en inloggad claude.ai-användare med åtkomst till den här sidan för att kunna spara data. Öppna den inloggad, eller be ägaren dela den med dig som Contributor.'; }

// Joxat logo: the j that "rycker in" (orange app icon)
const LOGO_SVG = '<svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="jxg" cx="30%" cy="18%" r="95%"><stop offset="0" stop-color="#FFC27A"/><stop offset=".45" stop-color="#F5821F"/><stop offset="1" stop-color="#B9460C"/></radialGradient><linearGradient id="jxs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="120" height="120" rx="28" fill="url(#jxg)"/><path d="M12 30 Q12 9 33 9 H87 Q108 9 108 30 V46 Q60 30 12 50 Z" fill="url(#jxs)" opacity=".5"/><g transform="translate(6 0) skewX(-8)"><path d="M26 56 H40 M20 68 H35" stroke="#fff" stroke-opacity=".7" stroke-width="6" stroke-linecap="round"/><circle cx="68" cy="30" r="9.5" fill="#fff"/><path d="M66 48 V78 Q66 94 50 94 Q42 94 37 89" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
const logo = (cls = '') => `<span class="jxlogo ${cls}">${LOGO_SVG}</span>`;
function heroTitle(app) { const me = app === 'kund' ? S.d.customers[S.uid] : S.d.workers[S.uid]; const n = me && me.firstName ? `Hej ${esc(me.firstName)}!<br>` : ''; return n + (app === 'kund' ? 'Vad behöver du hjälp med?' : 'Redo att hjälpa till?'); }
function shell(app, body, active, key) {
  const tabs = app === 'kund'
    ? [['kund', 'Tjänster', I.grid], ['kund-workers', 'Joxare', I.people], ['kund-new', '', I.plus, 1], ['kund-schema', 'Schema', I.cal], ['kund-settings', 'Mer', I.cog]]
    : [['joxare', 'Radar', I.radar], ['joxare-schema', 'Schema', I.cal], ['joxare-wallet', 'Plånbok', I.wallet], ['joxare-profile', 'Profil', I.user], ['joxare-settings', 'Mer', I.cog]];
  const n = unread(app);
  const focus = active === 'kund-new' && S.ui.nl && S.ui.nl.tpl && S.ui.nl.step !== 1;
  return `<div class="shell${focus ? ' focus' : ''}">${window.jxStrip ? jxStrip() : ''}
  <header class="topbar"><a class="brand" href="#" style="text-decoration:none">${logo()}Joxat <small>${app === 'kund' ? 'Kund' : 'Joxare'}</small></a>
  <button class="iconbtn" data-act="ov" data-type="notifs" aria-label="Notiser${n ? ', ' + n + ' olästa' : ''}">${I.bell}${n ? `<span class="badge">${n}</span>` : ''}</button></header>
  <main class="page">${(key || active) === app && (app === 'kund' ? S.d.customers[S.uid] : S.d.workers[S.uid]) ? attnBox(app) : ''}${window.jxHero && (key || active) === app ? `<div class="hero-wrap home">${jxHero(key || active, heroTitle(app))}</div>` : ''}${body}</main>
  <nav class="bottomnav" aria-label="Huvudmeny">${tabs.map(t => t[3]
    ? `<a href="#${t[0]}" data-act="plusnew" aria-label="Skapa annons"><span class="plus">${t[2]}</span></a>`
    : `<a href="#${t[0]}" ${active === t[0] ? 'aria-current="page"' : ''}>${t[2]}${t[1]}${t[0] === 'joxare-schema' && S.d.workers[S.uid] && myActive().length ? `<span class="badge nb" aria-label="${myActive().length} aktiva jobb">${myActive().length}</span>` : ''}</a>`).join('')}</nav></div>`;
}

/* ---------- startsida: minimalistisk, två val ---------- */
function startPage() {
  const P = (k, c) => window.jxPerson ? jxPerson(k, c) : '';
  const slides = [
    ['Hjälp i vardagen, nära dig', 'Trädgård, snöskottning, städning och mycket mer – från unga i Växjö.', ['tradgard', 'sno', 'djur']],
    ['Tjäna pengar vid sidan av plugget', 'Gå online när det passar och välj jobb nära dig.', ['bara', 'joxare', 'teknik']],
    ['Tryggt för alla', 'Alla har profilbild, och joxare kontrolleras med ID innan de får jobba.', ['kund', 'joxare-profile', 'admin']]
  ];
  return `<main class="st2"><div class="st2-bg" aria-hidden="true"><i></i><i></i><i></i></div>
  <header class="st2-top"><span class="st2-brand">${logo('lg')}<span>joxat</span></span><a class="st2-help" href="#faq">Vanliga frågor</a></header>
  <section class="st2-stage" aria-roledescription="bildspel" aria-label="Om Joxat">
   ${slides.map(([t, sub, figs], i) => `<div class="st2-slide${i ? '' : ' on'}" aria-hidden="${i ? 'true' : 'false'}">
     <div class="st2-copy"><h2>${t}</h2><p>${sub}</p></div>
     <div class="st2-crowd">${figs.map((f, j) => `<span class="st2-p p${j}">${P(f)}</span>`).join('')}</div></div>`).join('')}
   <div class="st2-dots" role="tablist">${slides.map((s, i) => `<button type="button" role="tab" data-st2="${i}" aria-label="Bild ${i + 1} av ${slides.length}" aria-selected="${i ? 'false' : 'true'}"></button>`).join('')}</div>
  </section>
  <section class="st2-sheet">
   <h1>Vad för dig till Joxat?</h1>
   <a class="st2-card j" href="#joxare"><span class="st2-ic">${P('joxare')}</span><span class="st2-t"><strong>Jag söker jobb</strong><span>Tjäna pengar på jobb nära dig, vid sidan av plugget.</span></span><span class="st2-go" aria-hidden="true">${I.back.replace('M15 18l-6-6 6-6', 'M9 6l6 6-6 6')}</span></a>
   <a class="st2-card k" href="#kund"><span class="st2-ic">${P('kund')}</span><span class="st2-t"><strong>Jag söker hjälp</strong><span>Få hjälp med vardagen av unga i Växjö.</span></span><span class="st2-go" aria-hidden="true">${I.back.replace('M15 18l-6-6 6-6', 'M9 6l6 6-6 6')}</span></a>
   <p class="st2-foot">Du kan byta när du vill · <a href="#villkor">Villkor</a> · <a href="#integritet">Integritet</a></p>
  </section></main>`;
}
/* bildspelet på startsidan: byter bild själv, går att svepa och trycka på prickarna */
(function st2() {
  let i = 0, x0 = null, t = null; const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const show = n => { const st = document.querySelector('.st2-stage'); if (!st) return; const sl = st.querySelectorAll('.st2-slide'); i = (n + sl.length) % sl.length;
    sl.forEach((s, j) => { s.classList.toggle('on', j === i); s.setAttribute('aria-hidden', j === i ? 'false' : 'true'); });
    st.querySelectorAll('[data-st2]').forEach((d, j) => d.setAttribute('aria-selected', j === i ? 'true' : 'false')); };
  const tick = () => { clearTimeout(t); t = setTimeout(() => { if (!document.hidden && !reduce.matches && document.querySelector('.st2-stage')) show(i + 1); tick(); }, 4800); };
  document.addEventListener('click', e => { const d = e.target.closest('[data-st2]'); if (d) { show(+d.dataset.st2); tick(); } });
  document.addEventListener('pointerdown', e => { if (e.target.closest('.st2-stage')) x0 = e.clientX; });
  document.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) { show(i + (dx < 0 ? 1 : -1)); tick(); } });
  tick();
})();
/* ---------- portal & info ---------- */
function portal() {
  return `<div class="portal"><div class="hero">
  <div class="row">${logo('lg')}<strong style="font-size:18px">Joxat Sweden</strong><span class="pill">Växjö</span></div>
  <h1 class="title">Små sysslor, snabb hjälp.<br>Från unga i Växjö.</h1>
  <p class="mute" style="max-width:56ch;font-size:17px">Joxat kopplar ihop familjer och äldre som behöver en hand med vardagen med gymnasieelever och universitetsstudenter i Växjö med omnejd som vill jobba extra vid sidan av plugget.</p></div>
  <div class="doors">
   <a class="door k" href="#kund"><div><p class="mute small">För familjer & äldre</p><h2>Kund</h2><p class="mute" style="margin-top:6px">Lägg upp en syssla och välj bland de som vill hjälpa till.</p></div>
    <span class="go">Till kundappen ${I.back.replace('M15 18l-6-6 6-6', 'M9 6l6 6-6 6')}</span>
    <svg class="art" viewBox="0 0 100 100" aria-hidden="true"><rect x="22" y="40" width="56" height="44" rx="6" fill="#ffe9da"/><path d="M16 46 50 18l34 28" fill="none" stroke="#e8630a" stroke-width="6" stroke-linejoin="round"/><rect x="42" y="58" width="16" height="26" rx="3" fill="#e8630a"/></svg></a>
   <a class="door r" href="#joxare"><div><p style="opacity:.85" class="small">För elever och studenter</p><h2>Joxare</h2><p style="opacity:.9;margin-top:6px">Gå online när det passar, svep bland jobb nära dig.</p></div>
    <span class="go">Till joxarappen ${I.back.replace('M15 18l-6-6 6-6', 'M9 6l6 6-6 6')}</span>
    <svg class="art" viewBox="0 0 100 100" aria-hidden="true"><circle cx="55" cy="55" r="34" fill="none" stroke="rgb(255 255 255/.35)" stroke-width="5"/><circle cx="55" cy="55" r="18" fill="none" stroke="rgb(255 255 255/.55)" stroke-width="5"/><path d="M55 55 78 32" stroke="#ffc94d" stroke-width="6" stroke-linecap="round"/><circle cx="55" cy="55" r="6" fill="#fff"/></svg></a>
  </div>
  <div class="foot"><a href="#faq">Vanliga frågor</a><a href="#villkor">Villkor</a><a href="#integritet">Integritet</a><a href="#admin">Admin</a><span>Kundtjänst: ${esc(SUPPORT_EMAIL)}</span></div></div>`;
}
const INFO = {
  faq: ['Vanliga frågor', `<h2>Hur funkar det?</h2><p>Kunden lägger upp en syssla. Joxare som är online ser den i sin radar och visar intresse. Kunden väljer bland de intresserade, och joxaren får den exakta adressen först när den blivit vald.</p>
  <h2>Vem är joxarna?</h2><p>Gymnasieelever och studenter på Linnéuniversitetet, i Växjö och närliggande orter i Kronobergs län. Joxat är alltid ett extrajobb vid sidan av studierna – aldrig ett heltidsjobb. Joxare kan inte gå online under schemalagd skoltid.</p>
  <h2>Så går ett jobb till</h2><p>1) När joxaren kommer fram visar kunden sin fyrsiffriga kod och joxaren matar in den. 2) Kunden väljer vem som tar bilder: båda eller bara joxaren. Bilder före och efter tas alltid. 3) Kameran öppnas för före-bild – bilden syns bara för den som tog den. 4) Joxaren aktiverar livekartan och startar jobbet. 5) När joxaren trycker Avsluta jobb svarar kunden JA eller NEJ. 6) Vid JA tas efter-bilder, sedan är jobbet klart.</p>
  <h2>Vad kostar det och hur betalar jag?</h2><p>Joxarens timpris visas på profilen och stiger med erfarenhet och betyg. Du kan boka en fast tid (till exempel för en flytt) – då betalar du för hela den bokade tiden och joxaren arbetar bara den tiden. Eller så beskriver du ett jobb och gissar ungefär hur lång tid det tar – då betalar du för tiden joxaren faktiskt arbetar, aldrig mindre än 1 timme, och priset stiger medan jobbet pågår. Du betalar med Swish till Joxat med bokningens referens. Joxat behåller 15 % i avgift och 85 % blir joxarens krediter när jobbet är klart. Joxaren tar ut sina krediter via Swish. Kortbetalning finns inte ännu.</p>
  <h2>RUT-avdrag</h2><p>Vissa hushållsnära tjänster kan ge rätt till RUT-avdrag enligt Skatteverkets regler. Joxat hanterar inte RUT i bokningen – läs mer hos Skatteverket.</p>
  <h2>Försäkring</h2><p>Det finns ingen UF-försäkring. Kunden förlitar sig på sin egen hemförsäkring, och joxaren godkänner ett digitalt avtal med villkor och ansvarsfriskrivning vid registreringen.</p>
  <h2>Kontakt</h2><p>Hjälp med en bokning eller appen: ${esc(SUPPORT_EMAIL)}. Samarbeten och företag: ${esc(CONTACT_EMAIL)}. Allmänna frågor och press: ${esc(INFO_EMAIL)}.</p>`],
  villkor: ['Villkor', `<p class="mute small">Senast uppdaterad 7 december 2026.</p>
  <h2>1. Vad Joxat är</h2><p>Joxat Sweden är en förmedlingstjänst som sätter kunder i kontakt med joxare, det vill säga gymnasieelever och studenter i Växjö och Kronobergs län. Uppdragen gäller enkla vardagssysslor, inte yrkesmässiga tjänster. Joxare utför uppdrag som extrajobb vid sidan av studierna. Genom att använda tjänsten godkänner du dessa villkor.</p>
  <h2>2. Konto och verifiering</h2><ul><li>Du ska ge riktiga uppgifter och hålla dem aktuella. Du ansvarar för din inloggning.</li><li>Joxare granskas av Joxat innan de syns: legitimation (ID), skola och CV. Verifieringen görs av vår partner Didit. Kunder verifieras inte med ID.</li><li>Vi kan stänga av konton som bryter mot villkoren eller missbrukar tjänsten.</li></ul>
  <h2>3. Så går ett jobb till</h2><ul><li>Kunden lägger upp jobbet och väljer bland joxare som visat intresse. Adressen visas för joxaren först när kunden har valt hen.</li><li>När joxaren kommer fram visar kunden sin fyrsiffriga kod och joxaren matar in den. Jobbet startar först när koden stämmer.</li><li>Bilder tas före och efter jobbet enligt det bildval kunden gör. Bilderna är privata för den som tog dem.</li><li>Joxaren delar sin position under ett pågående jobb. Delningen stängs av när jobbet är klart.</li></ul>
  <h2>4. Pris och betalning</h2><ul><li>Joxarens timpris visas på profilen. Kunden väljer vid bokningen mellan <strong>fast bokad tid</strong>, där kunden betalar för hela den bokade tiden och joxaren arbetar bara den tiden, och <strong>verklig tid</strong>, där kunden anger en uppskattning men betalar för den tid joxaren faktiskt arbetar. Lägsta debiterade tid är 1 timme. Efter första timmen räknas priset per minut.</li><li>Vid verklig tid är priset som visas innan jobbet bara en uppskattning. Slutpriset visas för kunden innan kunden godkänner avslut.</li><li>Kunden betalar till Joxat via Swish med bokningens referens. En betalning räknas först när Joxat har bekräftat att pengarna har kommit in.</li><li>Joxat tar 15 % i avgift. De återstående 85 % krediteras joxaren när jobbet är godkänt och klart.</li><li>Priserna anges i svenska kronor. Joxat hanterar inte RUT-avdrag i bokningen.</li></ul>
  <h2>5. Avbokning och reklamation</h2><ul><li>Direktjobb kan avbokas under ett kort ångerfönster. Avbokning nära en schemalagd tid kräver en orsak, och upprepade sena avbokningar kan leda till varning eller avstängning.</li><li>Uteblivna joxare eller kunder kan rapporteras i appen. Återbetalning vid avbokning eller fel hanteras av kundtjänst.</li><li>Har du synpunkter på ett jobb kan du rapportera ett problem i appen eller kontakta kundtjänst.</li></ul>
  <h2>6. Ansvar och försäkring</h2><ul><li>Joxat förmedlar kontakten och är inte arbetsgivare åt joxarna. Uppdraget är en överenskommelse mellan kunden och joxaren.</li><li>Det finns ingen UF-försäkring. Kunden förlitar sig på sin egen hemförsäkring, och joxaren godkänner ett digitalt avtal med ansvarsfriskrivning vid registreringen.</li><li>Joxat ansvarar inte för skador som uppstår under jobb i den utsträckning lagen tillåter, men begränsar inte ansvar som enligt lag inte kan begränsas.</li></ul>
  <h2>7. Regler för alla</h2><p>Du får inte använda tjänsten för olagliga eller farliga uppdrag, trakassera andra, lämna falska uppgifter eller kringgå betalningen via Joxat.</p>
  <h2>8. Ändringar och tvister</h2><p>Vi kan ändra villkoren. Vid större ändringar meddelar vi i appen. Svensk lag gäller. Konsumenter kan vända sig till Allmänna reklamationsnämnden (ARN) vid tvist.</p>
  <p>Kundtjänst och hjälp med bokningar: ${esc(SUPPORT_EMAIL)}<br>Samarbeten, företag och övriga frågor: ${esc(CONTACT_EMAIL)}</p>`],
  integritet: ['Integritet', `<p class="mute small">Senast uppdaterad 7 december 2026.</p>
  <p>Joxat Sweden är personuppgiftsansvarig för uppgifterna i appen. Vi sparar bara det som behövs för att tjänsten ska fungera.</p>
  <h2>Vad vi sparar och varför</h2><ul><li><strong>Konto:</strong> namn, e-post, telefon och sparade adresser, för att kunna boka och kontakta dig.</li><li><strong>Joxare:</strong> profilbild, skola, bio, studieprogram (om du valt att visa det), CV, personnummer och verifieringsresultat, för att kunna granska och godkänna joxare.</li><li><strong>Legitimation:</strong> kontrollen görs av Didit. Du fotar ditt ID och tar en selfie hos Didit. Joxat sparar resultatet av kontrollen.</li><li><strong>Bokningar:</strong> annonser, chattmeddelanden, bilder före och efter jobbet, omdömen och betalningsuppgifter.</li><li><strong>Plats:</strong> joxarens position delas bara under ett pågående jobb och stängs av när jobbet är klart. Kundens plats delas bara om kunden väljer det.</li></ul>
  <h2>Vem ser vad</h2><ul><li><strong>Synligt för inloggade användare:</strong> förnamn och initial, profilbild, skola, bio, studieprogram (om du valt att visa det), CV och omdömen.</li><li><strong>Privat (bara du och administratörer):</strong> personnummer, e-post, telefon och sparade adresser.</li><li><strong>Bara för dig:</strong> dina säkerhetskoder och bilder som du själv tagit.</li><li>Adressen till ett jobb visas för joxaren först när kunden har valt hen.</li></ul>
  <h2>Kartan</h2><p>Kartan använder kartbilder från OpenStreetMap. När en karta visas hämtar din enhet kartbilder från OpenStreetMaps servrar, som då kan se din IP-adress och vilket område du tittar på.</p>
  <h2>Tjänster vi använder</h2><p>Vi använder leverantörer för att driva appen: Supabase (databas och inloggning), Cloudflare (drift av webbplatsen), Didit (legitimationskontroll) och Resend (e-post). De behandlar uppgifter åt oss och får inte använda dem för egna syften.</p>
  <h2>Hur länge vi sparar</h2><p>Vi sparar uppgifterna så länge du har ett konto. Om du ber oss radera kontot tar vi bort dina uppgifter. Uppgifter om betalningar sparas längre om lagen kräver det, till exempel enligt bokföringslagen.</p>
  <h2>Dina rättigheter</h2><p>Du har rätt att få veta vilka uppgifter vi har om dig, få fel rättade, få uppgifter raderade, invända mot behandling och få ut dina uppgifter. Under Inställningar kan du skicka en begäran om att ta bort kontot. Du kan också mejla oss. Du har rätt att klaga hos Integritetsskyddsmyndigheten (IMY).</p>
  <p>Frågor om dina personuppgifter eller begäran om radering: ${esc(CONTACT_EMAIL)}<br>Hjälp med appen: ${esc(SUPPORT_EMAIL)}</p>`]
};
function infoPage(r) { const [t, b] = INFO[r]; return `<div class="shell"><header class="topbar"><button class="iconbtn" data-act="back" aria-label="Tillbaka">${I.back}</button><span class="brand">${t}</span></header><main class="page prose">${b}</main></div>`; }

/* ---------- login / registration ---------- */
function loginView(app, prof) {
  const k = app === 'kund'; const role = k ? 'kund' : 'joxare';
  const mode = HOSTED ? 'register' : (S.ui.auth || {})[app] || 'login';
  const pwFields = (auto) => HOSTED ? '' : `<div class="grid2"><label class="f">Lösenord<input class="i" name="pw" type="password" autocomplete="${auto}" required aria-describedby="pwhint"></label><label class="f">Bekräfta lösenord<input class="i" name="pw2" type="password" autocomplete="${auto}" required></label></div><p id="pwhint" class="mute small" style="margin-top:-4px">Minst 8 tecken med både bokstav och siffra.</p>`;
  let body;
  if (!S.uid) body = `<div class="note warn">${noDbMsg()}</div>`;
  else if (mode === 'forgot') body = `<form class="jxa-form" data-form="setPw" data-app="${app}" novalidate>
    ${prof ? `<p class="safe small"><span class="safe-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg></span> Du är redan identifierad via ditt claude.ai-konto, så du kan välja ett nytt lösenord direkt – ingen länk behövs.</p>
    <label class="f">E-post<input class="i" name="email" type="email" autocomplete="email" placeholder="namn@epost.se" value="${esc((k ? S.cpriv : S.idcheck)?.email || S.ui.lastEmail || '')}" required></label>
    <label class="f">Nytt lösenord<input class="i" name="pw" type="password" autocomplete="new-password" required aria-describedby="pwhint"></label>
    <label class="f">Bekräfta lösenord<input class="i" name="pw2" type="password" autocomplete="new-password" required></label>
    <p id="pwhint" class="mute small">Minst 8 tecken med både bokstav och siffra.</p>
    <p class="err" role="alert" data-err></p><button class="btn pri big">Spara och logga in</button>`
    : `<p class="note">Det finns inget ${role}konto kopplat till ditt claude.ai-konto ännu.</p><button type="button" class="btn pri big" data-act="authmode" data-app="${app}" data-v="register">Skapa konto</button>`}
    <button type="button" class="linkbtn jxa-forgot" data-act="authmode" data-app="${app}" data-v="login">Tillbaka till inloggning</button></form>`;
  else if (mode === 'register') body = (k ? `<form class="jxa-form" data-form="regKund" novalidate>
    <div class="grid2"><label class="f">Förnamn<input class="i" name="firstName" autocomplete="given-name" required></label><label class="f">Efternamn<input class="i" name="lastName" autocomplete="family-name" required></label></div>
    ${ortSelect('', 'Ort')}
    <label class="f">Gatuadress<input class="i" name="address" autocomplete="street-address" placeholder="Gatan 1" required></label>
    <div class="grid2"><label class="f">E-post<input class="i" name="email" type="email" autocomplete="email" required${HOSTED ? ` value="${esc(HOSTED.email)}" readonly` : ''}></label><label class="f">Telefon<input class="i" name="phone" type="tel" autocomplete="tel" placeholder="070-123 45 67" required></label></div>
    ${pwFields('new-password')}
    <label class="f">Profilbild <span class="hint">Obligatorisk. JPG/PNG, max 10 MB</span><input class="i" name="photo" type="file" accept="image/png,image/jpeg,image/webp" required></label>
    ${trustNote()}
    <label class="check"><input type="checkbox" name="terms"> <span>Jag godkänner <a href="#villkor">villkoren</a> och har läst <a href="#integritet">integritetsinformationen</a>.</span></label>
    <p class="err" role="alert" data-err></p>
    <button class="btn pri big">Skapa konto</button></form>`
    : `<form class="jxa-form" data-form="regJoxare" novalidate>
    <div class="note small">Tar 3 minuter. Ha ett foto och ditt CV (PDF) redo.</div>
    <div class="grid2"><label class="f">Förnamn<input class="i" name="firstName" required></label><label class="f">Efternamn<input class="i" name="lastName" required></label></div>
    <label class="f">Personnummer <span class="hint">Privat. ÅÅÅÅMMDD-XXXX</span><input class="i" name="pnr" inputmode="numeric" required></label>
    ${schoolSelect('')}
    ${ortSelect('', 'Var bor du?')}
    <div class="grid2"><label class="f">E-post <span class="hint">Privat</span><input class="i" name="email" type="email" autocomplete="email" required${HOSTED ? ` value="${esc(HOSTED.email)}" readonly` : ''}></label><label class="f">Telefon <span class="hint">Privat</span><input class="i" name="phone" type="tel" required></label></div>
    ${pwFields('new-password')}
    <label class="f">Profilbild <span class="hint">Obligatorisk. JPG/PNG, max 10 MB</span><input class="i" name="photo" type="file" accept="image/png,image/jpeg,image/webp" required></label>
    ${trustNote()}
    <label class="f">CV <span class="hint">Obligatoriskt. PDF, max 10 MB</span><input class="i" name="cv" type="file" accept="application/pdf" required></label>
    <details class="morebox"><summary>Berätta mer om dig <span class="hint">Valfritt – kan fyllas i senare under Profil</span></summary><div class="stack" style="margin-top:10px">
    <label class="f">Kort bio<textarea class="i" name="bio" maxlength="400" placeholder="t.ex. Jag går andra året på Katedral och gillar att jobba i trädgården."></textarea></label>
    <label class="f">Studieprogram<input class="i" name="program"></label>
    <label class="switch"><span>Visa studieprogram på profilen</span><input type="checkbox" name="showProgram" checked></label></div></details>
    <label class="check"><input type="checkbox" name="terms"> <span>Jag godkänner det digitala avtalet om <a href="#villkor">villkor och ansvarsfriskrivning</a>. Jag förstår att det inte finns någon UF-försäkring.</span></label>
    ${!S.assets ? `<p class="note warn">Filuppladdning är inte tillgänglig för ditt konto på den här sidan. Be ägaren ge dig rollen Contributor.</p>` : ''}
    <p class="err" role="alert" data-err></p>
    <button class="btn pri big">Skapa joxarkonto</button></form>`)
    + (HOSTED ? `<p class="switchline">Inloggad som ${esc(HOSTED.email)} · <button class="linkbtn" data-act="logout" data-app="${app}">Logga ut</button></p>` : `<p class="switchline">Har du redan ett konto? <button class="linkbtn" data-act="authmode" data-app="${app}" data-v="login">Logga in</button></p>`);
  else body = `<form class="jxa-form" data-form="loginPw" data-app="${app}" novalidate>
    <label class="f">E-post<input class="i" name="email" type="email" autocomplete="email" required></label>
    <label class="f">Lösenord<input class="i" name="pw" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert" data-err></p>
    <button class="btn pri big">Logga in</button>
    <button type="button" class="linkbtn jxa-forgot" data-act="authmode" data-app="${app}" data-v="forgot">Glömt lösenord?</button></form>
    <div class="newacc jxa-new"><span>Ny på Joxat?</span><button class="linkbtn" data-act="authmode" data-app="${app}" data-v="register">Skapa konto</button></div>`;
  const heading = mode === 'register' ? (k ? 'Skapa kundkonto' : 'Skapa joxarkonto') : mode === 'forgot' ? (S.ui.needPw ? 'Välj ett lösenord' : 'Glömt lösenord') : (k ? 'Logga in som kund' : 'Logga in som joxare');
  const sub = HOSTED ? `Du är inloggad. Fyll i uppgifterna nedan för att börja använda Joxat som ${k ? 'kund' : 'joxare'}.` : mode === 'register' ? 'Det tar en minut.' : mode === 'forgot' ? (S.ui.needPw ? 'Ditt konto saknar lösenord. Välj ett så kan du logga in.' : 'Ingen fara! Välj ett nytt lösenord nedan.') : (k ? 'Få hjälp med vardagen av unga i Växjö.' : 'Jobba extra vid sidan av plugget.');
  return `<div class="shell jx-login jxa"><main class="page jxa-main">
  ${mode === 'login' || HOSTED ? `<a class="jxa-back" href="#" aria-label="Tillbaka">${I.back}</a>` : `<button class="jxa-back" type="button" data-act="authmode" data-app="${app}" data-v="login" aria-label="Tillbaka till inloggning">${I.back}</button>`}
  <div class="jxa-head"><h1>${heading}</h1>${sub ? `<p class="mute">${sub}</p>` : ''}</div>
  ${body}
  <p class="switchline">${k ? 'Student och vill jobba extra? <a href="#joxare">Bli joxare</a>' : 'Söker du hjälp hemma? <a href="#kund">Gå till kundsidan</a>'}</p>
  <p class="mute small" style="text-align:center">${HOSTED ? 'Kund- och joxarprofilen hör till samma Joxat-konto.' : 'Kund- och joxarkonto registreras och loggas in var för sig, även med samma e-post. Kontot är kopplat till ditt claude.ai-konto.'}</p></main></div>`;
}
const validPw = p => p.length >= 8 && /[A-Za-zÅÄÖåäö]/.test(p) && /\d/.test(p);
async function pwHash(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function newCreds(email, pw) { if (HOSTED) return { email: HOSTED.email }; const salt = nid() + nid(); return { email: email.trim().toLowerCase(), pwSalt: salt, pwHash: await pwHash(pw, salt) }; }
function pwErr(v) { if (HOSTED) return ''; if (!validPw(v.pw || '')) return 'Lösenordet måste vara minst 8 tecken och innehålla både bokstav och siffra.'; if (v.pw !== v.pw2) return 'Lösenorden matchar inte.'; return ''; }
const TRUST_PIC = 'Trygghet: alla på Joxat har en profilbild, både joxare och kunder, så du alltid vet vem du möter.';
const trustNote = () => `<p class="safe small"><span class="safe-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 4.4 3.4 8 8 9 4.6-1 8-4.6 8-9V6l-8-3z"/><path d="m9 12 2 2 4-4"/></svg></span> ${TRUST_PIC}</p>`;
function avatar(p, k, cls = '') { return p && p.photo ? `<img class="avatar ${cls}" src="${blob(p.photo)}" alt="">` : `<span class="avatar ${cls}" aria-hidden="true">${esc((p?.firstName || '?').slice(0, 1))}</span>`; }
function validPnr(v) {
  const s = v.replace(/[-+\s]/g, ''); if (!/^(\d{10}|\d{12})$/.test(s)) return false;
  const t = s.length === 12 ? s.slice(2) : s; const y = s.length === 12 ? +s.slice(0, 4) : null;
  const mm = +t.slice(2, 4), dd = +t.slice(4, 6); if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return false;
  if (y && (y < 1900 || y > new Date().getFullYear())) return false;
  let sum = 0; for (let i = 0; i < 10; i++) { let n = +t[i] * (i % 2 ? 1 : 2); sum += n > 9 ? n - 9 : n; } return sum % 10 === 0;
}
const validPhone = v => /^(\+46|0)[\d\s-]{7,13}$/.test(v.trim());
const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/* =====================================================================
   KUND
   ===================================================================== */
function kundView(r) {
  if (r === 'kund-workers') return shell('kund', kWorkers(), r);
  if (r === 'kund-new') return shell('kund', kNew(), r);
  if (r.startsWith('kund-svc/')) { const cid = decodeURIComponent(r.slice(9)); return shell('kund', kSvc(cid), 'kund', cid); }
  if (r === 'kund-bookings' || r === 'kund-schema') return shell('kund', kSchema(), 'kund-schema');
  if (r === 'kund-settings') return shell('kund', collapseCards(kSettings()), r);
  return shell('kund', kHome(), 'kund');
}
const myListings = () => S.listings.filter(x => x.customerId === S.uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
function lateWarn(uid) { const n = events(uid, 'cancel'); return n >= 2 ? `<div class="note warn">Du har ${n} sena avbokningar. Upprepade sena avbokningar kan leda till att kontot spärras.</div>` : ''; }
// Förslag efter säsong: vinter = snö först, sommar = trädgård först
const POPULAR = () => { const m = new Date().getMonth(); const winter = m >= 10 || m <= 2; return (winter ? [['sno', 'Skotta snö']] : [['tradgard', 'Klippa gräs']]).concat([['arenden', 'Handla mat'], ['arenden', 'Hämta paket'], ['teknik', 'Hjälp med mobilen'], ['djur', 'Rasta hund'], ['bara', 'Bära möbler'], ['stad', 'Dammsuga & torka']]); };
const HOW_STEPS = [['Lägg upp sysslan', 'Välj tjänst, tid och ungefär hur lång tid det tar.'], ['Joxare visar intresse', 'Granskade elever och studenter i Kronoberg som är online ser jobbet.'], ['Välj och chatta', 'Jämför profiler och betyg. Fast tid betalas som bokat, annars betalar du för verklig arbetstid (minst 1 timme).'], ['Koder vid dörren', 'Du visar din fyrsiffriga kod när joxaren kommer.'], ['Godkänn och betala', 'Godkänn jobbet, swisha till Joxat och lämna ett betyg.']];
const TRUST_MINI = [['🪪', 'Granskade joxare'], ['🔢', 'Kod vid ankomst'], ['🔒', 'Rättvist pris'], ['⭐', 'Betyg åt båda håll']];
const TRUST = [['🪪', 'Granskade joxare', 'Joxat kontrollerar ID, skola och CV innan en joxare får synas.'], ['🔢', 'Koder vid ankomst', 'Jobbet startar först när joxaren har matat in din kod.'], ['🔒', 'Rättvist pris', 'Bokad tid betalas som bokat. Annars betalar du bara för tiden jobbet faktiskt tar, minst 1 timme.'], ['⭐', 'Betyg åt båda håll', 'Kund och joxare betygsätter varandra efter varje jobb.']];
/* ---------- "Att göra": det viktiga överst, så att det fångar blicken ---------- */
const ATTN_IC = {
  wait: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  pay: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h3"/></svg>',
  people: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.3.2 3.9 1.8 4.5 4.8"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L5 13h6l-1 8 8-10h-6l1-8z"/></svg>',
  key: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  tag: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>'
};
function attnItems(app) {
  if (window.__attnDemo) return window.__attnDemo;
  const out = []; const jobName = x => esc(x.tpl || catOf(x.cat).name);
  const open = (type, id) => `data-act="ov" data-type="${type}" data-id="${esc(id)}"`;
  if (app === 'kund') {
    { const m = kundMissing(); if (m.length) out.push({ p: -1, ic: 'check', t: 'Gör klart din profil', s: `Lägg till ${m.map(k => NEED_LABEL[k].toLowerCase()).join(' och ')} innan du bokar.`, b: 'Fixa', a: 'data-act="needgo" data-acc="Profilbild"' }); }
    for (const x of myListings()) {
      if (x.status === 'awaiting') out.push({ p: 0, ic: 'check', t: 'Är jobbet klart?', s: `Joxaren har avslutat ${jobName(x)}. Svara JA eller NEJ.`, b: 'Svara nu', a: open('job', x.id) });
      else if (x.status === 'arrived') out.push({ p: 0, ic: 'key', t: 'Joxaren är framme', s: `Visa din fyrsiffriga kod för ${jobName(x)}.`, b: 'Visa koden', a: open('job', x.id) });
      else if (x.status === 'done' && x.pay && !paidOf(x.id) && !(S.myReports || {})[x.id]) out.push({ p: 1, ic: 'pay', t: `Betala ${kr(x.pay.price)}`, s: `${jobName(x)} är klart. Swisha till Joxat.`, b: 'Betala', a: open('job', x.id) });
      else if (x.status === 'open' && activeInts(x).length) { const n = activeInts(x).length; out.push({ p: 2, ic: 'people', t: `${n} vill hjälpa dig`, s: `Välj vem som ska göra ${jobName(x)}.`, b: 'Välj joxare', a: open('job', x.id) }); }
      else if (x.status === 'open' && !activeInts(x).length && ((x.when === 'now' && now() - (x.startAt || now()) > 2 * 3600e3) || (x.when === 'scheduled' && x.startAt < now()))) out.push({ p: 3, ic: 'wait', t: x.when === 'scheduled' ? 'Tiden har passerat' : 'Ingen har svarat än', s: x.when === 'scheduled' ? `Ingen tog ${jobName(x)} i tid. Ändra dag och tid eller ta bort annonsen.` : (now() - (x.startAt || now()) > NOW_TTL ? `${jobName(x)} visas inte längre för joxare eftersom ingen svarat på 6 timmar. Ändra annonsen för att lägga upp den igen.` : `${jobName(x)} har inte fått något intresse. Prova en annan tid eller ändra beskrivningen.`), b: 'Ändra', a: open('job', x.id) });
    }
    for (const x of S.treqs.filter(r => r.customerId === S.uid)) {
      const t = teamById(x.tid) || { name: 'Teamet' };
      if (x.status === 'offered' && x.offer) out.push({ p: 2, ic: 'tag', t: `Prisförslag ${kr(x.offer.price)}`, s: `${esc(t.name)} har svarat på din förfrågan.`, b: 'Svara', a: open('treq', x.id) });
      else if (x.status === 'accepted' && x.offer && !S.d.paid[x.id] && !(S.myReports || {})[x.id]) out.push({ p: 1, ic: 'pay', t: `Betala ${kr(x.offer.price)}`, s: `Överenskommet med ${esc(t.name)}. Swisha till Joxat.`, b: 'Betala', a: open('treq', x.id) });
    }
  } else {
    if (!workerOk(S.uid)) { const st = idState(S.uid); out.push({ p: -1, ic: 'check', t: st === 'pending' ? 'Vi granskar ditt ID' : st === 'ok' ? 'Vi kontrollerar din skola' : 'Verifiera dig för att börja jobba', s: st === 'pending' || st === 'ok' ? 'Du får besked här så fort det är klart.' : 'ID och skola måste vara verifierade innan du kan gå online.', b: st === 'pending' || st === 'ok' ? 'Visa' : 'Verifiera', a: 'href="#joxare-profile"' }); }
    const act = myActive(); if (act.length) out.push({ p: 0, ic: 'bolt', t: act.length === 1 ? 'Du har ett aktivt jobb' : `Du har ${act.length} aktiva jobb`, s: `${jobName(act[0])} · ${STATUS[act[0].status] || ''}`, b: 'Öppna', a: open('job', act[0].id) });
    for (const x of S.treqs.filter(r => r.leader === S.uid && r.status === 'open')) { const cu = S.d.customers[x.customerId]; out.push({ p: 1, ic: 'tag', t: 'Ny teamförfrågan', s: `${esc(pubName(cu))} väntar på ert prisförslag.`, b: 'Svara', a: open('treq', x.id) }); }
  }
  return out.sort((a, b) => a.p - b.p);
}
function attnBox(app) {
  const it = attnItems(app); if (!it.length) return '';
  const [f, ...rest] = it;
  return `<section class="attn" aria-label="Att göra"><div class="attn-main"><span class="attn-ic" aria-hidden="true">${ATTN_IC[f.ic]}</span><span class="grow"><span class="attn-k"><i class="attn-dot" aria-hidden="true"></i>Att göra${it.length > 1 ? ` · ${it.length}` : ''}</span><strong>${f.t}</strong><span class="attn-s">${f.s}</span></span>${f.a.startsWith('href') ? `<a class="btn attn-btn" ${f.a}>${f.b}</a>` : `<button class="btn attn-btn" ${f.a}>${f.b}</button>`}</div>
   ${rest.slice(0, 3).map(x => `<${x.a.startsWith('href') ? 'a' : 'button'} class="attn-row" ${x.a}><span class="attn-ic sm" aria-hidden="true">${ATTN_IC[x.ic]}</span><span class="grow"><strong>${x.t}</strong><span class="attn-s">${x.s}</span></span><span class="attn-go" aria-hidden="true">›</span></${x.a.startsWith('href') ? 'a' : 'button'}>`).join('')}</section>`;
}
function kHome() {
  const live = myListings().filter(isNowJob).sort((a, b) => (a.startAt || 0) - (b.startAt || 0));
  return `<div class="stack">
  ${live.length ? `<div class="sec"><h2>Pågående</h2><div class="stack">${live.map(listingCard).join('')}</div></div>` : ''}
  ${lateWarn(S.uid)}
  <div class="sec"><h2>Tjänster</h2><div class="grid2">${CATS.map(c => `<button class="cat" data-act="newcat" data-cat="${c.id}"><span class="em fig-em" aria-hidden="true">${fig(c.id, 54)}</span>${c.name}</button>`).join('')}</div></div>
  <div class="sec"><h2>Vanligt just nu</h2><div class="chips">${POPULAR().map(([c, t]) => `<button class="chip" data-act="svcpick" data-cat="${c}" data-tpl="${esc(t)}"><span aria-hidden="true">${tplEm(catOf(c), t)}</span>${esc(t)}</button>`).join('')}</div></div>
  <div class="trust mini"><h2>Tryggt med Joxat</h2><ul>${TRUST_MINI.map(([e, h]) => `<li><span class="em" aria-hidden="true">${e}</span><strong>${h}</strong></li>`).join('')}</ul></div>
  <a class="howlink" href="#faq">Så funkar Joxat <span aria-hidden="true">›</span></a></div>`;
}
function dayGroups(items) {
  const g = {}; for (const it of items) { const d = new Date(it.at); const k = d.toISOString().slice(0, 10); (g[k] = g[k] || []).push(it); }
  return Object.keys(g).sort().map(k => ({ k, label: new Date(k + 'T12:00').toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' }), items: g[k].sort((a, b) => a.at - b.at) }));
}
function calHTML(groups, empty) { return groups.length ? groups.map(g => `<div class="day"><h3 class="dayh">${esc(g.label)}</h3><div class="stack">${g.items.map(i => i.html).join('')}</div></div>`).join('') : `<div class="empty">${empty}</div>`; }
function kSvc(id) {
  const c = catOf(id);
  return `<div class="stack"><a class="btn sm" href="#kund" style="align-self:flex-start">${I.back} Tjänster</a><h1>${c.name}</h1>
  <p class="mute">${c.tpl.length ? 'Välj det som passar bäst. Hittar du inget – välj Övrigt och beskriv själv.' : 'Beskriv vad du behöver hjälp med.'}</p>
  <div class="grid2">${c.tpl.map(t => `<button class="cat" data-act="svcpick" data-cat="${c.id}" data-tpl="${esc(t)}"><span class="em" aria-hidden="true">${tplEm(c, t)}</span>${esc(t)}</button>`).join('')}
   <button class="cat other" data-act="svcpick" data-cat="${c.id}" data-tpl="" data-other="1"><span class="em" aria-hidden="true">✏️</span>Övrigt<span class="small mute">Beskriv själv</span></button></div></div>`;
}
function kSchema() {
  const t = S.ui.bookTab === 'hist' ? 'hist' : 'now'; const mine = myListings();
  const up = mine.filter(x => !isNowJob(x) && ['open', 'booked'].includes(x.status));
  const body = t === 'now' ? calHTML(dayGroups(up.map(x => ({ at: x.startAt, html: listingCard(x) }))), 'Inga kommande bokningar. Schemalägg ett jobb med plusknappen.')
    : (() => { const h = mine.filter(x => ['done', 'cancelled'].includes(x.status)); return h.length ? h.map(listingCard).join('') : '<div class="empty">Ingen historik än.</div>'; })();
  return `<div class="stack"><h1>Schema</h1><div class="seg" role="group"><button data-act="booktab" data-v="now" aria-pressed="${t === 'now'}">Kommande</button><button data-act="booktab" data-v="hist" aria-pressed="${t === 'hist'}">Historik</button></div>${body}</div>`;
}
const hms = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return [t / 3600, (t % 3600) / 60, t % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
const STEPS = ['Bokad', 'På väg', 'På plats', 'Pågår', 'Klart'];
const stepOf = st => ({ booked: 0, onway: 1, arrived: 2, verified: 2, started: 3, awaiting: 3, after: 3, approved: 4, done: 4 })[st] ?? -1;
const activeInts = x => S.interests.filter(i => i.listingId === x.id && ['interested', 'waitlist'].includes(i.state));
function stepper(x) { const n = stepOf(x.status); if (n < 0) return '';
  return `<div class="stepper" aria-label="Steg ${n + 1} av ${STEPS.length}: ${STEPS[n]}">${STEPS.map((t, i) => `<span class="st${i < n ? ' done' : i === n ? ' cur' : ''}"><i></i><small>${t}</small></span>`).join('')}</div>`; }
function listingCard(x) {
  const c = catOf(x.cat); const role = myRole(x); const ints = activeInts(x);
  const w = x.workerId ? S.d.workers[x.workerId] : null; const cu = S.d.customers[x.customerId];
  const open = x.status === 'open'; const k = role === 'kund';
  const st = open ? (ints.length ? `<span class="pill ok intpill">${ints.length} ${ints.length === 1 ? 'intresserad' : 'intresserade'}</span>` : '<span class="pill">Väntar på intresse</span>') : `<span class="pill ${x.status === 'cancelled' ? 'bad' : x.status === 'done' ? 'ok' : ''}">${STATUS[x.status]}</span>`;
  const sub = open ? (ints.length ? 'Tryck för att välja joxare' : 'Väntar på att någon visar intresse') : `${x.when === 'now' ? 'Så snart som möjligt' : fmtDT(x.startAt)} · ${fmtDur(x.dur)}${k && w ? ' · ' + esc(pubName(w)) : role === 'joxare' && cu ? ' · ' + esc(pubName(cu)) : ''}`;
  const map = k && TRACKED.includes(x.status) && locOk(x) ? `<div class="cardmap">${mapSVG(x, true, true)}</div>` : '';
  return `<button class="card tap lcard${open ? ' pending' : ''}" data-act="ov" data-type="job" data-id="${x.id}"><div class="row between"><strong>${esc(x.tpl || c.name)}</strong>${st}</div>
  <p class="mute small" style="margin-top:4px">${sub}</p>${stepper(x)}${['started', 'awaiting', 'after'].includes(x.status) && x.startedAt ? `<div class="ctimer"><span class="livedot" aria-hidden="true"></span><span>${x.status === 'started' ? 'Jobbar just nu' : 'Jobbat i'}</span>${x.status === 'started' || !x.endReqAt ? `<b class="timer" data-since="${x.startedAt}">00:00:00</b>` : `<b>${hms(x.endReqAt - x.startedAt)}</b>`}<span class="mute small">sedan ${fmtT(x.startedAt)}</span></div>` : ''}${map}</button>`;
}
function kWorkers() {
  const tab = S.ui.wtab === 'team' ? 'team' : 'joxare';
  const seg = `<div class="seg" role="group" aria-label="Visa"><button data-act="wtab" data-v="joxare" aria-pressed="${tab === 'joxare'}">Joxare</button><button data-act="wtab" data-v="team" aria-pressed="${tab === 'team'}">Team</button></div>`;
  if (tab === 'team') return `<div class="stack"><h1>Team</h1>${seg}${kTeams()}</div>`;
  const ws = [...Object.entries(S.d.workers).filter(([id]) => !S.d.blocks[id]?.blocked), ...(showDemo() ? Object.entries(DEMO.w) : [])];
  return `<div class="stack"><h1>Joxare</h1>${seg}
  ${ws.length ? ws.map(([id, w]) => { const r = workerRate(id); const v = vById(id); return `<button class="card tap" data-act="ov" data-type="worker" data-id="${esc(id)}"><div class="row">${avatar(w)}<div class="grow"><strong>${esc(pubName(w))}</strong>${id === S.uid ? ' <span class="pill">Det här är du</span>' : ''}<p class="mute small">${esc(w.school)}</p><p class="small"><span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) + ' (' + r.n + ')' : 'på Joxat'}</p></div><div style="text-align:right"><strong>${r.rate} kr/h</strong></div></div></button>`; }).join('') : '<div class="empty">Inga joxare har registrerat sig ännu.</div>'}</div>`;
}
function kNew() {
  const n = S.ui.nl || (S.ui.nl = { step: 1 }); const e = S.ui.err.nl;
  const steps = `<div class="steps" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${n.step >= i ? 'on' : ''}"></i>`).join('')}</div>`;
  if (n.step === 1 || !n.tpl) return `<div class="stack"><h1>Ny annons</h1>${steps}${draftsHTML()}<h2>Vad behöver du hjälp med?</h2>
    <div class="grid2">${CATS.map(c => `<button class="cat" data-act="newcat" data-cat="${c.id}" aria-pressed="${n.cat === c.id}"><span class="em fig-em" aria-hidden="true">${fig(c.id, 54)}</span>${c.name}</button>`).join('')}</div>
    </div>`;
  const c = catOf(n.cat);
  const cp = S.cpriv || {}; const addrs = cp.addresses || [];
  const needImg = !!S.assets;
  const sub = Math.max(0, Math.min(4, +n.sub || 0)); const wz = i => `class="wz stack" data-wz="${i}"${sub === i ? '' : ' hidden'}`;
  const wzbar = `<div class="wzbar" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => `<i class="${sub >= i ? 'on' : ''}"></i>`).join('')}</div>`;
  const wzTitle = ['Vad ska göras?', 'Visa vad som ska göras', 'Var och när?', 'Hur lång tid och vad kostar det?', 'Granska och publicera'][sub];
  const wznav = `<div class="wznav">${sub > 0 ? `<button type="button" class="btn" data-act="nlsub" data-d="-1">Tillbaka</button>` : '<span></span>'}${sub < 4 ? `<button type="button" class="btn pri big" data-act="nlsub" data-d="1">Nästa</button>` : ''}</div>${e && sub < 4 ? `<p class="err" role="alert">${esc(e)}</p>` : ''}`;
  return `<form class="stack" data-form="nl3" novalidate>${n.editId ? `<div class="row"><button type="button" class="btn sm" data-act="leditcancel">${I.back} Avbryt</button></div>` : `<div class="row"><button type="button" class="btn sm" data-act="nlstep" data-s="1">${I.back} Byt tjänst</button><button type="button" class="btn sm" data-act="newcat" data-cat="${c.id}">Byt jobb</button></div>`}
  ${n.editId ? '<p class="pill" style="align-self:flex-start">Du redigerar en publicerad annons</p>' : ''}<h1>${esc(n.tpl || c.name)}</h1>${wzbar}<p class="wzstep">Steg ${sub + 1} av 5</p><h2 class="wzt">${wzTitle}</h2>
  <div ${wz(0)}><label class="f"><span class="fq">Beskriv jobbet</span><textarea class="i" name="desc" maxlength="800" required placeholder="Berätta kort vad joxaren ska göra, t.ex. ”Klippa gräsmattan på framsidan, gräsklippare finns i förrådet.”">${esc(n.desc || '')}</textarea></label>
  ${c.q && !n.other ? `<label class="f"><span class="fq">${esc(c.q)}</span> <span class="hint">Frivilligt</span><input class="i" name="follow" value="${esc(n.follow || '')}" maxlength="120"></label>` : ''}
  </div><div ${wz(1)}><div class="f"><span class="fq">Bild på jobbet ${needImg ? '<span class="req">(krävs)</span>' : ''}</span><span class="hint">Frivilligt. Undvik husnummer och personer.</span>
   ${n.img ? `<div class="imgpick"><img src="${blob(n.img)}" alt="Bilden på jobbet"><button type="button" class="btn sm" data-act="nlimgdel">Byt bild</button></div>`
    : `<label class="drop${e && /bild/i.test(e) ? ' need' : ''}"><span class="em" aria-hidden="true">📷</span>Ta eller välj en bild<span class="mute small">JPG, PNG eller WebP · högst 10 MB</span><input type="file" accept="image/png,image/jpeg,image/webp" data-change="nlimg" hidden></label>`}</div>
  </div><div ${wz(2)}><label class="f"><span class="fq">Var ska jobbet göras?</span> <span class="hint">Adressen. Joxaren ser den först när du har valt hen.</span><input class="i" name="address" list="addrs" autocomplete="street-address" placeholder="Gatan 1, 352 30 Växjö" value="${esc(n.address || cp.address || '')}" required><datalist id="addrs">${addrs.map(a => `<option value="${esc(a)}">`).join('')}</datalist></label>
  <fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="fq" style="margin-bottom:6px">När ska jobbet göras?</legend>
   <div class="seg" role="group"><button type="button" data-act="nlwhen" data-v="now" aria-pressed="${n.when !== 'scheduled'}">Så snart som möjligt</button><button type="button" data-act="nlwhen" data-v="scheduled" aria-pressed="${n.when === 'scheduled'}">Välj dag och tid</button></div>
   ${n.when === 'scheduled' ? calPicker(n) : '<p class="mute small">Joxare som är online nu ser jobbet direkt och kan komma inom kort.</p>'}</fieldset>
  </div><div ${wz(3)}><fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="fq" style="margin-bottom:6px">Hur ska jobbet prissättas?</legend>
   <div class="seg" role="group"><button type="button" data-act="nlbill" data-v="job" aria-pressed="${n.billing === 'job'}">Betala för verklig tid</button><button type="button" data-act="nlbill" data-v="time" aria-pressed="${n.billing !== 'job'}">Boka fast tid</button></div>
   <p class="mute small">${n.billing === 'job' ? 'Du gissar ungefär hur länge jobbet tar, men betalar för tiden joxaren faktiskt arbetar – minst 1 timme. Priset stiger medan jobbet pågår.' : 'Du bokar joxaren för en bestämd tid, till exempel en flytt. Du betalar för hela tiden och joxaren arbetar bara den tiden.'}</p></fieldset>
  <label class="f"><span class="fq">${n.billing === 'job' ? 'Hur lång tid tar jobbet ungefär?' : 'Hur lång tid vill du boka joxaren?'}</span> <span class="hint">Minst 1 timme. Därefter betalar du per minut.</span><input class="i" type="number" name="dur" min="60" max="480" step="1" inputmode="numeric" value="${esc(n.dur || 60)}" required></label>
  </div><div ${wz(4)}><p class="note small">Bilder tas före och efter jobbet.</p>
  ${e ? `<p class="err" role="alert">${esc(e)}</p>` : ''}
  ${n.editId ? `<button class="btn pri big" ${S.busy ? 'disabled' : ''}>Spara ändringar</button>
  <button type="button" class="btn big" data-act="leditcancel">Avbryt</button></div>${wznav}</form>` : `${needsInline('publicerar')}<button class="btn pri big" ${S.busy || kundMissing().length ? 'disabled' : ''}>Publicera annonsen</button>
  <button type="button" class="btn big" data-act="draftsave" ${S.busy ? 'disabled' : ''}>Spara som utkast</button>
  <p class="mute small" style="text-align:center">Ett utkast syns bara för dig. Du hittar det under plusknappen.</p></div>${wznav}</form>`}`;
}
// Utkast sparas i kundens privata dokument, så de finns kvar på alla enheter
const DRAFT_KEYS = ['cat', 'tpl', 'other', 'desc', 'follow', 'address', 'instr', 'when', 'startAt', 'dur', 'billing', 'img'];
const myDrafts = () => Object.entries((S.cpriv || {}).drafts || {}).map(([id, d]) => ({ id, ...d })).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
function draftsHTML() {
  const ds = myDrafts(); if (!ds.length) return '';
  return `<div class="sec" style="margin-top:6px"><h2>Dina utkast</h2><div class="stack">${ds.map(d => { const c = catOf(d.cat); return `<div class="draft"><span class="em" aria-hidden="true">${c.em}</span><div class="grow"><strong>${esc(d.tpl || c.name)}</strong><span class="small mute">Sparat ${fmtDT(d.savedAt)}</span></div><button class="btn sm pri" data-act="draftopen" data-id="${esc(d.id)}">Fortsätt</button><button class="iconbtn" data-act="draftdel" data-id="${esc(d.id)}" aria-label="Ta bort utkastet">${I.x}</button></div>`; }).join('')}</div></div>`;
}
/* ---------- kalender (Apple-stil): månadsrutnät + tidshjul ---------- */
const pad2 = v => String(v).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const MINS = [0, 15, 30, 45];
function defaultStart() { const d = new Date(now() + 2 * 3600e3); d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0); return `${ymd(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function calPicker(n) {
  if (!n.startAt) n.startAt = defaultStart();
  const [ds, ts] = n.startAt.split('T'); const [hh, mm] = ts.split(':').map(Number);
  const sel = new Date(ds + 'T12:00'); const today = new Date(); today.setHours(0, 0, 0, 0);
  const last = new Date(today.getTime() + 90 * 864e5);
  const vm = S.ui.calView || { y: sel.getFullYear(), m: sel.getMonth() };
  const first = new Date(vm.y, vm.m, 1); const lead = (first.getDay() + 6) % 7; const days = new Date(vm.y, vm.m + 1, 0).getDate();
  const canPrev = new Date(vm.y, vm.m, 1) > new Date(today.getFullYear(), today.getMonth(), 1);
  const canNext = new Date(vm.y, vm.m + 1, 1) <= last;
  let cells = ''; for (let i = 0; i < lead; i++) cells += '<span aria-hidden="true"></span>';
  for (let d = 1; d <= days; d++) { const dt = new Date(vm.y, vm.m, d); const k = ymd(dt); const off = dt < today || dt > last;
    cells += `<button type="button" data-act="caldate" data-v="${k}" class="${k === ymd(today) ? 'today' : ''}" aria-pressed="${k === ds}" aria-label="${dt.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}" ${off ? 'disabled' : ''}>${d}</button>`; }
  const wheel = (kind, vals, cur) => `<div class="wheel" data-wheel="${kind}" role="listbox" aria-label="${kind === 'h' ? 'Timme' : 'Minut'}" tabindex="0"><div class="pad"></div>${vals.map(v => `<button type="button" role="option" data-act="wheelpick" data-k="${kind}" data-v="${v}" aria-selected="${v === cur}">${pad2(v)}</button>`).join('')}<div class="pad"></div></div>`;
  return `<div class="cal"><div class="cal-h"><strong>${first.toLocaleDateString('sv-SE', { month: 'long', year: 'numeric' })}</strong><div class="nav"><button type="button" data-act="calmonth" data-d="-1" aria-label="Föregående månad" ${canPrev ? '' : 'disabled'}>‹</button><button type="button" data-act="calmonth" data-d="1" aria-label="Nästa månad" ${canNext ? '' : 'disabled'}>›</button></div></div>
   <div class="cal-w" aria-hidden="true">${['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön'].map(w => `<span>${w}</span>`).join('')}</div><div class="cal-g">${cells}</div>
   <div class="cal-t"><span>Klockan</span><div class="wheels">${wheel('h', [...Array(24).keys()], hh)}${wheel('m', MINS, MINS.includes(mm) ? mm : 0)}</div></div></div>
   <input type="hidden" name="startAt" value="${esc(n.startAt)}"><p class="calsum${calSum(n.startAt).includes('minst en timme') ? ' bad' : ''}" data-calsum aria-live="polite">${calSum(n.startAt)}</p>`;
}
function calSum(v) { const t = new Date(v).getTime(); if (!t) return 'Välj dag och tid.';
  const txt = new Date(t).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' }) + ' kl. ' + v.slice(11, 16);
  return t < now() + 3600e3 - 60e3 ? `${txt} – välj en tid minst en timme fram.` : `${txt[0].toUpperCase() + txt.slice(1)}`; }
function setStart(date, h, m) { S.ui.nl.startAt = `${date}T${pad2(h)}:${pad2(m)}`; const inp = $('form[data-form=nl3] [name=startAt]'); if (inp) inp.value = S.ui.nl.startAt; const sm = $('[data-calsum]'); if (sm) { sm.textContent = calSum(S.ui.nl.startAt); sm.classList.toggle('bad', sm.textContent.includes('minst en timme')); } }
function initWheels() { for (const w of document.querySelectorAll('.wheel')) { const i = [...w.querySelectorAll('button')].findIndex(b => b.getAttribute('aria-selected') === 'true'); if (i >= 0) w.scrollTop = i * 40; } }
let wheelT = null;
document.addEventListener('scroll', e => { const w = e.target; if (!(w instanceof Element) || !w.classList.contains('wheel')) return; clearTimeout(wheelT);
  wheelT = setTimeout(() => { const bs = [...w.querySelectorAll('button')]; const i = Math.max(0, Math.min(bs.length - 1, Math.round(w.scrollTop / 40))); bs.forEach((b, j) => b.setAttribute('aria-selected', j === i));
    if (!S.ui.nl || !S.ui.nl.startAt) return; const [ds, ts] = S.ui.nl.startAt.split('T'); let [h, m] = ts.split(':').map(Number); const v = +bs[i].dataset.v; if (w.dataset.wheel === 'h') h = v; else m = v; setStart(ds, h, m); }, 110); }, true);
// Minimalistisk lista: varje kort med rubrik blir en hopfälld rad (bara rubriken syns tills man trycker)
function collapseCards(html) {
  const t = document.createElement('template'); t.innerHTML = html; const root = t.content.firstElementChild; if (!root) return html;
  const open = S.ui.acc || {};
  [...root.children].forEach(c => {
    if (!c.classList.contains('card')) return; const h = c.querySelector(':scope > h2'); if (!h) return;
    const title = h.textContent.trim(); if (title === 'Team' || c.classList.contains('keep')) return; const d = document.createElement('details'); d.className = 'acc'; d.dataset.acc = title; if (open[title]) d.open = true;
    const sum = document.createElement('summary'); sum.innerHTML = `<span>${esc(title)}</span>`; d.appendChild(sum);
    h.remove(); c.classList.add('acc-body'); c.parentNode.replaceChild(d, c); d.appendChild(c);
  });
  return t.innerHTML;
}
document.addEventListener('toggle', e => { const d = e.target; if (d instanceof HTMLDetailsElement && d.dataset.acc) { S.ui.acc = { ...(S.ui.acc || {}), [d.dataset.acc]: d.open }; } }, true);
// Kunden kan inte boka förrän profilen är komplett: profilbild, telefon och adress
const NEED_LABEL = { photo: 'Profilbild', phone: 'Telefonnummer', address: 'Adress' };
function kundMissing() {
  const me = S.d.customers[S.uid]; if (!me) return [];
  const cp = S.cpriv; const m = [];
  if (!me.photo) m.push('photo');
  if (cp !== undefined && (!cp || !String(cp.phone || '').trim())) m.push('phone');
  return m;
}
// Visas direkt där man ska boka (sista steget i annonsen, val av joxare, teamförfrågan) – fyll i på plats, ingen omväg
function needsInline(what) {
  const m = kundMissing(); if (!m.length) return '';
  return `<div class="needs-in" role="status"><p class="nh">Lägg till innan du ${what}</p>
   ${m.includes('photo') ? `<div class="needrow"><span class="nd" aria-hidden="true"></span><span class="nl">Profilbild</span><label class="btn sm pri">Ladda upp<input type="file" accept="image/png,image/jpeg,image/webp" data-change="kphoto" hidden></label></div>` : ''}
   ${m.includes('phone') ? `<div class="needrow"><span class="nd" aria-hidden="true"></span><input class="i" id="needphone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Ditt telefonnummer" aria-label="Ditt telefonnummer"><button type="button" class="btn sm pri" data-act="needphone">Spara</button></div>` : ''}</div>`;
}
function kSettings() {
  const me = S.d.customers[S.uid]; const cp = S.cpriv || {}; const pm = modePref('kund');
  return `<div class="stack"><h1>Inställningar</h1>
  <div class="card stack"><h2>Profilbild</h2>${me.photo ? '' : '<div class="note warn small">Du saknar profilbild. Ladda upp en så att joxare och team vet vem de möter.</div>'}<div class="row">${avatar(me, 1, 'lg')}<label class="btn sm">${me.photo ? 'Byt profilbild' : 'Ladda upp profilbild'}<input type="file" accept="image/png,image/jpeg,image/webp" data-change="kphoto" hidden></label></div>${trustNote()}</div>
  <form class="card stack" data-form="kProfile"><h2>Profil</h2><div class="grid2"><label class="f">Förnamn<input class="i" name="firstName" value="${esc(me.firstName)}" required></label><label class="f">Efternamn<input class="i" name="lastName" value="${esc(myLastName('kund'))}" required> <span class="hint">Andra ser bara första bokstaven</span></label></div>
   <label class="f">Telefon <span class="hint">Privat</span><input class="i" name="phone" type="tel" value="${esc(cp.phone || '')}"></label><button class="btn pri">Spara profil</button></form>
  <form class="card stack" data-form="kAddr"><h2>Adresser</h2>${(cp.addresses || []).map((a, i) => `<div class="row between"><span>${esc(a)}${a === cp.address ? ' <span class="pill">Standard</span>' : ''}</span><span class="row">${a !== cp.address ? `<button type="button" class="btn sm" data-act="addrdef" data-i="${i}">Gör standard</button>` : ''}<button type="button" class="btn sm bad" data-act="addrdel" data-i="${i}">Ta bort</button></span></div>`).join('') || '<p class="mute">Inga sparade adresser.</p>'}
   <label class="f">Ny adress<input class="i" name="addr" placeholder="Gatan 1, Växjö"></label><button class="btn">Lägg till</button></form>
  ${(() => { const pl = myListings().filter(x => x.pay && paidOf(x.id)); return pl.length ? `<div class="card stack"><h2>Betalningar</h2><p class="small">Betalt hittills: <strong>${kr(pl.reduce((a, x) => a + paidOf(x.id).amount, 0))}</strong> för ${pl.length} ${pl.length === 1 ? 'bokning' : 'bokningar'}.</p></div>` : ''; })()}
  <form class="card stack" data-form="changePw" data-app="kund"><h2>Byt lösenord</h2><label class="f">Nuvarande lösenord<input class="i" name="cur" type="password" autocomplete="current-password"></label><div class="grid2"><label class="f">Nytt lösenord<input class="i" name="pw" type="password" autocomplete="new-password"></label><label class="f">Bekräfta<input class="i" name="pw2" type="password" autocomplete="new-password"></label></div><button class="btn">Byt lösenord</button></form>${modeCard('kund', pm)}${supportCard('kund')}
  <div class="card stack"><h2>Integritet & info</h2><div class="row"><button class="btn sm" data-act="page" data-p="integritet">Integritet</button><button class="btn sm" data-act="page" data-p="villkor">Villkor</button><button class="btn sm" data-act="page" data-p="faq">Vanliga frågor</button></div></div>
  <button class="btn big bad" data-act="logout" data-app="kund">Logga ut</button></div>`;
}
function modeCard(app, pm) { const big = document.documentElement.classList.contains('bigtext');
  return `<div class="card stack"><h2>Utseende</h2><p class="fq" style="margin:0">Textstorlek</p><div class="seg" role="group">${[['0', 'Normal'], ['1', 'Större text']].map(([v, l]) => `<button data-act="bigtext" data-v="${v}" aria-pressed="${big === (v === '1')}">${l}</button>`).join('')}</div>
  <p class="fq" style="margin:6px 0 0">Färgläge</p><div class="seg" role="group">${[['light', 'Ljust'], ['dark', 'Mörkt']].map(([v, l]) => `<button data-act="mode" data-app="${app}" data-v="${v}" aria-pressed="${pm === v}">${l}</button>`).join('')}</div></div>`; }
// Kundtjänst: tydliga val i stället för en enda knapp
const TOPICS = ['Bokning', 'Betalning', 'Konto och inloggning', 'Säkerhet och trygghet', 'Verifiering av joxare', 'Förslag på förbättring', 'Ta bort mitt konto', 'Annat'];
function supportCard(app) { const n = S.tickets.length; const open = S.tickets.filter(t => t.status === 'answered').length;
  const row = (em, t, sub, attrs) => `<button class="setrow" ${attrs}><span class="em" aria-hidden="true">${em}</span><span class="t"><strong>${t}</strong>${sub ? `<span>${sub}</span>` : ''}</span><span class="go" aria-hidden="true">›</span></button>`;
  return `<div class="card stack"><h2>Kundtjänst</h2><p class="mute small">Vi svarar här i appen och du får en notis när det finns ett svar.</p><div class="setlist">
   ${row('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>', 'Skriv till kundtjänst', 'Frågor om bokning, betalning eller konto', 'data-act="ov" data-type="ticket" data-kind="support"')}
   ${row('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/></svg>', 'Mina ärenden' + (n ? ` (${n})` : ''), open ? open + ' med svar' : 'Se svar och tidigare frågor', 'data-act="ov" data-type="mytickets"')}
   ${row('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/></svg>', 'Rapportera ett problem', 'Något gick fel med en bokning', 'data-act="ov" data-type="ticket" data-kind="complaint"')}
   ${row('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6M12 17h.01"/></svg>', 'Vanliga frågor', 'Hur Joxat fungerar', 'data-act="page" data-p="faq"')}
   <a class="setrow" href="mailto:${esc(SUPPORT_EMAIL)}?subject=${encodeURIComponent('Joxat – ' + (app === 'kund' ? 'kund' : 'joxare'))}"><span class="em" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></span><span class="t"><strong>Mejla oss</strong><span>${esc(SUPPORT_EMAIL)}</span></span><span class="go" aria-hidden="true">›</span></a>
   ${row('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>', 'Ta bort mitt konto', 'Skicka en begäran om att radera kontot', 'data-act="ov" data-type="ticket" data-kind="support" data-topic="Ta bort mitt konto"')}
  </div></div>`; }

/* =====================================================================
   JOXARE
   ===================================================================== */
function joxareView(r) {
  if (r === 'joxare-schema') return shell('joxare', wSchema(), r);
  if (r === 'joxare-planned') return shell('joxare', wPlanned(), 'joxare');
  if (r === 'joxare-wallet') return shell('joxare', wWallet(), r);
  if (r === 'joxare-profile') return shell('joxare', wProfile(), r);
  if (r === 'joxare-settings') return shell('joxare', collapseCards(wSettings()), r);
  return shell('joxare', wRadar(), 'joxare');
}
// Direktjobb som ingen tagit på 6 timmar visas inte längre för joxare (kunden får en påminnelse att ändra eller ta bort)
const NOW_TTL = 6 * 3600e3;
function radarJobs() {
  const sk = S.priv.skipped || {}; const sv = S.priv.saved || {};
  const mineI = new Set(S.interests.filter(i => i.workerId === S.uid).map(i => i.listingId));
  return S.listings.filter(x => x.status === 'open' && !mineI.has(x.id) && !sk[x.id] && !sv[x.id] && ((x.when === 'now' && now() - (x.startAt || 0) < NOW_TTL) || (x.when !== 'now' && x.startAt > now())) && !S.d.blocks[x.customerId]?.blocked)
    .sort((a, b) => a.startAt - b.startAt);
}
// active "now" jobs and jobs where the worker waits for the customer's choice – shown on the Schema page
const myActive = () => S.listings.filter(x => x.workerId === S.uid && isNowJob(x));
const myWaiting = () => S.interests.filter(i => i.workerId === S.uid && ['interested', 'waitlist'].includes(i.state)).map(i => L(i.listingId)).filter(x => x && x.status === 'open' && x.when === 'now');
function radarHTML(on, school, jobs) {
  const fx = S.ui.radarFx; const el = fx ? Date.now() - fx.at : 9e9; const fxc = el < 1200 ? ` fx-${fx.k}` : '';
  const ph = Date.now() % 3200; const hash = t => { let h = 0; for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const blips = on ? jobs.slice(0, 7).map(x => { const h = hash(x.id); const a = h % 360; const r = 22 + (h >> 9) % 18;
    return `<i class="blip" style="left:${(50 + r * Math.sin(a * Math.PI / 180)).toFixed(1)}%;top:${(50 - r * Math.cos(a * Math.PI / 180)).toFixed(1)}%;animation-delay:${(a / 360 * 3.2 - ph / 1000).toFixed(2)}s"></i>`; }).join('') : '';
  const sub = school ? 'Lektion eller rast under 1,5 timme enligt ditt schema – du kan inte gå online nu.' : on ? (jobs.length ? `${jobs.length} jobb nära dig just nu. <button class="btn sm pri tojobs" data-act="tojobs">Visa ${jobs.length === 1 ? 'jobbet' : 'jobben'} ↓</button>` : 'Du ser nya jobb i Växjö så fort de läggs upp.') : 'Tryck på radarn för att gå online och se jobb som ska göras nu.';
  return `<div class="radarbox${on ? ' on' : ''}${school ? ' locked' : ''}${fxc}" style="--fxd:-${Math.min(el, 1200)}ms;--ph:-${ph}ms">
   <button class="radar" data-act="radar" aria-pressed="${on}" ${school ? 'disabled' : ''} aria-label="${on ? 'Du är online. Tryck för att gå offline' : 'Du är offline. Tryck för att gå online'}">
    <span class="rr r1"></span><span class="rr r2"></span><span class="rr r3"></span><span class="cross"></span>
    <span class="sweep"></span><span class="shock"></span>${blips}
    <span class="wave w1"></span><span class="wave w2"></span><span class="wave w3"></span>
    <span class="core"><span class="dot" aria-hidden="true"></span><b>${school ? 'Skoltid' : on ? 'Online' : 'Gå online'}</b><small>${school ? 'Du är i skolan nu' : on ? 'Tryck för att gå offline' : 'Se jobb nära dig'}</small></span>
   </button>
   <p class="radar-sub">${sub}</p></div>`;
}
function wRadar() {
  const me = S.d.workers[S.uid]; const school = inSchool(me); const on = me.online && !school; const jobs = radarJobs().filter(x => x.when === 'now');
  const saved = Object.keys(S.priv.saved || {}).map(L).filter(x => x && x.status === 'open' && x.when === 'now');
  let body = '';
  if (on) {
    body = `<div class="seg" id="jx-jobs" role="group" style="margin-top:14px;scroll-margin-top:80px"><button data-act="rmode" data-v="list" aria-pressed="${S.ui.radarMode === 'list'}">Lista</button><button data-act="rmode" data-v="swipe" aria-pressed="${S.ui.radarMode === 'swipe'}">Svep</button></div>`;
    if (!jobs.length) body += '<div class="empty" style="margin-top:12px">Inga jobb att göra just nu. Nya direktjobb dyker upp här direkt – schemalagda jobb finns under Schema.</div>';
    else if (S.ui.radarMode === 'list') body += `<div class="stack" style="margin-top:12px">${jobs.map(jobRow).join('')}</div>`;
    else { const x = jobs[0], y = jobs[1]; body += `<div class="deck" id="deck">${y ? jobSwipe(y, true) : ''}${jobSwipe(x)}</div>
      <div class="actions">${actBtn('no', 'wswipe', 'left', x.id, '', I.x, '← Svep vänster', 'Hoppa över')}${actBtn('up', 'wswipe', 'up', x.id, '', I.up, '↑ Svep upp', 'Spara till väntelistan')}${actBtn('yes', 'wswipe', 'right', x.id, '', I.check, '→ Svep höger', 'Visa intresse')}</div>
      <p class="mute small" style="text-align:center;margin-top:8px">Tryck på kortet för att se alla detaljer.</p>`; }
  }
  if (!workerOk(S.uid)) return `<div class="stack">${verifyGate()}</div>`;
  return `<div class="stack">
  ${events(S.uid, 'cancel') >= 2 ? `<div class="note warn">Du har ${events(S.uid, 'cancel')} sena avbokningar. Fler kan leda till avstängning.</div>` : ''}
  ${radarHTML(on, school, jobs)}
  ${!on && jobs.length ? `<div class="note">${jobs.length} ${jobs.length === 1 ? 'ledigt jobb väntar' : 'lediga jobb väntar'} just nu – gå online för att se ${jobs.length === 1 ? 'det' : 'dem'}.</div>` : ''}${body}
  ${saved.length ? `<div class="sec"><h2>Väntelista (sparade)</h2><div class="stack">${saved.map(jobRow).join('')}</div></div>` : ''}
  ${Object.keys(S.priv.skipped || {}).length ? `<button class="btn sm" data-act="unskip" style="align-self:flex-start">Visa överhoppade jobb igen</button>` : ''}</div>`;
}
function actBtn(cls, act, d, id, lid, icon, arrow, text) { return `<div class="actw"><button class="round ${cls}" data-act="${act}" data-d="${d}" data-id="${esc(id)}"${lid ? ` data-lid="${lid}"` : ''} aria-label="${esc(text)}">${icon}</button><span class="arrowlbl"><b>${arrow}</b>${esc(text)}</span></div>`; }
function wSchema() {
  const me = S.d.workers[S.uid]; const items = []; const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  for (const x of S.listings.filter(x => x.workerId === S.uid && x.when === 'scheduled' && ['booked'].includes(x.status) && x.startAt >= t0.getTime()))
    items.push({ at: x.startAt, html: `<button class="card tap" data-act="ov" data-type="job" data-id="${x.id}"><div class="row between"><strong>${esc(x.tpl || catOf(x.cat).name)}</strong><span class="pill ok">${STATUS[x.status]}</span></div><p class="mute small">${fmtT(x.startAt)} · ${fmtDur(x.dur)} · ${esc(x.address)}</p></button>` });
  for (const i of S.interests.filter(i => i.workerId === S.uid && ['interested', 'waitlist'].includes(i.state))) { const x = L(i.listingId); if (!x || x.status !== 'open' || x.when !== 'scheduled') continue;
    items.push({ at: x.startAt, html: `<button class="card tap" data-act="ov" data-type="wjob" data-id="${x.id}"><div class="row between"><strong>${esc(x.tpl || catOf(x.cat).name)}</strong><span class="pill">${i.state === 'waitlist' ? 'Väntelista' : 'Intresse skickat'}</span></div><p class="mute small">${fmtT(x.startAt)} · ${fmtDur(x.dur)} · Växjö (adress när du blir vald)</p></button>` }); }
  for (let d = 0; d < 14; d++) { const day = new Date(t0.getTime() + d * 864e5); const ds = day.toISOString().slice(0, 10);
    if (lovOn(ds)) continue;
    for (const l of (me.schedule || []).filter(l => +l.d === day.getDay())) { const [hh, mm] = l.f.split(':'); const at = new Date(day); at.setHours(+hh, +mm);
      items.push({ at: at.getTime(), html: `<div class="card lesson"><strong>Lektion</strong><p class="mute small">${esc(l.f)}–${esc(l.t)} · du kan inte gå online då</p></div>` }); } }
  const savedS = Object.keys(S.priv.saved || {}).map(L).filter(x => x && x.status === 'open' && x.when === 'scheduled');
  const mine = myActive(), waiting = myWaiting();
  return `<div class="stack"><h1>Schema</h1>
  <div class="sec"><h2>Aktiva jobb</h2>${mine.length ? `<div class="stack">${mine.map(listingCard).join('')}</div>` : '<p class="mute small">Inga aktiva jobb. Gå online på Radar.</p>'}</div>
  ${waiting.length ? `<div class="sec"><h2>Väntar på kundens val</h2><div class="stack">${waiting.map(jobRow).join('')}</div></div>` : ''}
  <div class="sec"><h2>Kalender</h2></div>
  ${calHTML(dayGroups(items), 'Inget inbokat de närmaste två veckorna. Gå online på Radar för att hitta jobb.')}
  ${plannedBtn()}
  ${savedS.length ? `<div class="sec"><h2>Sparade</h2><div class="stack">${savedS.map(jobRow).join('')}</div></div>` : ''}</div>`;
}
const plannedJobs = () => radarJobs().filter(x => x.when === 'scheduled');
function plannedBtn() { const n = plannedJobs().length; return `<a class="planbtn" href="#joxare-planned"><span class="em" aria-hidden="true">📅</span><span class="grow"><strong>Schemalagda jobb</strong><br><span class="small">${n ? n + (n === 1 ? ' bokningsbart jobb' : ' bokningsbara jobb') + ' framåt i tiden' : 'Inga lediga schemalagda jobb just nu'}</span></span>${n ? `<span class="badge static">${n}</span>` : ''}<span aria-hidden="true">›</span></a>`; }
function wPlanned() {
  const jobs = plannedJobs(); const rate = workerRate(S.uid).rate;
  return `<div class="stack"><a class="btn sm" href="#joxare" style="align-self:flex-start">${I.back} Radar</a><h1>Schemalagda jobb</h1>
  
  ${jobs.length ? `<div class="stack">${jobs.map(x => planCard(x, rate)).join('')}</div>` : '<div class="empty">Inga lediga schemalagda jobb just nu. Nya dyker upp här direkt när kunder bokar.</div>'}</div>`;
}
function planCard(x, rate) {
  const c = catOf(x.cat); const cu = S.d.customers[x.customerId]; const r = rating(x.customerId, 'joxare'); const school = inSchool(S.d.workers[S.uid], x.startAt);
  return `<button class="card tap plan adglow" data-act="ov" data-type="wjob" data-id="${x.id}">
   <div class="planimg">${x.img ? `<img src="${blob(x.img)}" alt="Bild på jobbet">` : `<span aria-hidden="true">${c.em}</span>`}</div>
   <div class="stack" style="gap:6px"><div class="row between"><strong>${esc(x.tpl || c.name)}</strong>${isFresh(x) ? '<span class="ja-new">Nytt</span>' : `<span class="pill">${esc(c.name)}</span>`}</div>
    <p class="small"><strong>${fmtDT(x.startAt)}</strong> · ⏱️ ca ${fmtDur(x.dur)} · Växjö</p>
    <p class="mute small clamp2">${esc(x.desc)}</p>
    <div class="row between"><span class="row small">${avatar(cu, 1, 'sm')} ${esc(pubName(cu))} · <span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) : ''}</span><span class="ja-pay"><small>Du får ca</small><b>${kr(earnFor(x))}</b></span></div>
    ${school ? '<span class="pill warn" style="align-self:flex-start">Krockar med ditt skolschema</span>' : ''}${x.customerId === S.uid ? '<span class="pill" style="align-self:flex-start">Din egen annons</span>' : ''}</div></button>`;
}
function earnFor(x) { const price = Math.round(workerRate(S.uid).rate * x.dur); return price - Math.round(price * COMMISSION); }
const isFresh = x => x.createdAt && now() - x.createdAt < 30 * 60e3;
// hur länge sedan ett direktjobb lades upp (visas efter 30 min så att gamla jobb syns som gamla)
const agoTxt = t => { const m = Math.floor((now() - (t || now())) / 60000); if (m < 30) return ''; if (m < 60) return 'lagt för ' + m + ' min sedan'; const h = Math.floor(m / 60); if (h < 24) return 'lagt för ' + h + ' h sedan'; const dd = Math.floor(h / 24); return 'lagt för ' + dd + (dd === 1 ? ' dag' : ' dagar') + ' sedan'; };
// Trygghet vid förfrågan: båda ser vem den andra är och vad som skyddar dem
const sinceTxt = t => t ? new Date(t).toLocaleDateString('sv-SE', { month: 'short', year: 'numeric' }) : '';
function trustFacts(role, id) {
  const f = [];
  if (role === 'joxare') { const v = S.d.verifications[id] || {}; const r = workerRate(id); if (v.idVerified) f.push('✓ ID kontrollerat'); if (v.schoolVerified) f.push('✓ Skola kontrollerad'); if (r.done) f.push(`${r.done} ${r.done === 1 ? 'jobb klart' : 'jobb klara'}`); }
  else { const c = S.d.customers[id] || {}; const n = S.listings.filter(l => l.customerId === id && l.status === 'done').length; if (c.photo) f.push('✓ Profilbild'); if (n) f.push(`${n} ${n === 1 ? 'bokning klar' : 'bokningar klara'}`); if (c.createdAt) f.push('Kund sedan ' + sinceTxt(c.createdAt)); }
  return `<div class="tfacts">${f.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
}
function trustStrip(forRole) {
  const L = forRole === 'kund'
    ? [['🔒', 'Du betalar först när jobbet är klart, via Joxat'], ['🔢', 'Jobbet startar först med din kod'], ['💬', 'Du kan chatta innan och avboka om något känns fel']]
    : [['📍', 'Adressen visas först när kunden valt dig'], ['🔢', 'Du startar jobbet med kundens kod på plats'], ['💬', 'Avbryt och kontakta Joxat om något känns fel']];
  return `<ul class="tstrip">${L.map(([e, t]) => `<li><span aria-hidden="true">${e}</span>${t}</li>`).join('')}</ul>`;
}
function jobRow(x) { const c = catOf(x.cat); const hot = x.when === 'now';
  return `<button class="jobad${hot ? ' hot' : ''}" data-act="ov" data-type="wjob" data-id="${x.id}">
   <span class="ja-em">${x.img ? `<img src="${blob(x.img)}" alt="">` : `<span aria-hidden="true">${c.em}</span>`}</span>
   <span class="ja-main"><span class="ja-tags">${hot ? `<span class="ja-now">Nu</span>${agoTxt(x.startAt) ? `<span class="ja-when">${agoTxt(x.startAt)}</span>` : ''}` : `<span class="ja-when">${fmtDT(x.startAt)}</span>`}${isFresh(x) ? '<span class="ja-new">Nytt</span>' : ''}</span>
    <strong class="ja-title">${esc(x.tpl || c.name)}</strong>
    <span class="ja-meta">ca ${fmtDur(x.dur)} · Växjö${x.customerId === S.uid ? ' · <strong>Din egen annons</strong>' : ''}</span></span>
   <span class="ja-pay"><small>Du får ca</small><b>${kr(earnFor(x))}</b></span></button>`; }
function jobSwipe(x, back) {
  const c = catOf(x.cat); const cu = S.d.customers[x.customerId]; const r = rating(x.customerId, 'joxare');
  return `<div class="swcard job${x.when === 'now' ? ' hot' : ''} ${back ? 'back' : ''}" ${back ? '' : `data-swipe="job" data-id="${x.id}"`}>
   <span class="stamp yes">INTRESSE</span><span class="stamp no">NEJ</span><span class="stamp up">SPARA</span>
   <div class="row between" style="align-items:flex-start"><div class="big-em" aria-hidden="true">${c.em}</div><span class="ja-pay big"><small>Du får ca</small><b>${kr(earnFor(x))}</b></span></div>
   <div class="ja-tags">${x.when === 'now' ? '<span class="ja-now">Nu – så snart som möjligt</span>' : `<span class="ja-when">${fmtDT(x.startAt)}</span>`}${isFresh(x) ? '<span class="ja-new">Nytt</span>' : ''}</div><h2>${esc(x.tpl || c.name)}</h2>${x.customerId === S.uid ? '<span class="pill" style="align-self:flex-start">Din egen annons</span>' : ''}
   <p class="mute" style="display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${esc(x.desc)}</p>
   <dl class="kv"><dt>När</dt><dd>${x.when === 'now' ? 'Så snart som möjligt' : fmtDT(x.startAt)}</dd><dt>Tid</dt><dd>ca ${fmtDur(x.dur)}</dd><dt>Plats</dt><dd>Växjö</dd><dt>Bilder</dt><dd>${esc(photoLabel(x.photoMode))}</dd></dl>
   <div class="row" style="margin-top:auto">${avatar(cu)}<div><strong>${esc(pubName(cu))}</strong><p class="small"><span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) + ' (' + r.n + ')' : 'på Joxat'}</p></div></div></div>`;
}
function wWallet() {
  const done = S.listings.filter(x => x.workerId === S.uid && x.status === 'done').sort((a, b) => b.doneAt - a.doneAt);
  const w = walletOf(S.uid); const ip = S.idcheck?.phone || '';
  const hist = [...w.earnedL.map(x => ({ at: x.doneAt, html: `<div class="card"><div class="row between"><strong>${esc(x.tpl || catOf(x.cat).name)}</strong><strong class="okc">+${kr(paidOf(x.id).payout)}</strong></div><p class="mute small">${fmtD(x.doneAt)} · kunden betalade ${kr(paidOf(x.id).amount)}, avgift ${kr(paidOf(x.id).fee)}</p></div>` })),
    ...Object.entries(S.d.payouts).filter(([, p]) => p.workerId === S.uid).map(([id, p]) => { const r = S.myPayReq.find(q => q.id === id); return { at: p.at, html: `<div class="card"><div class="row between"><strong>${p.state === 'paid' ? 'Uttag' : 'Uttag avslaget'}</strong><strong>${p.state === 'paid' ? '−' + kr(p.amount) : kr(p.amount)}</strong></div><p class="mute small">${fmtD(p.at)}${r ? ' · till ' + esc(r.phone) : ''}</p></div>` }; })].sort((a, b) => b.at - a.at);
  const unpaid = done.filter(x => x.pay && !paidOf(x.id));
  return `<div class="stack"><h1>Plånbok</h1>
  <div class="wallet"><p class="small" style="opacity:.85">Saldo att ta ut</p><div class="amt">${kr(w.balance)}</div><p class="small" style="opacity:.85">${w.pending ? kr(w.pending) + ' väntar på att pågående jobb blir klara · ' : ''}${w.requested ? kr(w.requested) + ' begärt i uttag' : ''}</p></div>
  ${unpaid.length ? `<div class="note small">${unpaid.length} ${unpaid.length === 1 ? 'klart jobb väntar' : 'klara jobb väntar'} på att kundens betalning bekräftas – beloppet läggs till direkt efter.</div>` : ''}
  ${w.balance > 0 ? `<form class="card stack" data-form="withdraw" novalidate><h2>Ta ut via Swish</h2>
   <div class="grid2"><label class="f">Belopp (kr)<input class="i" name="amount" type="number" min="1" max="${Math.max(1, w.balance)}" step="1" value="${w.balance > 0 ? w.balance : ''}" ${w.balance > 0 ? '' : 'disabled'}></label><label class="f">Ditt Swish-nummer<input class="i" name="phone" type="tel" value="${esc(ip)}" ${w.balance > 0 ? '' : 'disabled'}></label></div>
   <button class="btn pri">Begär uttag</button></form>` : ''}
  ${w.open.length ? `<div class="sec"><h2>Begärda uttag</h2>${w.open.map(r => `<div class="card row between"><span>${kr(r.amount)} till ${esc(r.phone)}<br><span class="mute small">${fmtDT(r.at)} · väntar på utbetalning</span></span><button class="btn sm" data-act="wdel" data-id="${r.id}">Ångra</button></div>`).join('')}</div>` : ''}
  <div class="sec"><h2>Historik</h2>${hist.length ? hist.map(h => h.html).join('') : '<p class="mute">Inget här än.</p>'}</div>
  ${done.length ? '<button class="howlink" data-act="ov" data-type="jobcv">CV från dina jobb <span aria-hidden="true">›</span></button>' : ''}</div>`;
}
// ID-verifiering: joxaren fotar sin ID-handling och tar en selfie med den. Bilderna sparas privat
// (bara joxaren och admin kan se dem) och admin godkänner eller nekar med en förklaring.
const hasSched = uid => ((S.d.workers[uid] || {}).schedule || []).length > 0;
const workerOk = uid => { const v = S.d.verifications[uid] || {}; return !!(v.idVerified && v.schoolVerified) && (!SCHEDULE_ON || hasSched(uid)); };
const NOT_OK_MSG = SCHEDULE_ON ? 'Du kan börja jobba när ditt skolschema är inlagt och Joxat har verifierat din skola och ditt ID.' : 'Du kan börja jobba när Joxat har verifierat din skola och ditt ID.';
async function shrinkImage(file, max) {
  const url = URL.createObjectURL(file);
  try { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return { b64: c.toDataURL('image/jpeg', 0.85).split(',')[1], mime: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}
const SDAY = { 1: 'Mån', 2: 'Tis', 3: 'Ons', 4: 'Tor', 5: 'Fre', 6: 'Lör', 0: 'Sön' };
function schedCard(gate) {
  if (!SCHEDULE_ON) return '';
  const me = S.d.workers[S.uid] || {}; const sc = S.ui.scan || {}; const list = me.schedule || [];
  const chips = arr => `<div class="schips">${arr.map(b => `<span class="schip"><b>${SDAY[b.d]}</b>${esc(b.f)}–${esc(b.t)}</span>`).join('')}</div>`;
  const pick = (label, cls = 'btn pri big') => HOSTED ? `<label class="${cls} spick">${label}<input type="file" accept="image/*" data-change="schedimg" hidden></label>` : '';
  let body;
  if (sc.busy) body = `<div class="sscan"><span class="spin" aria-hidden="true"></span><strong>Läser ditt schema…</strong><span class="mute small">Det tar några sekunder.</span></div>`;
  else if (sc.blocks) body = `<p class="mute small" style="margin:0">Stämmer det här?</p>${chips(sc.blocks)}<button class="btn pri big" data-act="schedsave">Spara schemat</button>${pick('Ta en ny bild', 'btn big')}`;
  else if (list.length) body = `${chips(list.slice().sort((a, b) => ((+a.d + 6) % 7) - ((+b.d + 6) % 7)))}${pick('Ladda upp nytt schema', 'btn big')}`;
  else body = `${HOSTED ? '' : '<p class="mute small">Fyll i dina skoltider nedan.</p>'}${pick('Fota ditt skolschema')}`;
  return `<div class="${gate ? '' : 'card '}stack schedcard">${gate ? '' : '<h2>Skolschema</h2>'}${sc.err ? `<div class="note warn">${esc(sc.err)}</div>` : ''}
   ${!list.length && !sc.blocks && !sc.busy && HOSTED ? '<p class="mute small" style="margin:0">Ta en bild eller skärmbild av veckoschemat. Vi lägger in tiderna åt dig – du kan inte gå online under skoltid.</p>' : ''}${body}
   <details class="manual"><summary>Ändra tider själv</summary><div class="stack" style="margin-top:8px">
    ${list.map((x, i) => [x, i]).sort((p, q) => ((+p[0].d + 6) % 7) - ((+q[0].d + 6) % 7) || p[0].f.localeCompare(q[0].f)).map(([x, i]) => `<div class="row between"><span>${DAYS[x.d]} ${esc(x.f)}–${esc(x.t)}</span><button class="btn sm bad" data-act="schdel" data-i="${i}">Ta bort</button></div>`).join('')}
    <form class="stack" data-form="schAdd"><div class="dpick" role="group" aria-label="Dagar">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="dchip"><input type="checkbox" name="d" value="${d}"${d >= 1 && d <= 5 ? ' checked' : ''}><span>${DAYS[d]}</span></label>`).join('')}</div><div class="row"><input class="i" type="time" name="f" value="08:00" style="width:auto" aria-label="Från"><input class="i" type="time" name="t" value="15:00" style="width:auto" aria-label="Till"><button class="btn">Lägg till</button></div></form></div></details></div>`;
}
function verifyGate() { const v = S.d.verifications[S.uid] || {}; const id = idState(S.uid);
  const row = (ok, t, sub) => `<li class="${ok ? 'done' : ''}"><span class="n">${ok ? '✓' : '…'}</span><div class="grow"><strong>${t}</strong><span class="mute small">${sub}</span></div></li>`;
  return `<div class="card stack vgate"><div class="row" style="gap:12px;align-items:flex-start"><span style="font-size:34px" aria-hidden="true">🔒</span><div class="grow"><h2 style="margin:0">Snart kan du börja jobba</h2><p class="mute small" style="margin:4px 0 0">Innan du kan gå online, visa intresse och bli bokad behöver ${SCHEDULE_ON ? 'du lägga in ditt skolschema, och ' : ''}Joxat verifierar din skola och ditt ID. Det skyddar både dig och kunderna.</p></div></div>
   <ol class="idsteps">${SCHEDULE_ON ? row(hasSched(S.uid), 'Skolschema inlagt', hasSched(S.uid) ? 'Klart' : 'Ladda upp en bild av ditt schema här nedanför.') : ''}${row(v.schoolVerified, 'Skola verifierad', v.schoolVerified ? 'Klart' : 'Joxat kontrollerar att du går på skolan du har angett.')}${row(id === 'ok', 'ID verifierat', id === 'ok' ? 'Klart' : id === 'pending' ? 'Vi granskar dina bilder.' : id === 'rejected' ? 'Nekades – skicka nya bilder under Profil.' : 'Fota ditt ID och ta en selfie under Profil.')}</ol>
   ${!SCHEDULE_ON || hasSched(S.uid) ? '' : schedCard(true)}${v.schoolVerified && idState(S.uid) === 'ok' ? '' : `<a class="btn ${!SCHEDULE_ON || hasSched(S.uid) ? 'pri ' : ''}big" href="#joxare-profile">Gå till Profil</a>`}</div>`; }
function idState(uid) { const v = S.d.verifications[uid] || {}; const c = uid === S.uid ? (S.idcheck || {}) : ((S.ui.pnr || {})[uid] || {});
  if (v.idVerified) return 'ok'; if (v.idRejectedAt && (!c.idSentAt || v.idRejectedAt > c.idSentAt)) return 'rejected'; if (c.idSentAt) return 'pending'; return 'todo'; }
const ID_IC = {
  ok: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 9.5C8 19.3 5 15.5 5 11V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
  wait: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  id: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M6 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14.5 10h3.5M14.5 13.5h2.5"/></svg>'
};
function idCard() {
  const v = S.d.verifications[S.uid] || {}; const c = S.idcheck || {}; const st = idState(S.uid);
  if (st === 'ok') return `<div class="idcard ok"><span class="ic" aria-hidden="true">${ID_IC.ok}</span><div class="grow"><strong>Identitet verifierad</strong><span class="mute small">Kunderna ser att ditt ID är kontrollerat av Joxat.</span></div><span class="pill ok">Klar</span></div>`;
  if (!HOSTED) return `<div class="idcard"><span class="ic" aria-hidden="true">${ID_IC.id}</span><div class="grow"><strong>Verifiera din identitet på joxat.se</strong><span class="mute small">ID-bilder laddas bara upp i den riktiga appen, där de sparas privat.</span></div></div>`;
  if (st === 'pending') return `<div class="idcard wait"><span class="ic" aria-hidden="true">${ID_IC.wait}</span><div class="grow"><strong>Vi granskar ditt ID</strong><span class="mute small">Skickat ${fmtDT(c.idSentAt)}. Du får en notis när Joxat har kontrollerat bilderna.</span></div></div>`;
  const step = (n, done, t, sub, inp) => `<li class="${done ? 'done' : ''}"><span class="n">${done ? '✓' : n}</span><div class="grow"><strong>${t}</strong><span class="mute small">${sub}</span>${inp}</div></li>`;
  const pick = (k, cap, has) => has ? `<div class="idthumb"><img src="${blob(has)}" alt=""><label class="btn sm">Ta om<input type="file" accept="image/png,image/jpeg,image/webp" capture="${cap}" data-change="idimg" data-k="${k}" hidden></label></div>`
    : `<label class="drop small"><span class="em" aria-hidden="true">📷</span>Ta bild<input type="file" accept="image/png,image/jpeg,image/webp" capture="${cap}" data-change="idimg" data-k="${k}" hidden></label>`;
  const auto = !!(HOSTED && HOSTED.diditStart);
  const manual = `<ol class="idsteps">
    ${step(1, !!c.idFront, 'Fotografera din ID-handling', 'Körkort, pass eller nationellt ID-kort. Hela framsidan ska synas, utan reflexer.', pick('idFront', 'environment', c.idFront))}
    ${step(2, !!c.idSelfie, 'Ta en selfie med ID-handlingen', 'Håll ID-handlingen bredvid ansiktet så att både du och kortet syns tydligt.', pick('idSelfie', 'user', c.idSelfie))}
    ${step(3, false, 'Skicka in', 'Joxat jämför bilderna med ditt namn och personnummer.', `<button class="btn pri" data-act="idsend" ${c.idFront && c.idSelfie ? '' : 'disabled'}>Skicka för granskning</button>`)}
   </ol>
   <p class="mute small">Bilderna syns bara för dig och Joxats administratör. De visas aldrig för kunder.</p>`;
  const rej = st === 'rejected' ? `<div class="note bad small"><strong>ID-kontrollen gick inte igenom.</strong> ${esc(v.idRejected || 'Försök igen.')}</div>` : '';
  if (auto) {
    if (S.ui.idvWait === undefined) S.ui.idvWait = /[?&]idv=klar/.test(location.search);
    return `<div class="card stack"><h2>Verifiera din identitet</h2>${rej}
     ${S.ui.idvWait && !v.idVerified ? '<div class="note small">Vi kontrollerar din legitimation. Sidan uppdateras själv.</div>' : ''}
     <p class="mute small">Fota din legitimation och ta en selfie. Tar två minuter.</p>
     <button class="btn pri big" data-act="diditgo" ${S.busy ? 'disabled' : ''}>Verifiera med legitimation</button>
     <details class="idalt" ${S.ui.idvOff ? 'open' : ''}><summary class="mute small">Fungerar det inte? Skicka bilder till Joxat i stället</summary><p class="small" style="margin:8px 0 0"><strong>Annat sätt:</strong> ta två bilder här, så kontrollerar Joxat dem själva. Det tar lite längre tid.</p>${manual}</details></div>`;
  }
  return `<div class="card stack"><h2>Verifiera din identitet</h2>${st === 'rejected' ? `<div class="note bad small"><strong>Bilderna godkändes inte.</strong> ${esc(v.idRejected || 'Ta nya bilder och skicka igen.')}</div>` : '<p class="mute small">Kunderna litar mer på joxare med verifierat ID. Det tar två minuter.</p>'}${manual}</div>`;
}
function wProfile() {
  const me = S.d.workers[S.uid]; const v = S.d.verifications[S.uid] || {}; const r = workerRate(S.uid);
  return `<div class="stack"><div class="row">${avatar(me, 0, 'lg')}<div><h1>${esc(me.firstName)} ${esc(myLastName('joxare'))}</h1><p class="mute">${esc(me.school)}</p>
   <div class="row" style="margin-top:6px">${v.idVerified && v.schoolVerified ? '<span class="pill ok">Verifierad</span>' : `<span class="pill ${v.idVerified ? 'ok' : 'warn'}">${v.idVerified ? 'ID klart' : 'ID saknas'}</span><span class="pill ${v.schoolVerified ? 'ok' : 'warn'}">${v.schoolVerified ? 'Skola klar' : 'Skola ej klar'}</span>`}</div></div></div>
  ${v.idVerified ? '' : idCard()}
  <div class="card row between"><div><p class="mute small">Ditt timpris</p><strong style="font-family:var(--dfont);font-size:26px">${r.rate} kr/h</strong></div><div style="text-align:right"><span class="stars">${stars(r.avg)}</span><p class="small mute">${r.n ? r.avg.toFixed(1) + ' · ' + r.n + (r.n === 1 ? ' omdöme' : ' omdömen') : 'Inga omdömen än'} · ${r.done} jobb</p></div></div>
  
  ${!me.photo || !me.cv ? `<div class="note warn small">${!me.photo ? 'Profilbild saknas. ' : ''}${!me.cv ? 'CV saknas. ' : ''}Lägg till under Redigera profil.</div>` : ''}
  <details class="card editbox" ${S.ui.editOpen || !me.photo || !me.cv ? 'open' : ''}><summary><h2>Redigera profil</h2></summary><div class="stack" style="margin-top:12px"><div class="row"><label class="btn sm">${me.photo ? 'Byt profilbild' : 'Ladda upp profilbild'}<input type="file" accept="image/png,image/jpeg,image/webp" data-change="wphoto" hidden></label>
   <label class="btn sm">${me.cv ? 'Byt CV' : 'Ladda upp CV'}<input type="file" accept="application/pdf" data-change="wcv" hidden></label></div>${me.cv ? `<a class="hint" href="${blob(me.cv)}" target="_blank" rel="noopener">Visa nuvarande CV</a>` : ''}</div>
  <form class="stack" data-form="wProfile" style="margin-top:12px">
   ${schoolSelect(me.school)}
   ${ortSelect(me.ort || '', 'Var bor du?')}
   <label class="f">Bio<textarea class="i" name="bio" maxlength="400">${esc(me.bio || '')}</textarea></label>
   <label class="f">Studieprogram<input class="i" name="program" value="${esc(me.program || '')}"></label>
   <label class="switch"><span>Visa studieprogram</span><input type="checkbox" name="showProgram" ${me.showProgram ? 'checked' : ''}></label>
   <button class="btn pri" ${S.busy ? 'disabled' : ''}>Spara</button></form></div></details>
  <div class="sec"><h2>Omdömen</h2>${reviewList(r.list)}</div></div>`;
}
function reviewList(list) { return list.length ? list.sort((a, b) => b.at - a.at).map(x => `<div class="card"><span class="stars">${stars(x.stars)}</span> <span class="mute small">${fmtD(x.at)}</span>${x.text ? `<p style="margin-top:4px">${esc(x.text)}</p>` : ''}</div>`).join('') : '<div class="empty">Inga omdömen än.</div>'; }
function wSettings() {
  const me = S.d.workers[S.uid]; const pm = modePref('joxare');
  return `<div class="stack"><h1>Inställningar</h1>
  ${schedCard()}
  ${wTeamsCard()}
  ${lovCard()}
  <form class="card stack" data-form="changePw" data-app="joxare"><h2>Byt lösenord</h2><label class="f">Nuvarande lösenord<input class="i" name="cur" type="password" autocomplete="current-password"></label><div class="grid2"><label class="f">Nytt lösenord<input class="i" name="pw" type="password" autocomplete="new-password"></label><label class="f">Bekräfta<input class="i" name="pw2" type="password" autocomplete="new-password"></label></div><button class="btn">Byt lösenord</button></form>
  ${modeCard('joxare', pm)}${supportCard('joxare')}
  <div class="card stack"><h2>Info</h2><div class="row"><button class="btn sm" data-act="page" data-p="faq">Vanliga frågor</button><button class="btn sm" data-act="page" data-p="villkor">Villkor</button><button class="btn sm" data-act="page" data-p="integritet">Integritet</button></div></div>
  <button class="btn big bad" data-act="logout" data-app="joxare">Logga ut</button></div>`;
}

/* =====================================================================
   OVERLAYS
   ===================================================================== */
// Ark: bakgrunden blir suddig och går inte att trycka på. Stäng med knappen (eller Esc).
// opts.full = nästan helskärm; opts.back = { act, attrs } ger en Tillbaka-knapp i stället för krysset.
function sheet(title, body, opts = {}) {
  const head = opts.back ? `<button class="backbtn" data-act="${opts.back.act}" ${opts.back.attrs || ''}>${I.back} Tillbaka</button><h2>${esc(title)}</h2>` : `<h2>${esc(title)}</h2><button class="iconbtn" data-act="close" aria-label="Stäng">${I.x}</button>`;
  return `<div class="ov" data-act="ovbg"><div class="sheet${opts.full ? ' full' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-h">${head}</div>${body}</div></div>`;
}
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function drawOv() {
  const o = S.ov; const root = $('#overlay-root');
  if (!o) {
    // mjuk stängning: rutan glider ner och bakgrunden tonar ut innan den tas bort
    const ov = root.querySelector('.ov');
    if (ov && !ov.classList.contains('closing') && !RM()) {
      ov.classList.add('closing'); root.dataset.ovk = '';
      clearTimeout(drawOv.t); drawOv.t = setTimeout(() => { if (!S.ov) { setHTML(root, ''); document.documentElement.classList.remove('ovlock'); } }, 230);
      return;
    }
    if (!ov || RM()) { setHTML(root, ''); document.documentElement.classList.remove('ovlock'); }
    return;
  }
  clearTimeout(drawOv.t);
  const f = OV[o.type]; const html = f ? f(o) : '';
  const key = o.type + ':' + (o.id || o.key || '');
  const cur = root.querySelector('.ov:not(.closing) .sheet');
  if (cur && html && root._html !== html) {
    // samma ruta ritas om (ny data): byt bara innehållet – ingen ny inglidning, scroll och fokus behålls
    const tpl = document.createElement('template'); tpl.innerHTML = html;
    const nsh = tpl.content.querySelector('.sheet');
    if (nsh) {
      const same = root.dataset.ovk === key;
      const ae = document.activeElement; const inSheet = ae && cur.contains(ae);
      const fk = inSheet ? (ae.name ? `[name="${CSS.escape(ae.name)}"]` : ae.id ? '#' + CSS.escape(ae.id) : null) : null;
      const sel = inSheet && 'selectionStart' in ae ? [ae.selectionStart, ae.selectionEnd] : null; const val = inSheet && 'value' in ae ? ae.value : null;
      const top = cur.scrollTop;
      cur.className = nsh.className; cur.setAttribute('aria-label', nsh.getAttribute('aria-label') || '');
      cur.innerHTML = nsh.innerHTML; root._html = html; root.dataset.ovk = key;
      if (same) cur.scrollTop = top; else { cur.scrollTop = 0; if (!RM()) { cur.classList.remove('swap'); void cur.offsetWidth; cur.classList.add('swap'); } }
      if (fk) { const n = cur.querySelector(fk); if (n) { n.focus({ preventScroll: true }); if (sel && n.value === val) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
      try { initOsm(cur); } catch (e) {}
      document.documentElement.classList.add('ovlock');
      if (o.type === 'job') { const c = $('#chatlist'); if (c) c.scrollTop = c.scrollHeight; }
      return;
    }
  }
  setHTML(root, html); root.dataset.ovk = key; document.documentElement.classList.add('ovlock');
  if (o.type === 'job') { const c = $('#chatlist'); if (c) c.scrollTop = c.scrollHeight; }
}
const OV = {
  notifs() {
    const app = appOf(route()); const list = S.notifs.filter(n => n.app === app).sort((a, b) => b.at - a.at).slice(0, 50);
    return sheet('Notiser', `<div class="stack">${list.length ? `<button class="btn sm" data-act="readall" style="align-self:flex-end">Markera alla som lästa</button>` + list.map(n => `<button class="card tap" data-act="notif" data-id="${n.id}" style="${n.read ? 'opacity:.65' : ''}"><p>${n.read ? '' : '<span class="dot" style="display:inline-block;margin-right:6px"></span>'}${esc(n.text)}</p><p class="mute small">${fmtDT(n.at)}</p></button>`).join('') : '<div class="empty">Inga notiser.</div>'}</div>`);
  },
  page(o) { const [t, b] = INFO[o.p]; return sheet(t, `<div class="prose">${b}</div>`); },
  worker(o) {
    const w = wById(o.id); if (!w) return sheet('Joxare', '<div class="empty">Profilen finns inte.</div>');
    const r = workerRate(o.id); const v = vById(o.id);
    return sheet(pubName(w), `<div class="stack"><div class="row">${avatar(w, 0, 'lg')}<div><h2>${esc(pubName(w))}</h2><p class="mute">${esc(w.school)}${w.showProgram && w.program ? ' · ' + esc(w.program) : ''}</p><p><span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) + ' (' + r.n + ')' : 'på Joxat'}</p></div></div>
     <div class="row"><span class="pill">${r.rate} kr/h</span><span class="pill">${r.done} ${r.done === 1 ? 'klart jobb' : 'klara jobb'}</span><span class="pill ${v.idVerified ? 'ok' : 'warn'}">${v.idVerified ? 'ID verifierat' : 'ID ej verifierat'}</span><span class="pill ${v.schoolVerified ? 'ok' : 'warn'}">${v.schoolVerified ? 'Skola verifierad' : 'Skola ej verifierad'}</span></div>
     ${w.bio ? `<div class="card"><h3>Om mig</h3><p style="margin-top:4px">${esc(w.bio)}</p></div>` : ''}
     ${w.cv ? `<a class="btn" href="${blob(w.cv)}" target="_blank" rel="noopener">Öppna CV (PDF)</a>` : ''}
     <h3>Omdömen</h3>${reviewList(r.list)}</div>`);
  },
  customer(o) {
    const c = S.d.customers[o.id]; const r = rating(o.id, 'joxare');
    return sheet('Kundprofil', `<div class="stack"><div class="row">${avatar(c, 1, 'lg')}<div><h2>${esc(pubName(c))}</h2><p><span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) + ' (' + r.n + ')' : 'på Joxat'}</p>${trustFacts('kund', o.id)}</div></div><h3>Omdömen från joxare</h3>${reviewList(r.list)}</div>`);
  },
  wjob(o) {
    const x = L(o.id); if (!x) return sheet('Jobb', '<div class="empty">Jobbet finns inte längre.</div>');
    const c = catOf(x.cat); const cu = S.d.customers[x.customerId]; const r = rating(x.customerId, 'joxare');
    const it = S.interests.find(i => i.listingId === x.id && i.workerId === S.uid); const saved = (S.priv.saved || {})[x.id];
    const me = S.d.workers[S.uid]; const school = x.when === 'scheduled' && inSchool(me, x.startAt);
    return sheet(x.tpl || c.name, `<div class="stack">${x.img ? `<img class="jobimg" src="${blob(x.img)}" alt="Bild på jobbet">` : `<div style="font-size:44px" aria-hidden="true">${c.em}</div>`}
     <p>${esc(x.desc)}</p>
     <dl class="kv"><dt>Datum/tid</dt><dd>${x.when === 'now' ? 'Så snart som möjligt' : fmtDT(x.startAt)}</dd><dt>Uppskattad tid</dt><dd>${fmtDur(x.dur)}</dd><dt>Plats</dt><dd>Växjö <span class="mute small">(exakt adress visas när kunden valt dig)</span></dd><dt>Krav</dt><dd>${esc(photoLabel(x.photoMode))}</dd><dt>Ditt pris</dt><dd>${workerRate(S.uid).rate} kr/h · ≈ ${kr(workerRate(S.uid).rate * x.dur * (1 - COMMISSION))} till dig efter ${Math.round(COMMISSION * 100)} % avgift</dd></dl>
     <button class="card tap" data-act="ov" data-type="customer" data-id="${esc(x.customerId)}"><div class="row">${avatar(cu)}<div class="grow"><strong>${esc(pubName(cu))}</strong><p class="small"><span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) + ' · ' + r.n + (r.n === 1 ? ' omdöme' : ' omdömen') : 'på Joxat'}</p>${trustFacts('kund', x.customerId)}</div><span class="mute small">Visa profil</span></div></button>
     ${x.status === 'open' && x.customerId !== S.uid ? trustStrip('joxare') : ''}
     ${x.customerId === S.uid ? '<div class="note">Det här är din egen annons från kundappen.</div>' : ''}
     ${school ? '<div class="note warn">Tiden krockar med ditt skolschema.</div>' : ''}
     ${x.status !== 'open' ? '<div class="note">Jobbet är inte längre öppet.</div>'
      : it && it.state !== 'rejected' ? `<div class="note">${it.state === 'waitlist' ? 'Kunden har satt dig på väntelistan.' : 'Du har visat intresse. Kunden väljer bland de intresserade.'}</div><button class="btn" data-act="withdraw" data-id="${x.id}">Ta tillbaka intresse</button>`
      : it ? '<div class="note">Kunden valde någon annan den här gången.</div>'
      : !workerOk(S.uid) ? `<div class="note">${NOT_OK_MSG}</div>` : `<button class="btn pri big" data-act="interest" data-id="${x.id}" ${S.busy ? 'disabled' : ''}>Visa intresse</button><button class="btn" data-act="save" data-id="${x.id}">${saved ? 'Ta bort från väntelistan' : 'Spara till väntelistan'}</button>`}</div>`);
  },
  choose(o) {
    const x = L(o.id); if (!x) return sheet('Välj joxare', '');
    const pool = S.interests.filter(i => i.listingId === x.id && ['interested', 'waitlist'].includes(i.state)).sort((a, b) => (a.state === 'waitlist') - (b.state === 'waitlist') || a.at - b.at);
    if (x.status !== 'open') return sheet('Välj joxare', `<div class="note">${x.workerId ? 'Du har valt ' + esc(pubName(S.d.workers[x.workerId])) + '.' : 'Annonsen är inte öppen.'}</div><button class="btn big" data-act="ov" data-type="job" data-id="${x.id}" style="margin-top:12px">Till bokningen</button>`);
    if (!pool.length) return sheet('Välj joxare', `<div class="empty">Ingen har visat intresse än. Den här vyn uppdateras direkt när någon gör det – du kan också stänga och välja senare via notisen.</div>${x.customerId === S.uid && x.status === 'open' ? `<button class="btn big" data-act="ledit" data-id="${x.id}">Redigera annonsen</button>` : ''}`);
    const [a, b] = pool; const card = (i, back) => { const w = S.d.workers[i.workerId]; const r = workerRate(i.workerId); return `<div class="swcard ${back ? 'back' : ''}" ${back ? '' : `data-swipe="pick" data-id="${esc(i.workerId)}" data-lid="${x.id}"`}><div class="ph">${w?.photo ? `<img src="${blob(w.photo)}" alt="">` : ''}</div>
      <span class="stamp yes">VÄLJ</span><span class="stamp no">NEJ</span><span class="stamp up">VÄNTELISTA</span>
      <div class="info"><h2>${esc(pubName(w))}</h2><p><span class="stars">${stars(r.avg)}</span> ${r.n ? r.avg.toFixed(1) + ' (' + r.n + ')' : ''} · <strong>${r.rate} kr/h</strong></p><p class="small" style="opacity:.85">${esc(w?.school || '')}${i.state === 'waitlist' ? ' · på väntelistan' : ''}</p>${trustFacts('joxare', i.workerId)}</div></div>`; };
    return sheet('Välj joxare', `${needsInline('väljer joxare')}<p class="mute small">${pool.length} ${pool.length === 1 ? 'intresserad' : 'intresserade'} för ${esc(x.tpl || catOf(x.cat).name)}</p><div class="deck" id="deck">${b ? card(b, 1) : ''}${card(a)}</div>
     <div class="actions">${actBtn('no', 'pick', 'left', a.workerId, x.id, I.x, '← Svep vänster', 'Nej tack')}${actBtn('up', 'pick', 'up', a.workerId, x.id, I.up, '↑ Svep upp', 'Väntelista')}${actBtn('down', 'pick', 'down', a.workerId, x.id, I.down, '↓ Svep ner', 'Hela profilen')}${actBtn('yes', 'pick', 'right', a.workerId, x.id, I.check, '→ Svep höger', 'Välj')}</div>
     ${trustStrip('kund')}
     <button class="btn big" data-act="close" style="margin-top:12px">Välj senare</button>`);
  },
  svc(o) {
    const c = catOf(o.id);
    return sheet(c.name, `<div class="stack"><p class="mute">${c.tpl.length ? 'Välj det jobb som passar bäst. Hittar du inget? Välj Övrigt och skriv själv.' : 'Skriv själv vad du behöver hjälp med.'}</p>
     <div class="grid2">${c.tpl.map(t => `<button class="cat" data-act="svcpick" data-cat="${c.id}" data-tpl="${esc(t)}"><span class="em" aria-hidden="true">${tplEm(c, t)}</span>${esc(t)}</button>`).join('')}
     <button class="cat other" data-act="svcpick" data-cat="${c.id}" data-tpl="" data-other="1"><span class="em" aria-hidden="true">✏️</span>Övrigt<span class="small mute">Skriv själv</span></button></div></div>`, { full: true, back: { act: 'close' } });
  },
  svcdesc(o) {
    const c = catOf(o.id); const prev = S.ui.nl && S.ui.nl.cat === c.id && (o.other ? S.ui.nl.other : S.ui.nl.tpl === o.tpl) ? S.ui.nl : {};
    return sheet(o.other ? 'Övrigt' : o.tpl, `<form class="stack" data-form="svcDesc" data-cat="${c.id}" data-tpl="${esc(o.tpl || '')}" data-other="${o.other ? 1 : ''}" novalidate>
     <p class="mute small">${esc(c.name)}</p>
     ${o.other ? `<label class="f"><span class="fq">Vad behöver du hjälp med?</span><input class="i" name="title" maxlength="60" placeholder="t.ex. Bära in julgranen" value="${esc(prev.tpl || '')}" required></label>` : ''}
     <label class="f"><span class="fq">Vad ska göras?</span><span class="hint">Skriv några ord så att joxaren vet vad som väntar.</span><textarea class="i" name="desc" maxlength="800" required placeholder="t.ex. ”Gräsmattan på framsidan, ungefär 100 kvadratmeter.”">${esc(prev.desc || '')}</textarea></label>
     ${c.q && !o.other ? `<label class="f"><span class="fq">${esc(c.q)}</span> <span class="hint">Frivilligt</span><input class="i" name="follow" maxlength="120" value="${esc(prev.follow || '')}"></label>` : ''}
     <p class="err" role="alert" data-err></p>
     <button class="btn pri big">Fortsätt</button><p class="mute small" style="text-align:center">Nästa steg: bild, adress, dag och tid.</p></form>`, { full: true, back: { act: 'newcat', attrs: `data-cat="${c.id}"` } });
  },
  job(o) { return jobSheet(o); },
  gate(o) {
    const x = L(o.id); if (!x) return '';
    const head = (t) => `<div class="ov"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(t)}"><div class="sheet-h"><h2>${esc(t)}</h2></div>`;
    const title = esc(x.tpl || catOf(x.cat).name);
    if (o.t === 'choice') return head('Vem tar bilder på jobbet?') + `<div class="stack"><p>Koden stämmer för <strong>${title}</strong>. Välj vem som tar en bild före och efter jobbet, så finns det bevis om något blir fel.</p>
      ${PHOTO_CHOICES.map(m => `<button class="card tap choice" data-act="setphoto" data-id="${x.id}" data-v="${m}"><strong>${PHOTO[m]}</strong><p class="mute small">${PHOTO_DESC[m]}</p></button>`).join('')}
      <p class="mute small">Bilderna är privata.</p>${skipBtn(x, o.role)}</div></div></div>`;
    if (o.t === 'pay') return head('Dags att betala') + `<div class="stack"><p>Jobbet <strong>${title}</strong> är klart. Swisha nu till Joxat för att avsluta bokningen.</p>
      <div class="card stack" style="text-align:center"><p class="mute small">Att betala</p><p class="bigamt">${kr(x.pay.price)}</p><p class="mute small">${esc(priceNote(x))}</p></div>
      ${swishButton(x)}
      <button class="btn pri big" data-act="payrep" data-id="${x.id}">Jag har swishat</button>
      <p class="mute small">Problem? Mejla ${esc(SUPPORT_EMAIL)}.</p>${skipBtn(x, o.role)}</div></div></div>`;
    if (o.t === 'decide') return head('Vill du godkänna avslut?') + `<div class="stack"><p>Joxaren vill avsluta <strong>${title}</strong>.</p>${isJob(x) && x.pay ? `<div class="note">Joxaren har arbetat ${fmtDur(workedMin(x) / 60)}. Slutpris: <strong>${kr(ratePrice(x.pay.rate, workedMin(x)))}</strong> (minst 1 timme).</div>` : ''}
      <button class="btn pri big" data-act="decide" data-id="${x.id}" data-v="yes">JA – godkänn avslut</button><button class="btn big" data-act="decide" data-id="${x.id}" data-v="no">NEJ – inte klart</button>
      <p class="mute small">${x.photoMode && x.photoMode !== 'none' ? 'Vid JA öppnas kameran för efter-bild enligt bildvalet.' : 'Vid JA avslutas jobbet.'} Vid NEJ fortsätter joxaren arbeta.</p>${skipBtn(x, o.role)}</div></div></div>`;
    const before = o.kind === 'before';
    return head(before ? 'Före-bild' : 'Efter-bild') + `<div class="stack"><p>Ta en bild på jobbet <strong>${before ? 'innan ni börjar' : 'när det är klart'}</strong>. Bilden syns bara för dig.</p>
      <div class="cam" id="camwrap"><video id="camv" playsinline muted autoplay></video></div>
      <button class="btn pri big" id="snap" data-act="snap" data-id="${x.id}" data-kind="${o.kind}" disabled>Ta bild</button>
      <div id="camfb" hidden class="stack"><label class="btn pri big">Öppna kameran<input type="file" accept="image/*" capture="environment" data-change="camfile" data-id="${x.id}" data-kind="${o.kind}" hidden></label></div>
      <p class="mute small" id="camst" role="status">Startar kameran…</p>
      <p class="mute small">Bilden måste tas med kameran.</p>${skipBtn(x, o.role)}</div></div></div>`;
  },
  review(o) {
    const x = L(o.id); const role = myRole(x); const other = role === 'kund' ? S.d.workers[x.workerId] : S.d.customers[x.customerId];
    return sheet('Lämna omdöme', `<form class="stack" data-form="review" data-id="${x.id}"><p>Hur gick jobbet med <strong>${esc(pubName(other))}</strong>?</p>
     <div class="row" role="radiogroup" aria-label="Betyg">${[1, 2, 3, 4, 5].map(n => `<label style="cursor:pointer"><input type="radio" name="stars" value="${n}" ${n === 5 ? 'checked' : ''} style="position:absolute;opacity:0"><span class="btn sm" style="font-size:20px">${'★'.repeat(n)}</span></label>`).join('')}</div>
     <label class="f">Kommentar <span class="hint">Valfritt</span><textarea class="i" name="text" maxlength="500"></textarea></label>
     <button class="btn pri big">Skicka omdöme</button><button type="button" class="btn" data-act="close">Senare</button></form>`);
  },
  ticket(o) {
    const app = appOf(route()); const rel = S.listings.filter(x => myRole(x));
    return sheet(o.kind === 'complaint' ? 'Rapportera ett problem' : 'Skriv till kundtjänst', `<form class="stack" data-form="ticket" data-kind="${o.kind}">
     ${o.kind === 'complaint' || rel.length ? `<label class="f">Bokning ${o.kind === 'complaint' ? '' : '<span class="hint">Valfritt</span>'}<select class="i" name="lid">${o.kind === 'complaint' ? '' : '<option value="">Ingen</option>'}${rel.map(x => `<option value="${x.id}" ${o.lid === x.id ? 'selected' : ''}>${esc(x.tpl || catOf(x.cat).name)} – ${fmtD(x.startAt)}</option>`).join('')}</select></label>` : ''}
     <label class="f"><span class="fq">Vad gäller det?</span><select class="i" name="subject" required>${(o.kind === 'complaint' ? ['Joxaren/kunden kom inte', 'Jobbet blev inte gjort som avtalat', 'Något gick sönder', 'Betalning', 'Otrevligt bemötande', 'Annat'] : TOPICS).map(t => `<option ${t === o.topic ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
     <label class="f"><span class="fq">Berätta mer</span><span class="hint">${o.topic === 'Ta bort mitt konto' ? 'Skriv gärna varför. Vi bekräftar här i appen när kontot är borttaget.' : 'Beskriv vad som hänt så hjälper vi dig snabbare.'}</span><textarea class="i" name="body" maxlength="2000" required></textarea></label>
     <input type="hidden" name="app" value="${app}"><button class="btn pri big">Skicka</button><p class="mute small">Du kan också mejla ${esc(SUPPORT_EMAIL)}.</p></form>`);
  },
  mytickets() {
    return sheet('Mina ärenden', S.tickets.length ? `<div class="stack">${S.tickets.sort((a, b) => b.at - a.at).map(t => `<div class="card stack"><div class="row between"><strong>${esc(t.subject)}</strong><span class="pill ${t.status === 'answered' ? 'ok' : ''}">${t.type === 'complaint' ? 'Klagomål · ' : ''}${t.status === 'answered' ? 'Besvarat' : t.status === 'closed' ? 'Stängt' : 'Öppet'}</span></div><p>${esc(t.body)}</p>${(t.replies || []).map(r => `<div class="note"><strong>${r.by === 'admin' ? 'Joxat support' : 'Du'}:</strong> ${esc(r.text)}<br><span class="mute small">${fmtDT(r.at)}</span></div>`).join('')}</div>`).join('')}</div>` : '<div class="empty">Inga ärenden.</div>');
  },
  receipt(o) {
    const x = L(o.id); const w = S.d.workers[x.workerId]; const p = x.pay; const pd = paidOf(x.id);
    const txt = `Joxat Sweden – ${x.tpl || catOf(x.cat).name}\n${fmtDT(x.startedAt || x.startAt)}\nJoxare: ${pubName(w)}\n${p ? `Pris: ${kr(p.price)} (varav avgift ${kr(p.fee)})\nReferens: ${p.ref}\n${pd ? 'Betald ' + fmtD(pd.at) + ' via Swish' : 'Ej betald'}` : 'Inget pris satt'}`;
    return sheet('Kvitto', `<div class="card stack"><h3>${esc(x.tpl || catOf(x.cat).name)}</h3><dl class="kv"><dt>Joxare</dt><dd>${esc(pubName(w))}</dd><dt>Datum</dt><dd>${fmtDT(x.startedAt || x.startAt)}</dd><dt>Avslutat</dt><dd>${fmtDT(x.doneAt)}</dd><dt>Uppskattad tid</dt><dd>${fmtDur(x.dur)}</dd>${p ? `<dt>Pris</dt><dd>${kr(p.price)}</dd><dt>Varav plattformsavgift</dt><dd>${kr(p.fee)}</dd><dt>Referens</dt><dd>${esc(p.ref)}</dd>` : ''}<dt>Betalning</dt><dd>${pd ? `Betald via Swish ${fmtD(pd.at)}` : p ? 'Ej bekräftad än' : 'Inget pris satt'}</dd></dl>
     ${pd ? '' : '<div class="note warn small">Betalningen är inte bekräftad – detta är ännu inte ett betalningskvitto.</div>'}<button class="btn" data-act="copy" data-text="${esc(txt)}">Kopiera</button></div>`);
  },
  jobcv() {
    const me = S.d.workers[S.uid]; const done = S.listings.filter(x => x.workerId === S.uid && x.status === 'done'); const r = workerRate(S.uid);
    const byCat = {}; done.forEach(x => { const n = catOf(x.cat).name; byCat[n] = (byCat[n] || 0) + 1; });
    const txt = `${me.firstName} ${myLastName('joxare')}\n${me.school}${me.program ? ' – ' + me.program : ''}\n\nErfarenhet via Joxat Sweden (Växjö)\n${Object.entries(byCat).map(([k, v]) => `• ${k}: ${v} uppdrag`).join('\n')}\nTotalt ${done.length} avslutade och kundgodkända uppdrag${r.n ? `, snittbetyg ${r.avg.toFixed(1)}/5 från ${r.n} ${r.n === 1 ? "omdöme" : "omdömen"}` : ''}.\nPeriod: ${fmtD(Math.min(...done.map(x => x.doneAt)))} – ${fmtD(Math.max(...done.map(x => x.doneAt)))}`;
    return sheet('CV från jobb', `<pre class="card" style="white-space:pre-wrap;font:15px/1.5 "DM Sans",sans-serif">${esc(txt)}</pre><button class="btn pri big" data-act="copy" data-text="${esc(txt)}">Kopiera CV-text</button><p class="mute small">Nedladdning av fil stöds inte i den här miljön – klistra in texten i ditt dokument.</p>`);
  },
  cancel(o) {
    const x = L(o.id); if (!x) return sheet('Avboka', '<div class="empty">Annonsen finns inte längre.</div>'); const role = myRole(x); const info = cancelInfo(x, role);
    return sheet('Avboka', `<form class="stack" data-form="cancel" data-id="${x.id}"><div class="note ${info.late ? 'warn' : ''}">${esc(info.text)}</div>
     ${info.late ? '<label class="f">Orsak (krävs)<textarea class="i" name="reason" required maxlength="300"></textarea></label>' : ''}
     <button class="btn big bad">Bekräfta avbokning</button><button type="button" class="btn" data-act="close">Avbryt</button></form>`);
  }
};
function cancelInfo(x, role) {
  const t = now();
  if (x.status === 'open') return { late: false, text: 'Annonsen tas bort. Inga avgifter.' };
  if (role === 'kund' && x.when === 'now' && t - (x.bookedAt || 0) < REGRET_MS) return { late: false, regret: true, text: 'Du är inom ångerfönstret (3 min). Avbokningen är fri.' };
  const late = x.when === 'now' || (x.startAt - t) < LATE_MS;
  return { late, text: late ? 'Det här är en sen avbokning (nära utsatt tid). Ange en orsak. Upprepade sena avbokningar ger varning. Har du redan swishat kontaktar du kundtjänst för återbetalning.' : 'Avbokningen är mer än 24 timmar före start och är fri.' };
}

/* ---------- payments: Swish to the app, 15 % fee, 85 % to the worker's credits ---------- */
const payRef = lid => 'JX' + lid.slice(-6).toUpperCase();
const paidOf = lid => S.d.paid[lid] || null;
function walletOf(wid) {
  const mine = S.listings.filter(x => x.workerId === wid && paidOf(x.id));
  const earnedL = mine.filter(x => x.status === 'done'); const pendL = mine.filter(x => x.status !== 'done' && x.status !== 'cancelled');
  const earned = earnedL.reduce((a, x) => a + paidOf(x.id).payout, 0); const pending = pendL.reduce((a, x) => a + paidOf(x.id).payout, 0);
  const dec = Object.entries(S.d.payouts).filter(([, p]) => p.workerId === wid);
  const paidOut = dec.filter(([, p]) => p.state === 'paid').reduce((a, [, p]) => a + p.amount, 0);
  const reqs = wid === S.uid ? S.myPayReq : (S.adminReqs || []).filter(r => r.uid === wid);
  const open = reqs.filter(r => !S.d.payouts[r.id]); const requested = open.reduce((a, r) => a + (r.amount || 0), 0);
  return { earned, pending, paidOut, requested, balance: earned - paidOut - requested, earnedL, pendL, open };
}
function swishInfo() { const c = S.cfg || {}; return c.swishNumber ? { nr: c.swishNumber, name: c.swishName || 'Joxat Sweden' } : null; }
function payBlock(x, k) {
  if (['open'].includes(x.status)) return '';
  if (!x.pay) return '<div class="note small">Den här bokningen gjordes innan betalning fanns i appen – inget pris är satt.</div>';
  const p = x.pay; const paid = paidOf(x.id); const rep = (S.myReports || {})[x.id];
  const brk = `<dl class="kv"><dt>Pris</dt><dd><strong>${kr(p.price)}</strong> <span class="mute small">(${p.rate} kr/h × ${isJob(x) && p.final ? fmtDur(p.minutes / 60) : fmtDur(x.dur)})</span></dd><dt>Plattformsavgift ${Math.round(COMMISSION * 100)} %</dt><dd>${kr(p.fee)}</dd><dt>Till joxaren</dt><dd>${kr(p.payout)}</dd><dt>Referens</dt><dd><code>${esc(p.ref)}</code></dd></dl>`;
  if (!k) return `<div class="card stack"><h3>Betalning</h3>${brk}<p class="small">${x.status === 'done' && paid ? `<strong>${kr(paid.payout)} är tillagt i din plånbok.</strong>` : paid ? 'Betalningen är mottagen.' : 'Väntar på kundens betalning.'}</p></div>`;
  if (paid) return `<div class="card stack"><h3>Betalning</h3><p><strong>Betalning mottagen</strong> – ${kr(paid.amount)} den ${fmtD(paid.at)}.</p>${brk}</div>`;
  if (x.status !== 'done' && x.status !== 'cancelled' && !rep) return `<div class="card stack"><h3>Betalning</h3><p class="bigamt">${kr(p.price)}</p><p class="mute small" style="margin-top:-6px">${esc(priceNote(x))} <strong>Du swishar när jobbet är helt klart</strong> – då får du en betalningsförfrågan här i appen.</p>${brk}</div>`;
  if (x.status === 'cancelled') return rep ? `<div class="note warn small">Du angav att du har swishat ${kr(p.price)} för en avbokad bokning. Kontakta kundtjänst (${esc(SUPPORT_EMAIL)}) med referens ${esc(p.ref)} för återbetalning.</div>` : '';
  const sw = swishInfo();
  return `<div class="card stack"><h3>Att betala</h3><p class="bigamt">${kr(p.price)}</p><p class="mute small" style="margin-top:-6px">${esc(priceNote(x))} Betalas till Joxat med Swish.</p>${brk}
   ${rep ? `<div class="note">Du angav ${fmtDT(rep.at)} att du har swishat. Joxat bekräftar när pengarna har kommit in – det syns här och i en notis.</div><button class="btn sm" data-act="payundo" data-id="${x.id}">Jag har inte swishat ändå</button>`
    : sw ? `${swishButton(x)}
     <button class="btn pri big" data-act="payrep" data-id="${x.id}">Jag har swishat</button>`
    : '<div class="note warn">Swish är inte konfigurerat ännu – appens administratör behöver lägga in Joxats Swish-nummer under Admin → Betalningar.</div>'}
   <button class="btn" disabled aria-describedby="cardwhy-${x.id}">Betala med kort</button><p id="cardwhy-${x.id}" class="mute small">${HOSTED ? 'Kortbetalning kommer senare. Betala med Swish så länge.' : 'Kortbetalning kräver ett betalkonto (t.ex. Stripe) och en egen server, och kan inte köras inuti Claude. Betala med Swish så länge.'}</p></div>`;
}

/* ---------- booking sheet (both roles) ---------- */
function jobSheet(o) {
  const x = L(o.id); if (!x) return sheet('Bokning', '<div class="empty">Bokningen finns inte.</div>');
  const role = myRole(x); if (!role) return sheet('Bokning', '<div class="empty">Du är inte deltagare i den här bokningen.</div>');
  const c = catOf(x.cat); const k = role === 'kund'; const w = S.d.workers[x.workerId]; const cu = S.d.customers[x.customerId];
  const other = k ? w : cu; const t = now(); let parts = [];
  // Huvud: bild, rubrik och status – så man direkt ser vilket jobb det gäller
  parts.push(`<div class="jobhead">${x.img ? `<img class="jobimg" src="${blob(x.img)}" alt="Bild på jobbet">` : `<div class="jobem" aria-hidden="true">${c.em}</div>`}
   <div><h3>${esc(x.tpl || c.name)}</h3><div class="row" style="gap:8px;flex-wrap:wrap"><span class="pill ${x.status === 'cancelled' ? 'bad' : x.status === 'done' ? 'ok' : ''}">${STATUS[x.status]}</span><span class="mute small">${x.when === 'now' ? 'Så snart som möjligt' : fmtDT(x.startAt)} · ca ${fmtDur(x.dur)}</span></div></div></div>`);
  if (x.status === 'open' && k) {
    const n = S.interests.filter(i => i.listingId === x.id && ['interested', 'waitlist'].includes(i.state)).length;
    parts.push(n ? `<div class="waitcard ok"><span class="em wc-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span><div class="grow"><strong>${n === 1 ? 'En joxare vill ta jobbet' : n + ' joxare vill ta jobbet'}</strong><span class="mute small">Titta på profilerna och välj den du vill ha.</span></div></div><button class="btn pri big" data-act="ov" data-type="choose" data-id="${x.id}">Välj joxare</button>`
      : `<div class="waitcard"><span class="em wc-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><div class="grow"><strong>Väntar på joxare</strong><span class="mute small">Inget intresse än. Du får en notis.</span></div></div><button class="btn big" data-act="ledit" data-id="${x.id}">Redigera annonsen</button><p class="mute small" style="margin-top:-4px">Du kan ändra annonsen tills en joxare är vald.</p>`);
  }
  if (x.status !== 'open' && x.status !== 'cancelled' && stepOf(x.status) >= 0) parts.push(`<div class="card">${stepper(x)}</div>`);
  if (other && x.status !== 'open') parts.push(`<button class="card tap" data-act="ov" data-type="${k ? 'worker' : 'customer'}" data-id="${esc(k ? x.workerId : x.customerId)}"><div class="row">${avatar(other)}<div class="grow"><strong>${esc(pubName(other))}</strong><p class="mute small">${k ? esc(w.school) + ' · ' + workerRate(x.workerId).rate + ' kr/h' : 'Kund'}</p></div></div></button>`);
  parts.push(`<div class="card stack"><h3 class="sub">Om jobbet</h3><p>${esc(x.desc)}</p>${x.follow ? `<p class="mute small">${esc(c.q)} <strong>${esc(x.follow)}</strong></p>` : ''}
   <dl class="kv"><dt>Var</dt><dd>${k || x.status !== 'open' ? esc(x.address) : 'Växjö (exakt adress visas när du blivit vald)'}</dd><dt>När</dt><dd>${x.when === 'now' ? 'Så snart som möjligt' : fmtDT(x.startAt)}</dd><dt>Hur länge</dt><dd>ca ${fmtDur(x.dur)}</dd><dt>Bilder</dt><dd>${esc(photoLabel(x.photoMode))}</dd>${x.pay ? `<dt>Pris</dt><dd>${kr(x.pay.price)}${x.status === 'done' ? ` · ${paidOf(x.id) ? 'Betald' : 'Ej betald än'}` : ''}</dd>` : ''}</dl></div>`);
  { const pb = payBlock(x, k); if (pb) parts.push(pb); }
  // status actions – a guided flow with locks
  if (x.status === 'booked' || x.status === 'onway') {
    if (!k) parts.push(x.status === 'booked' ? `<button class="btn pri big" data-act="onway" data-id="${x.id}">Jag är på väg</button>` : `<button class="btn pri big" data-act="arrived" data-id="${x.id}">Jag är framme</button>`);
    else parts.push(`<div class="note">${x.status === 'booked' ? 'Joxaren har inte startat ännu.' : 'Joxaren är på väg.'}</div>`);
  }
  if (['onway', 'arrived', 'verified', 'started', 'awaiting', 'after'].includes(x.status)) parts.push(locBlock(x, k));
  if (x.status === 'arrived') parts.push(codeBlock(x, k));
  if (['verified', 'started', 'awaiting', 'after'].includes(x.status)) parts.push(flowBlock(x, role));
  if (x.status === 'verified' && !k) { const why = startBlock(x); parts.push(`<button class="btn pri big" data-act="start" data-id="${x.id}" ${why ? 'disabled' : ''}>▶ Starta jobb</button>${why ? `<p class="mute small">${esc(why)}</p>` : ''}`); }
  if (x.status === 'started') parts.push(`<div class="card" style="text-align:center"><p class="mute small">Jobbet startade ${fmtT(x.startedAt)}</p><div class="timer" data-since="${x.startedAt}">00:00:00</div>${isJob(x) && x.pay ? `<p class="mute small" style="margin-top:6px">Pris just nu: <strong class="livep" data-since="${x.startedAt}" data-rate="${x.pay.rate}">${kr(ratePrice(x.pay.rate, workedMin(x)))}</strong> · stiger medan jobbet pågår</p>` : ''}</div>`
    + (k ? '<p class="mute small">När joxaren trycker <strong>Avsluta jobb</strong> får du godkänna med JA eller NEJ.</p>' : `<button class="btn pri big" data-act="endreq" data-id="${x.id}">Avsluta jobb</button>`));
  if (x.status === 'awaiting' && !k) parts.push('<div class="note">Väntar på att kunden svarar JA eller NEJ.</div>');
  if (x.status === 'approved' && !k) parts.push(`<button class="btn pri big" data-act="finish" data-id="${x.id}">Avsluta pass</button>`);
  { const sb = skipBtn(x, role); if (sb) parts.push(sb); }
  parts.push(myPhotoBlock(x, role));
  if (x.status === 'done' && k) parts.push(`<button class="btn" data-act="ov" data-type="receipt" data-id="${x.id}">Visa kvitto</button>`);
  if (x.status === 'cancelled') { const ev = (x.events || []).slice(-1)[0]; parts.push(`<div class="note bad">Avbokad${ev?.reason ? ': ' + esc(ev.reason) : ''}.</div>`); }
  // review
  if (['approved', 'done'].includes(x.status) && !S.reviews.some(r => r.listingId === x.id && r.from === S.uid && r.role === role)) parts.push(`<button class="btn" data-act="ov" data-type="review" data-id="${x.id}">Lämna omdöme</button>`);
  // chat
  if (x.workerId && x.status !== 'open') parts.push(chatBlock(x, role));
  // cancel / noshow / complaint
  const foot = [];
  if (['open', 'booked', 'onway'].includes(x.status)) foot.push(`<button class="btn bad big outline" data-act="ov" data-type="cancel" data-id="${x.id}">${x.status === 'open' ? 'Ta bort annonsen' : 'Avboka'}</button>`);
  if (k && ['booked', 'onway'].includes(x.status) && t > (x.when === 'now' ? (x.bookedAt || 0) + 90 * 60e3 : x.startAt + 30 * 60e3)) foot.push(`<button class="btn bad big outline" data-act="noshow" data-id="${x.id}">Joxaren kom inte</button>`);
  if (!k && x.status === 'arrived' && t > (x.arrivedAt || 0) + 15 * 60e3) foot.push(`<button class="btn bad big outline" data-act="noshow" data-id="${x.id}">Kunden är inte på plats</button>`);
  if (x.status !== 'open') foot.push(`<button class="btn big" data-act="ov" data-type="ticket" data-kind="complaint" data-lid="${x.id}">Rapportera ett problem</button>`);
  if (foot.length) parts.push(`<div class="stack foot">${foot.join('')}</div>`);
  return sheet(k ? (x.status === 'open' ? 'Din annons' : 'Din bokning') : 'Ditt jobb', `<div class="stack">${parts.join('')}</div>`);
}
function startBlock(x) {
  if (!x.photoMode) return 'Kunden väljer först vem som tar bilder.';
  if (!phaseDone(x, 'before')) return 'Före-bilder måste tas innan jobbet kan starta.';
  if (reqLoc() && !locOk(x)) return 'Aktivera livekarta/platsdelning för att kunna starta.';
  return '';
}
function flowBlock(x, role) {
  const k = role === 'kund'; const who = r => r === role ? 'Du' : (r === 'kund' ? 'Kunden' : 'Joxaren');
  const phRow = kind => ['joxare', 'kund'].filter(r => needPhoto(x, r)).map(r => `${hasPh(x, kind, r) ? '✓' : '○'} ${who(r)}`).join(' · ') || 'Inga bilder krävs';
  const st = [['Koden verifierad', true], ['Bildval: ' + photoLabel(x.photoMode), !!x.photoMode], ['Före-bild: ' + (x.photoMode ? phRow('before') : '–'), phaseDone(x, 'before')],
    ['Livekarta: ' + (locOk(x) ? 'aktiv' : reqLoc() ? 'inte aktiv' : 'inte aktiv (krävs inte just nu)'), locOk(x) || !reqLoc()], ['Jobbet pågår', ['started', 'awaiting', 'after'].includes(x.status)],
    ['Kunden godkänner avslut', x.status === 'after'], ['Efter-bild: ' + (x.photoMode ? phRow('after') : '–'), x.status === 'after' && phaseDone(x, 'after')]];
  return `<div class="card stack"><h3>Jobbets steg</h3><ol class="flow">${st.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}">${esc(t)}</li>`).join('')}</ol>${k ? '' : ''}</div>`;
}
function myPhotoBlock(x, role) {
  const mine = (S.myPhotos || []).filter(p => p.listingId === x.id && p.role === role).sort((a, b) => a.at - b.at);
  if (!mine.length) return '';
  return `<div class="card stack"><h3>Dina bilder</h3><p class="mute small">Syns bara för dig – sparas som dokumentation.</p><div class="thumbs">${mine.map(p => `<figure><img src="${blob(p.asset)}" alt="${p.kind === 'before' ? 'Före' : 'Efter'}-bild"><figcaption>${p.kind === 'before' ? 'Före' : 'Efter'} · ${fmtT(p.at)}</figcaption></figure>`).join('')}</div></div>`;
}
const TRACKED = ['onway', 'arrived', 'verified', 'started', 'awaiting', 'after'];
function distM(a, b) { const R = 6371e3, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km';
const ago = t => { const s = Math.max(0, Math.round((now() - t) / 1000)); return s < 60 ? 'nyss' : s < 3600 ? Math.round(s / 60) + ' min sedan' : fmtT(t); };
const mapsLink = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
const navLink = (addr, apple) => apple ? `https://maps.apple.com/?daddr=${encodeURIComponent(addr)}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}`;
/* In-app map in Apple Maps style, drawn as SVG from the shared coordinates (no external map tiles). */
const appleMapLink = (lat, lng, lbl) => `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(lbl)}`;
function mapSVG(x, k, mini) {
  const w = locOk(x) ? x.loc : null; const c = x.locC && now() - x.locC.at < 6 * 3600e3 ? x.locC : null;
  if (!w && !c) return '';
  const trail = (x.trail || []).map(p => ({ lat: p[0], lng: p[1] }));
  const ctr = c || w; const pts = [w, c, ...trail].filter(Boolean);
  const kx = 111320 * Math.cos(ctr.lat * Math.PI / 180), ky = 110540;
  const xy = p => [(p.lng - ctr.lng) * kx, -(p.lat - ctr.lat) * ky];
  let ext = Math.max(150, ...pts.map(p => { const [a, b] = xy(p); return Math.hypot(a, b); }), w && w.acc ? Math.min(w.acc, 3000) : 0) * 1.25;
  const nice = [200, 300, 500, 1000, 2000, 3000, 5000, 10000, 20000, 50000]; ext = nice.find(n => n >= ext) || ext;
  const H = mini ? 180 : 300, CY = H / 2, R = (H / 2) - 14;
  const S2 = R / ext; const P = p => { const [a, b] = xy(p); return [160 + a * S2, CY + b * S2]; };
  const grid = `<pattern id="mg${x.id}" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" class="mgrid"/></pattern><rect width="320" height="${H}" fill="url(#mg${x.id})"/>`;
  const tr = trail.length > 1 ? `<polyline class="mtrail" points="${trail.map(P).map(q => q.join(',')).join(' ')}"/>` : '';
  const wp = w ? P(w) : null; const cp = c ? P(c) : null;
  const acc = w && w.acc ? `<circle cx="${wp[0]}" cy="${wp[1]}" r="${Math.min(R, w.acc * S2)}" class="macc"/>` : '';
  const line = wp && cp ? `<line x1="${cp[0]}" y1="${cp[1]}" x2="${wp[0]}" y2="${wp[1]}" class="mline"/>` : '';
  const pin = (q, lbl) => `<g class="mpin" transform="translate(${q[0]} ${q[1]})"><path d="M0 0c-2-6-11-11-11-19a11 11 0 0 1 22 0c0 8-9 13-11 19z"/><text y="-15" text-anchor="middle" class="mem">🏠</text>${mini ? '' : `<text y="14" text-anchor="middle" class="mname">${lbl}</text>`}</g>`;
  const dot = (q, lbl) => `<g class="mdot" transform="translate(${q[0]} ${q[1]})"><circle r="16" class="halo"/><circle r="8.5" class="core"/>${mini ? '' : `<text y="26" text-anchor="middle" class="mname">${lbl}</text>`}</g>`;
  const d = w && c ? distM(w, c) : null;
  const scale = nice.slice().reverse().find(n => n * S2 <= 90 && n <= ext) || ext / 4; const sl = scale * S2;
  const chip = w ? `<div class="mchip"><span class="mchip-dot"></span><b>${k ? 'Joxaren' : 'Du'}</b>${d != null ? (d < 40 ? ' · på plats' : ` · ${fmtDist(d)} · ca ${Math.max(1, Math.round(d * 1.3 / 1000 / 15 * 60))} min`) : ''}</div>` : '';
  const osmData = esc(JSON.stringify({ w: w ? [w.lat, w.lng, w.acc || 0] : null, c: c ? [c.lat, c.lng] : null, tr: trail.slice(-40).map(q => [q.lat, q.lng]), k: !!k, m: !!mini, wl: k ? 'Joxaren' : 'Du', cl: k ? 'Du' : 'Kunden' }));
  const svg = `<div class="mwrap" data-osm="${osmData}">${chip}<svg viewBox="0 0 320 ${H}" role="img"><rect width="320" height="${H}" class="mbg"/>${grid}${acc}${tr}${line}${cp ? pin(cp, k ? 'Du' : 'Kunden') : ''}${wp ? dot(wp, k ? 'Joxaren' : 'Du') : ''}
    <g class="mscale" transform="translate(14 ${H - 14})"><path d="M0 -4V0H${sl.toFixed(1)}V-4"/><text x="${(sl + 6).toFixed(1)}" y="0">${fmtDist(scale)}</text></g><g class="mcompass" transform="translate(298 22)"><circle r="13"/><text y="4.5" text-anchor="middle">N</text></g></svg></div>`;
  if (mini) return `<figure class="map amap mini" aria-label="Karta över var joxaren är">${svg}</figure>`;
  return `<figure class="map amap" aria-label="Karta: ${d != null ? 'avstånd ' + fmtDist(d) : 'position'}">${svg}
   <figcaption class="mute small">${w ? `Uppdaterad ${ago(w.at)}${w.acc ? ' · noggrannhet ±' + fmtDist(w.acc) : ''}` : 'Joxarens position saknas'}${c ? ` · din plats delad ${ago(c.at)}` : ''}</figcaption></figure>`;
}
/* ---------- riktig karta: OpenStreetMap-brickor ritade direkt, utan bibliotek ---------- */
function initOsm(root) {
  (root || document).querySelectorAll('.mwrap[data-osm]:not([data-osm-done])').forEach(box => {
    box.dataset.osmDone = '1'; let d; try { d = JSON.parse(box.dataset.osm); } catch (e) { return; }
    const pts = [d.w, d.c].filter(Boolean).map(q => [q[0], q[1]]); if (!pts.length) return;
    const W = Math.round(box.clientWidth || 320), H = d.m ? 180 : 300;
    const px = (lat, lng, z) => { const n = 256 * 2 ** z, r = lat * Math.PI / 180; return [(lng + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; };
    let z = 16;
    if (pts.length > 1) for (z = 17; z > 3; z--) { const q = pts.map(t => px(t[0], t[1], z)); const xs = q.map(v => v[0]), ys = q.map(v => v[1]); if (Math.max(...xs) - Math.min(...xs) < W - 110 && Math.max(...ys) - Math.min(...ys) < H - 110) break; }
    const q = pts.map(t => px(t[0], t[1], z)); const cx = (Math.min(...q.map(v => v[0])) + Math.max(...q.map(v => v[0]))) / 2, cy = (Math.min(...q.map(v => v[1])) + Math.max(...q.map(v => v[1]))) / 2;
    const ox = cx - W / 2, oy = cy - H / 2, n = 2 ** z;
    const el = document.createElement('div'); el.className = 'osmap' + (d.m ? ' mini' : ''); el.style.height = H + 'px';
    const svg = box.querySelector('svg'); let shown = false;
    const show = () => { if (!shown) { shown = true; if (svg) svg.style.display = 'none'; el.classList.add('on'); } };
    for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + W) / 256); tx++) for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + H) / 256); ty++) {
      if (ty < 0 || ty >= n) continue; const im = new Image(); im.alt = ''; im.draggable = false; im.className = 'osmt';
      im.style.cssText = `left:${Math.round(tx * 256 - ox)}px;top:${Math.round(ty * 256 - oy)}px`; im.onload = show;
      im.src = `https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png`; el.appendChild(im);
    }
    const at = (lat, lng) => { const v = px(lat, lng, z); return [v[0] - ox, v[1] - oy]; };
    if (d.tr && d.tr.length > 1) { const ns = 'http://www.w3.org/2000/svg'; const sv = document.createElementNS(ns, 'svg'); sv.setAttribute('class', 'osmtr'); sv.setAttribute('width', W); sv.setAttribute('height', H); const pl = document.createElementNS(ns, 'polyline'); pl.setAttribute('points', d.tr.map(t => at(t[0], t[1]).join(',')).join(' ')); sv.appendChild(pl); el.appendChild(sv); }
    const mk = (html, cls, lat, lng) => { const m = document.createElement('div'); m.className = cls; m.innerHTML = html; const v = at(lat, lng); m.style.left = v[0] + 'px'; m.style.top = v[1] + 'px'; el.appendChild(m); return m; };
    if (d.w && d.w[2]) { const rad = Math.min(d.w[2], 3000) / (156543.03 * Math.cos(d.w[0] * Math.PI / 180) / n); if (rad > 8) { const c = mk('', 'osm-acc', d.w[0], d.w[1]); c.style.width = c.style.height = rad * 2 + 'px'; } }
    if (d.c) mk('🏠', 'osm-home', d.c[0], d.c[1]);
    if (d.w) mk('<i></i>', 'osm-dot', d.w[0], d.w[1]);
    const at2 = document.createElement('a'); at2.className = 'osm-attr'; at2.href = 'https://www.openstreetmap.org/copyright'; at2.target = '_blank'; at2.rel = 'noopener'; at2.textContent = '© OpenStreetMap'; el.appendChild(at2);
    box.insertBefore(el, svg);
  });
}
function geoHelp() { return 'Tillåt platsåtkomst för sidan i webbläsaren (eller i telefonens inställningar för appen du använder) och försök igen. Inuti Claude-appen kan platsåtkomst vara blockerad – öppna då sidan i Safari eller Chrome.'; }
function locBlock(x, k) {
  const w = locOk(x); const myC = x.locC && now() - x.locC.at < 6 * 3600e3; const map = mapSVG(x, k);
  if (k) return `<div class="card stack"><h3>Livekarta</h3>${map || `<div class="note warn">Joxarens position syns inte än. ${x.locNote ? esc(x.locNote) : 'Joxaren har inte aktiverat platsdelning.'}</div>`}
   <div class="row">${myC ? `<button class="btn sm" data-act="locc" data-id="${x.id}">Uppdatera min plats</button><button class="btn sm" data-act="loccoff" data-id="${x.id}">Sluta dela min plats</button>` : `<button class="btn sm pri" data-act="locc" data-id="${x.id}">Visa min plats på kartan</button>`}${w ? `<a class="btn sm" href="${appleMapLink(x.loc.lat, x.loc.lng, 'Joxaren')}" target="_blank" rel="noopener">Öppna i Kartor</a><a class="btn sm" href="${mapsLink(x.loc.lat, x.loc.lng)}" target="_blank" rel="noopener">Google Maps</a>` : ''}</div>
   <p class="mute small">${myC ? 'Din plats delas bara med joxaren under det här jobbet.' : 'Dela din plats om du vill se avstånd och ungefärlig ankomsttid. Frivilligt – bara joxaren ser den.'}</p></div>`;
  const on = !!(S.watch || {})[x.id];
  return `<div class="card stack"><h3>Livekarta</h3>${map}
   <p class="small ${w ? '' : 'mute'}">${w ? `Aktiv – kunden ser din position${on ? ' och den uppdateras automatiskt medan appen är öppen' : ''}.` : 'Inte aktiv. ' + (reqLoc() ? 'Du måste dela din position för att kunna starta jobbet.' : '')}${x.locNote && !w ? ' ' + esc(x.locNote) : ''}</p>
   <div class="row"><button class="btn sm ${w ? '' : 'pri'}" data-act="loc" data-id="${x.id}">${w ? 'Uppdatera nu' : 'Aktivera platsdelning'}</button>
   <a class="btn sm" href="${navLink(x.address)}" target="_blank" rel="noopener">Navigera (Google)</a><a class="btn sm" href="${navLink(x.address, 1)}" target="_blank" rel="noopener">Apple Kartor</a></div></div>`;
}
function codeBlock(x, k) {
  const locked = (x.attW || 0) >= MAX_CODE_TRIES;
  let s = '<div class="card stack"><h3>Säkerhetskod</h3>';
  if (k) s += `<p>Visa din kod för joxaren:</p><div class="codebox" aria-label="Din kod">${esc(codeOf(x.id, 'kund') || '––––')}</div><p class="mute small">Joxaren matar in koden. Du behöver inte skriva in något.</p>`;
  else s += locked ? '<div class="note bad">För många felaktiga försök. Kontakta support.</div>' : `<form class="stack" data-form="code" data-id="${x.id}"><label class="f">Ange kundens kod<input class="i code" name="code" inputmode="numeric" maxlength="4" pattern="\\d{4}" autocomplete="one-time-code" required></label><button class="btn pri big">Bekräfta</button><p class="mute small">${MAX_CODE_TRIES - (x.attW || 0)} försök kvar.</p></form>`;
  return s + '</div>';
}
const QUICK = { kund: ['Välkommen!', 'Ringer på dörren?', 'Nyckeln ligger under mattan', 'Tack så mycket!'], joxare: ['Jag är på väg!', 'Framme om 5 min', 'Jag står utanför', 'Klart – kolla gärna!'] };
// Bokningen överst i chatten, så samtal och avtal syns på samma ställe
function bookingCard(x, role) {
  const c = catOf(x.cat); const paid = x.pay && paidOf(x.id); const live = LIVE.includes(x.status);
  return `<div class="bookcard${live ? ' live' : ''}"><span class="em" aria-hidden="true">${c.em}</span><div class="grow"><strong>${esc(x.tpl || c.name)}</strong><span class="small mute">${x.startAt ? fmtDT(x.startAt) : 'Så snart som möjligt'} · ${fmtDur(x.dur)}</span></div><div class="end">${x.pay ? `<strong class="amt">${kr(role === 'joxare' ? x.pay.price - x.pay.fee : x.pay.price)}</strong><span class="small ${paid && x.status === 'done' ? 'okc' : 'mute'}">${role === 'joxare' ? 'din del av ' + kr(x.pay.price) : x.status !== 'done' ? '' : paid ? 'Betald' : 'Ej betald'}</span>` : ''}<span class="pill${live ? ' ok' : ''}">${live ? '● ' : ''}${STATUS[x.status]}</span></div></div>`;
}
function chatBlock(x, role) {
  const live = !['done', 'cancelled'].includes(x.status);
  return `<div class="card stack"><h3>Chatt</h3>${bookingCard(x, role)}<div class="chat" id="chatlist">${chatMsgs(x.id)}</div>
   ${live ? `<div class="quick">${QUICK[role].map(q => `<button data-act="quick" data-id="${x.id}" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div>
   <form class="row" data-form="chat" data-id="${x.id}"><input class="i grow" name="text" maxlength="1000" placeholder="Skriv ett meddelande" aria-label="Meddelande" autocomplete="off"><label class="iconbtn" aria-label="Skicka bild">📷<input type="file" accept="image/*" data-change="chatimg" data-id="${x.id}" hidden></label><button class="btn pri">Skicka</button></form>` : '<p class="mute small">Chatten är stängd.</p>'}</div>`;
}
function chatMsgs(lid) { const m = S.msgs[lid]; if (!m) return '<p class="mute small">Laddar meddelanden…</p>'; if (!m.length) return '<p class="mute small">Inga meddelanden ännu.</p>'; const lx = L(lid); const me = lx ? myRole(lx) : null; return m.map(x => `<div class="msg ${(x.role ? x.role === me : x.from === S.uid) ? 'me' : ''}">${x.text ? esc(x.text) : ''}${x.img ? `<img src="${blob(x.img)}" alt="Bild">` : ''}<time>${fmtT(x.at)}</time></div>`).join(''); }

/* =====================================================================
   ADMIN
   ===================================================================== */
function adminView() {
  const head = `<div class="row between"><h1>Admin</h1><a class="btn sm" href="#">Till appen</a></div>`;
  if (!S.admin) return `<div class="adm">${window.jxBg ? jxBg('admin', true) : ''}<main class="admframe stack">${head}<div class="note bad">Du har inte administratörsbehörighet. Admin är de som har rollen Editor eller Ägare på den här sidan – rollen kan inte tilldelas inifrån appen.</div></main></div>`;
  const t = S.ui.adminTab;
  const tabs = [['home', 'Översikt'], ['verif', 'Verifieringar'], ['teams', 'Team'], ['support', 'Support'], ['complaint', 'Klagomål'], ['users', 'Användare'], ['bookings', 'Bokningar'], ['pay', 'Betalningar'], ['cfg', 'Inställningar']];
  let body = '';
  if (t === 'home') return admShell(t, tabs, adminHome());
  if (t === 'verif') body = `<div class="scroll"><table><thead><tr><th>Joxare</th><th>Skola</th><th>Filer</th><th>Status</th><th></th></tr></thead><tbody>${Object.entries(S.d.workers).map(([id, w]) => { const v = S.d.verifications[id] || {}; const pn = S.ui.pnr?.[id]; return `<tr><td><div class="row">${avatar(w)}<span>${esc(w.firstName)} ${esc((pn && pn.lastName) || w.lastName)}${pn ? `<br><span class="small">${esc(pn.pnr || '–')} · ${esc(pn.email || '')} · ${esc(pn.phone || '')}</span>` : ''}</span></div>${pn && (pn.idFront || pn.idSelfie) ? `<div class="idreview">${pn.idFront ? `<a href="${blob(pn.idFront)}" target="_blank" rel="noopener"><img src="${blob(pn.idFront)}" alt="ID-handling"></a>` : ''}${pn.idSelfie ? `<a href="${blob(pn.idSelfie)}" target="_blank" rel="noopener"><img src="${blob(pn.idSelfie)}" alt="Selfie med ID"></a>` : ''}</div>
   ${!v.idVerified ? `<div class="row" style="margin-top:6px"><button class="btn sm pri" data-act="aidok" data-id="${esc(id)}">Godkänn ID</button><form class="row" data-form="aidno" data-id="${esc(id)}"><input class="i" name="reason" placeholder="Varför nekas? t.ex. suddig bild" maxlength="160" style="min-height:38px"><button class="btn sm bad">Neka</button></form></div>` : ''}` : ''}</td><td>${esc(w.school)}</td><td>${w.cv ? `<a href="${blob(w.cv)}" target="_blank" rel="noopener">CV</a>` : '–'}</td><td><span class="pill ${v.idVerified ? 'ok' : 'warn'}">ID ${{ ok: '✓', pending: 'väntar på granskning', rejected: 'nekat', todo: '–' }[idState(id)]}</span> <span class="pill ${v.schoolVerified ? 'ok' : 'warn'}">Skola ${v.schoolVerified ? '✓' : '–'}</span></td><td><div class="row"><button class="btn sm" data-act="apnr" data-id="${esc(id)}">Visa privata uppgifter</button><button class="btn sm" data-act="averif" data-id="${esc(id)}" data-f="idVerified">${v.idVerified ? 'Återkalla ID' : 'ID verifierat'}</button><button class="btn sm" data-act="averif" data-id="${esc(id)}" data-f="schoolVerified">${v.schoolVerified ? 'Återkalla skola' : 'Skola verifierad'}</button></div></td></tr>`; }).join('') || '<tr><td colspan="5" class="mute">Inga joxare.</td></tr>'}</tbody></table></div><p class="mute small">Markera bara som verifierat när kontrollen faktiskt är gjord.</p>`;
  if (t === 'support' || t === 'complaint') {
    const list = S.adminTickets;
    body = `<button class="btn sm" data-act="aload">${list ? 'Uppdatera' : 'Hämta ärenden'}</button>` + (list ? (list.filter(x => (x.type || 'support') === t).sort((a, b) => b.at - a.at).map(tk => { const u = S.d.customers[tk.uid] || S.d.workers[tk.uid]; const lx = tk.lid ? L(tk.lid) : null; return `<div class="card stack" style="margin-top:12px"><div class="row between"><strong>${esc(tk.subject)}</strong><span class="pill ${tk.status === 'answered' ? 'ok' : ''}">${tk.status}</span></div><p class="mute small">${esc(u ? fullOrInit(u) : 'Okänd')} · ${esc(tk.app)} · ${fmtDT(tk.at)}${lx ? ' · Bokning: ' + esc(lx.tpl || catOf(lx.cat).name) + ' (' + STATUS[lx.status] + ')' : ''}</p><p>${esc(tk.body)}</p>${(tk.replies || []).map(r => `<div class="note small"><strong>${r.by === 'admin' ? 'Admin' : 'Användare'}:</strong> ${esc(r.text)}</div>`).join('')}<form class="row" data-form="areply" data-uid="${esc(tk.uid)}" data-id="${tk.id}"><input class="i grow" name="text" placeholder="Svar" required aria-label="Svar"><button class="btn pri sm">Svara</button><button type="button" class="btn sm" data-act="aclose" data-uid="${esc(tk.uid)}" data-id="${tk.id}">Stäng</button></form></div>`; }).join('') || '<div class="empty" style="margin-top:12px">Inga ärenden.</div>') : '');
  }
  if (t === 'users') { const rows = [...Object.entries(S.d.customers).map(([id, u]) => [id, u, 'Kund']), ...Object.entries(S.d.workers).map(([id, u]) => [id, u, 'Joxare'])]; body = `<div class="scroll"><table><thead><tr><th>Namn</th><th>Roll</th><th>Sedan</th><th>Sena avbokn.</th><th>Utebliven</th><th></th></tr></thead><tbody>${rows.map(([id, u, role]) => `<tr><td>${esc(fullOrInit(u))}</td><td>${role}</td><td>${fmtD(u.createdAt)}</td><td>${events(id, 'cancel')}</td><td>${events(id, 'noshow')}</td><td><button class="btn sm ${S.d.blocks[id]?.blocked ? '' : 'bad'}" data-act="ablock" data-id="${esc(id)}">${S.d.blocks[id]?.blocked ? 'Häv spärr' : 'Spärra'}</button></td></tr>`).join('') || '<tr><td colspan="6" class="mute">Inga användare.</td></tr>'}</tbody></table></div>`; }
  if (t === 'bookings') body = `<div class="scroll"><table><thead><tr><th>Jobb</th><th>Kund</th><th>Joxare</th><th>Tid</th><th>Status</th></tr></thead><tbody>${[...S.listings].sort((a, b) => b.createdAt - a.createdAt).map(x => `<tr><td>${esc(x.tpl || catOf(x.cat).name)}</td><td>${esc(pubName(S.d.customers[x.customerId]))}</td><td>${x.workerId ? esc(pubName(S.d.workers[x.workerId])) : '–'}</td><td>${fmtDT(x.startAt)}</td><td>${STATUS[x.status]}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">Inga bokningar.</td></tr>'}</tbody></table></div>`;
  if (t === 'pay') {
    const sw = S.cfg || {}; const reps = S.adminReps || []; const reqs = S.adminReqs || [];
    const booked = S.listings.filter(x => x.pay).sort((a, b) => (b.bookedAt || 0) - (a.bookedAt || 0));
    const paidL = booked.filter(x => S.d.paid[x.id]); const sum = f => paidL.reduce((a, x) => a + S.d.paid[x.id][f], 0);
    const owed = Object.keys(S.d.workers).reduce((a, id) => a + Math.max(0, walletOf(id).balance), 0);
    body = `<form class="card stack" data-form="swishCfg" style="max-width:640px"><h2>Joxats Swish</h2><p class="mute small">Kunder swishar hit. Använd ett Swish Företag-nummer (123…) eller ett eget nummer under testperioden.</p>
     <div class="grid2"><label class="f">Swish-nummer<input class="i" name="nr" value="${esc(sw.swishNumber || '')}" placeholder="123 456 78 90"></label><label class="f">Mottagarnamn<input class="i" name="name" value="${esc(sw.swishName || '')}" placeholder="Joxat Sweden"></label></div><button class="btn pri">Spara</button></form>
     <div class="row"><span class="pill ok">Inbetalt ${kr(sum('amount'))}</span><span class="pill">Joxats avgifter ${kr(sum('fee'))}</span><span class="pill">Joxarnas andel ${kr(sum('payout'))}</span><span class="pill warn">Ej uttaget saldo ${kr(owed)}</span><button class="btn sm" data-act="apayload">${S.adminReps ? 'Uppdatera' : 'Hämta kundernas betalanmälningar'}</button></div>
     <h2>Uttag att betala ut</h2>${(() => { const open = reqs.filter(r => !S.d.payouts[r.id]); return open.length ? `<div class="scroll"><table><thead><tr><th>Joxare</th><th>Belopp</th><th>Swish till</th><th>Begärt</th><th></th></tr></thead><tbody>${open.map(r => `<tr><td>${esc(pubName(S.d.workers[r.uid]))}</td><td><strong>${kr(r.amount)}</strong></td><td>${esc(r.phone)}</td><td>${fmtDT(r.at)}</td><td><div class="row"><button class="btn sm pri" data-act="apayout" data-id="${r.id}" data-v="paid">Markera utbetald</button><button class="btn sm bad" data-act="apayout" data-id="${r.id}" data-v="rejected">Avslå</button></div></td></tr>`).join('')}</tbody></table></div>` : `<p class="mute small">${S.adminReqs ? 'Inga obehandlade uttag.' : 'Tryck Hämta för att se uttagsbegäranden.'}</p>`; })()}
     <h2>Bokningar</h2><div class="scroll"><table><thead><tr><th>Jobb</th><th>Kund → Joxare</th><th>Belopp</th><th>Referens</th><th>Kunden</th><th>Status</th><th></th></tr></thead><tbody>${booked.map(x => { const pd = S.d.paid[x.id]; const rp = reps.find(r => r.id === x.id && r.uid === x.customerId); return `<tr><td>${esc(x.tpl || catOf(x.cat).name)}<br><span class="small mute">${STATUS[x.status]}</span></td><td>${esc(pubName(S.d.customers[x.customerId]))} → ${esc(pubName(S.d.workers[x.workerId]))}</td><td>${kr(x.pay.price)}<br><span class="small mute">avgift ${kr(x.pay.fee)}</span></td><td><code>${esc(x.pay.ref)}</code></td><td>${rp ? 'Har swishat ' + fmtDT(rp.at) : S.adminReps ? '–' : '?'}</td><td>${pd ? `<span class="pill ok">Mottagen ${fmtD(pd.at)}</span>` : '<span class="pill warn">Ej mottagen</span>'}</td><td>${pd ? `<button class="btn sm" data-act="aunpaid" data-id="${x.id}">Ångra</button>` : `<button class="btn sm pri" data-act="apaid" data-id="${x.id}">Bekräfta mottagen</button>`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="mute">Inga bokningar med pris ännu.</td></tr>'}</tbody></table></div>
     <p class="mute small">Bekräfta bara när beloppet med rätt referens faktiskt syns i Joxats Swish/bank. Joxarens 85 % blir krediter när jobbet är klart och betalningen bekräftad.</p>`;
  }
  if (t === 'cfg' && HOSTED) body = testersCard() + `<form class="card stack" data-form="importData" style="max-width:640px;margin-bottom:16px"><h2>Importera data från Claude-versionen</h2><p class="mute small">Välj exportfilen (joxat-export.json). Konton kopplas ihop via e-postadressen. Befintliga dokument med samma id skrivs över.</p><input class="i" type="file" name="file" accept="application/json,.json" required><button class="btn pri">Importera</button></form>`;
  if (t === 'teams') body = adminTeams();
  if (t === 'cfg') body = (body || '') + `<div style="max-width:640px;margin-bottom:16px">${modeCard('admin', modePref('admin'))}</div><div class="card stack" style="max-width:640px"><h2>Livekarta vid start</h2><label class="switch"><span>Kräv aktiv livekarta för att joxaren ska kunna starta jobbet</span><input type="checkbox" data-act="acfg" ${reqLoc() ? 'checked' : ''}></label>
   <p class="mute small">Standard är på, enligt kravspecifikationen. Webbläsaren i Claude blockerar ofta platsåtkomst – då kan inget jobb startas. Stäng av spärren tillfälligt bara om ni behöver testa flödet där platsdelning inte fungerar.</p></div>`;
  if (t === 'cfg') body += demoCard();
  const sub = { verif: 'Granska ID, skola och CV innan joxare får synas.', support: 'Frågor från kunder och joxare.', complaint: 'Anmälningar som behöver utredas.', users: 'Alla kund- och joxarprofiler.', bookings: 'Alla annonser och bokningar, senaste först.', pay: 'Swish-inbetalningar, avgifter och uttag.', cfg: 'Regler och inställningar för appen.' }[t] || '';
  return admShell(t, tabs, `<header class="admhead"><div><h1>${tabs.find(x => x[0] === t)[1]}</h1><p class="mute">${sub}</p></div></header><div class="admpanel stack">${body}</div>`);
}
const AI = {
  teams: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M2.8 19.5c.7-3.3 3.2-5 6.2-5s5.5 1.7 6.2 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.3c2.3 0 3.8 1.4 4.3 3.7"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',
  verif: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  support: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  complaint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8.5" r="3.5"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><path d="M16 5.5a3 3 0 010 6M18 15c1.6.6 2.6 2.2 3 5"/></svg>',
  bookings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  pay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/></svg>',
  cfg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v8"/><path d="M6.3 7.2a8 8 0 1011.4 0"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2z"/><path d="M4 7l11-3v3"/><circle cx="16" cy="13.5" r="1.2" fill="currentColor"/></svg>',
  coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-1-1.6-1.5-2.8-1.5-1.6 0-2.8.9-2.8 2.1 0 2.9 5.8 1.5 5.8 4.4 0 1.2-1.2 2.1-2.9 2.1-1.3 0-2.4-.6-2.9-1.6M12 6v1.7M12 16.3V18"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 016 0v2"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
};
function admShell(t, tabs, content) {
  const badge = { verif: Object.keys(S.d.workers).filter(id => !(S.d.verifications[id] || {}).idVerified).length, pay: admPending().length, teams: Object.keys(S.d.teams).filter(id => !S.d.teamok[id]).length + Object.keys(S.d.teampayreq).length };
  return `<div class="adm">${window.jxBg ? jxBg('admin', true) : ''}<nav class="admrail" aria-label="Admin"><a class="admlogo" href="#admin" aria-label="Joxat admin">${LOGO_SVG}</a>${tabs.map(([v, l]) => `<button class="admico" data-act="atab" data-v="${v}" aria-pressed="${t === v}" aria-label="${l}" title="${l}">${AI[v]}${badge[v] ? `<span class="admdot" aria-hidden="true"></span>` : ''}<span class="admtip">${l}</span></button>`).join('')}${(() => { const dk = mode('admin') === 'dark'; const l = dk ? 'Ljust läge' : 'Mörkt läge'; return `<button class="admico mode" data-act="amode" aria-label="${l}" title="${l}">${dk ? AI.sun : AI.moon}<span class="admtip">${l}</span></button>`; })()}<a class="admico exit" href="#" aria-label="Till appen" title="Till appen">${AI.exit}<span class="admtip">Till startsidan</span></a></nav>
   <main class="admframe">${content}</main></div>`;
}
const admPending = () => S.listings.filter(x => x.pay && !S.d.paid[x.id] && x.status !== 'cancelled');
function admSeries() {
  // last 6 calendar months: money in (confirmed Swish payments) vs money out (payouts to workers)
  const d0 = new Date(); const months = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(d0.getFullYear(), d0.getMonth() - i, 1); months.push({ y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleDateString('sv-SE', { month: 'short' }).replace('.', ''), inn: 0, out: 0 }); }
  const idx = t => { const d = new Date(t); return months.findIndex(x => x.y === d.getFullYear() && x.m === d.getMonth()); };
  for (const p of Object.values(S.d.paid)) { const i = idx(p.at); if (i >= 0) months[i].inn += p.amount || 0; }
  for (const p of Object.values(S.d.payouts)) if (p.state === 'paid') { const i = idx(p.at); if (i >= 0) months[i].out += p.amount || 0; }
  const day = d0.getDate(), dim = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate(); const cur = months[5];
  const pace = { inn: Math.round(cur.inn / day * dim), out: Math.round(cur.out / day * dim) };
  return { months, pace };
}
function smooth(pts) { if (!pts.length) return ''; let d = `M${pts[0][0]},${pts[0][1]}`; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; } return d; }
function admChart() {
  const { months, pace } = admSeries(); const W = 760, H = 220, P = 18;
  const vals = [...months.flatMap(m => [m.inn, m.out]), pace.inn, pace.out]; const max = Math.max(100, ...vals) * 1.15;
  const X = i => P + i * (W - 2 * P) / 5, Y = v => H - 26 - (v / max) * (H - 60);
  const ptsIn = months.slice(0, 5).map((m, i) => [X(i), Y(m.inn)]), ptsOut = months.slice(0, 5).map((m, i) => [X(i), Y(m.out)]);
  // the current month is drawn dashed: "i den här takten" (projected from the days so far)
  const curIn = [[X(4), Y(months[4].inn)], [X(5), Y(pace.inn)]], curOut = [[X(4), Y(months[4].out)], [X(5), Y(pace.out)]];
  const peak = months.reduce((b, m, i) => m.inn > b.v ? { v: m.inn, i } : b, { v: -1, i: 0 });
  // labels are HTML (not SVG text) so they don't stretch with the chart
  const py = peak.i === 5 ? Y(pace.inn) : Y(peak.v); // the current month sits on the dashed "at this pace" line
  const tip = peak.v > 0 ? `<span class="chdot" style="left:${X(peak.i) / W * 100}%;top:${py / H * 100}%"></span><span class="chtip ${peak.i > 3 ? 'r' : ''}" style="left:${X(peak.i) / W * 100}%;top:${py / H * 100}%">${kr(peak.v)}${peak.i === 5 ? ' hittills' : ''}</span>` : '';
  const grid = months.map((m, i) => `<line x1="${X(i)}" x2="${X(i)}" y1="16" y2="${H - 26}" class="chgrid"/>`).join('');
  const axis = `<div class="chaxis">${months.map(m => `<span>${esc(m.label.charAt(0).toUpperCase() + m.label.slice(1))}</span>`).join('')}</div>`;
  const empty = vals.every(v => !v);
  return `<div class="chwrap"><svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Inbetalt och utbetalt per månad, senaste sex månaderna">${grid}
    <path d="${smooth(ptsOut)}" class="chline out"/><path d="${smooth(ptsIn)}" class="chline in"/><path d="${smooth(curOut)}" class="chline out dash"/><path d="${smooth(curIn)}" class="chline in dash"/></svg>${tip}</div>${axis}
    ${empty ? '<p class="chempty">Inga bekräftade betalningar de senaste sex månaderna ännu.</p>' : ''}`;
}
function admRing(pct, size = 74) { const r = size / 2 - 7, c = 2 * Math.PI * r; return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ringbg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ringfg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(0, Math.min(1, pct)))}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`; }
function adminHome() {
  const paid = Object.values(S.d.paid); const sum = f => paid.reduce((a, p) => a + (p[f] || 0), 0);
  const owed = Object.keys(S.d.workers).reduce((a, id) => a + Math.max(0, walletOf(id).balance), 0);
  const wIds = Object.keys(S.d.workers); const ver = wIds.filter(id => { const v = S.d.verifications[id] || {}; return v.idVerified && v.schoolVerified; }).length;
  const priced = S.listings.filter(x => x.pay && x.status !== 'cancelled'); const paidN = priced.filter(x => S.d.paid[x.id]).length;
  const booked = S.listings.filter(x => x.workerId && x.status !== 'cancelled'); const doneN = booked.filter(x => x.status === 'done').length;
  const pct = (a, b) => b ? a / b : 0; const P = v => Math.round(v * 100) + '%';
  // what's driving the jobs: top categories
  const byCat = {}; for (const x of S.listings) byCat[x.cat] = (byCat[x.cat] || 0) + 1; const top = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3); const topMax = top[0]?.[1] || 1;
  if (!S.adminReps && !S.ui.admLoad) { S.ui.admLoad = 1; setTimeout(() => act.apayload(), 0); }
  const pend = admPending(); const openReq = (S.adminReqs || []).filter(r => !S.d.payouts[r.id]).length; const unver = wIds.length - ver;
  const todo = unver + pend.length + openReq; const handled = Object.keys(S.d.paid).length + ver;
  const meEmail = HOSTED ? HOSTED.email : (S.cpriv?.email || S.idcheck?.email || ''); const meP = S.d.customers[S.uid] || S.d.workers[S.uid];
  const sw = S.cfg || {}; const swNr = (sw.swishNumber || '').replace(/\s/g, '');
  const tx = paid.slice().sort((a, b) => b.at - a.at); const pg = Math.min(S.ui.admTx || 0, Math.max(0, tx.length - 1)); const t0 = tx[pg];
  const txCard = t0 ? (() => { const x = L(t0.lid); const cu = S.d.customers[t0.customerId]; return `<div class="admtx"><div class="row">${avatar(cu, 1)}<div class="grow"><strong>${esc(pubName(cu))}</strong><p class="mute small">${x ? esc(x.tpl || catOf(x.cat).name) : esc(t0.ref)}</p></div></div><div class="row between"><span class="mute small">${fmtD(t0.at)} · ${fmtT(t0.at)}</span><span class="admamt">${kr(t0.amount)}</span></div></div>`; })() : '<div class="admtx"><p class="mute small">Inga bekräftade betalningar än.</p></div>';
  return `<div class="admgrid">
  <section class="admmain stack">
   <header class="admhead"><h1>Min översikt</h1></header>
   <div class="admstats glass">
    <div class="admstat"><span class="admsi">${AI.wallet}</span><div><span class="mute small">Totalt inbetalt</span><strong>${kr(sum('amount'))}</strong></div></div>
    <div class="admstat"><span class="admsi">${AI.coin}</span><div><span class="mute small">Joxats avgifter (15 %)</span><strong>${kr(sum('fee'))}</strong></div></div>
    <div class="admstat"><span class="admsi">${AI.bag}</span><div><span class="mute small">Att betala ut till joxare</span><strong>${kr(owed)}</strong></div></div>
   </div>
   <div class="row between"><h2>Statistik</h2><button class="admchip" data-act="atab" data-v="pay">Alla betalningar ›</button></div>
   <div class="glass admchart">
    <div class="row between" style="align-items:flex-start"><div><h3>Pengar in och ut</h3><p class="mute small">Senaste sex månaderna – bekräftade Swish-betalningar och utbetalningar till joxare</p></div>
     ${top.length ? `<ul class="admleg">${top.map(([c, n], i) => `<li><span>${esc(catOf(c).name)}</span><i class="c${i}"></i><b class="c${i}" style="width:${Math.round(18 + 30 * n / topMax)}px"></b></li>`).join('')}</ul>` : ''}</div>
    ${admChart()}
    <p class="admkey small"><span class="k in"></span>Inbetalt <span class="k out"></span>Utbetalt <span class="k dash"></span>${esc(new Date().toLocaleDateString('sv-SE', { month: 'long' }))}, i den här takten</p>
   </div>
   <div class="admlow">
    <div class="stack"><div class="row between"><h2>Mål</h2><span class="admlink">${wIds.length} joxare</span></div>
     <div class="admgoals"><div class="glass admgoal"><strong>${P(pct(ver, wIds.length))}</strong><span class="bar"><i style="width:${P(pct(ver, wIds.length))}"></i></span><span class="mute small">Verifierade joxare</span></div>
      <div class="glass admgoal"><strong>${P(pct(paidN, priced.length))}</strong><span class="bar"><i style="width:${P(pct(paidN, priced.length))}"></i></span><span class="mute small">Betalda bokningar</span></div></div></div>
    <div class="stack"><h2>Drift</h2>
     <div class="glass admbiz"><div class="stack" style="gap:4px"><div class="row between"><strong>Klara jobb</strong><span class="admtag">${booked.length} bokade</span></div><span class="mute small">Avslutade och godkända</span><strong class="admbig">${doneN} st</strong>
      <span class="mute small">${todo ? `${todo} saker väntar på dig: ${[unver && unver + ' verifiering' + (unver > 1 ? 'ar' : ''), pend.length && pend.length + ' betalning' + (pend.length > 1 ? 'ar' : ''), openReq && openReq + ' uttag'].filter(Boolean).join(', ')}` : 'Inget väntar på dig just nu'}</span></div>
      <div class="admring">${admRing(pct(doneN, booked.length), 86)}<b>${P(pct(doneN, booked.length))}</b></div></div></div>
   </div>
  </section>
  <aside class="admside stack">
   <div class="glass admprof">
    <div class="row between"><span class="admmini">${AI.verif}</span><button class="admmini" data-act="atab" data-v="cfg" aria-label="Inställningar">${AI.dots}</button></div>
    <div class="admav">${meP?.photo ? `<img src="${blob(meP.photo)}" alt="">` : `<span>${esc((meP?.firstName || meEmail || 'A').charAt(0).toUpperCase())}</span>`}<em>Admin</em></div>
    <strong class="admname">${esc(meP ? meP.firstName + ' ' + meP.lastName : meEmail || 'Admin')}</strong>
    <div class="admacts">${[['verif', 'Verifiera'], ['support', 'Support'], ['pay', 'Betalning'], ['bookings', 'Bokningar']].map(([v, l]) => `<button data-act="atab" data-v="${v}"><span>${AI[v]}</span>${l}</button>`).join('')}</div>
    <div class="admcard"><div class="row between"><span>${esc(sw.swishName || 'Joxat Sweden')}</span><em>Swish</em></div><span class="admcnr">${swNr ? '···· ' + esc(swNr.slice(-4)) : 'Inte inställt'}</span>
     <div class="row between" style="align-items:flex-end"><div><span class="small">Bokningar</span><b>${priced.length}</b></div><div style="text-align:right"><span class="small">Avgifter totalt</span><b>${kr(sum('fee'))}</b></div></div></div>
   </div>
   <div class="row between"><h2>Senaste betalningar</h2>${tx.length > 1 ? `<span class="admpager"><button data-act="admtx" data-v="-1" aria-label="Föregående" ${pg ? '' : 'disabled'}>${AI.chevL}</button>${pg + 1}/${tx.length}<button data-act="admtx" data-v="1" aria-label="Nästa" ${pg < tx.length - 1 ? '' : 'disabled'}>${AI.chevR}</button></span>` : ''}</div>
   ${txCard}
   <button class="glass admall" data-act="atab" data-v="pay"><span>Se alla betalningar</span><span class="admgo">${AI.arrow}</span></button>
  </aside></div>`;
}

/* =====================================================================
   AFTER DRAW: timers, swipe, review prompts
   ===================================================================== */
function tick() { document.querySelectorAll('.livep[data-since]').forEach(el => { el.textContent = kr(ratePrice(+el.dataset.rate, Math.ceil((now() - +el.dataset.since) / 60000))); }); document.querySelectorAll('.timer[data-since]').forEach(el => { const s = Math.max(0, Math.floor((now() - +el.dataset.since) / 1000)); el.textContent = [s / 3600, (s % 3600) / 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); }); }
setInterval(tick, 1000);
function afterDraw() {
  tick(); bindSwipe(); bindFiles(); initWheels();
  if (appOf(route()) === 'joxare' && S.uid) for (const x of S.listings) if (x.workerId === S.uid && TRACKED.includes(x.status) && x.loc && !(S.watch || {})[x.id] && !(S.ui.noResume || {})[x.id]) { S.ui.noResume = { ...(S.ui.noResume || {}), [x.id]: 1 }; startWatch(x.id); }
  const g = myGate();
  if (g) { if (!S.ov || S.ov.key !== g.key) return openOv({ type: 'gate', gate: true, ...g }); if (g.t === 'camera') startCam(); return; }
  if (S.ov?.gate) return openOv(null);
  for (const x of S.listings) if (x.status === 'after' && (x.customerId === S.uid || x.workerId === S.uid) && phaseDone(x, 'after') && !S.ui['fin' + x.id]) { S.ui['fin' + x.id] = 1; finishJob(x).catch(e => { S.ui['fin' + x.id] = 0; console.warn(e); }); }
  if ((!S.ov || S.ov.type === 'job') && S.ready && S.uid) {
    const app = appOf(route()); if (app !== 'kund' && app !== 'joxare') return;
    const x = S.listings.find(l => ['approved', 'done'].includes(l.status) && myRole(l) === app && !S.ui.reviewSeen[l.id] && !S.reviews.some(r => r.listingId === l.id && r.from === S.uid && r.role === app) && (now() - (l.approvedAt || 0)) < 7 * 864e5);
    if (x && (!S.ov || S.ov.id === x.id)) { S.ui.reviewSeen[x.id] = 1; openOv({ type: 'review', id: x.id, back: S.ov }); }
  }
}
function bindSwipe() {
  const card = document.querySelector('[data-swipe]'); if (!card || card.dataset.bound) return; card.dataset.bound = 1;
  let sx = 0, sy = 0, dx = 0, dy = 0, down = false, moved = false;
  const stamps = { yes: card.querySelector('.stamp.yes'), no: card.querySelector('.stamp.no'), up: card.querySelector('.stamp.up') };
  card.addEventListener('pointerdown', e => { down = true; moved = false; sx = e.clientX; sy = e.clientY; dx = dy = 0; card.setPointerCapture(e.pointerId); S.dragging = true; card.style.transition = 'none'; });
  card.addEventListener('pointermove', e => { if (!down) return; dx = e.clientX - sx; dy = e.clientY - sy; if (Math.abs(dx) + Math.abs(dy) > 6) moved = true; card.style.transform = `translate(${dx}px,${dy}px) rotate(${dx / 18}deg)`; if (stamps.yes) stamps.yes.style.opacity = Math.max(0, dx / 100); if (stamps.no) stamps.no.style.opacity = Math.max(0, -dx / 100); if (stamps.up) stamps.up.style.opacity = Math.max(0, -dy / 100 - Math.abs(dx) / 200); });
  const end = () => {
    if (!down) return; down = false; S.dragging = false; card.style.transition = 'transform .25s';
    let d = null; if (dx > 110) d = 'right'; else if (dx < -110) d = 'left'; else if (dy < -110) d = 'up'; else if (dy > 110) d = 'down';
    if (!moved) { card.style.transform = ''; if (card.dataset.swipe === 'job') openOv({ type: 'wjob', id: card.dataset.id }); else openOv({ type: 'worker', id: card.dataset.id, back: { type: 'choose', id: card.dataset.lid } }); return; }
    if (!d || (card.dataset.swipe === 'job' && d === 'down')) { card.style.transform = ''; Object.values(stamps).forEach(s => s && (s.style.opacity = 0)); if (pend) render(); return; }
    const fly = { right: 'translate(140%,0) rotate(20deg)', left: 'translate(-140%,0) rotate(-20deg)', up: 'translate(0,-140%)', down: 'translate(0,0)' }[d];
    card.style.transform = fly;
    setTimeout(() => card.dataset.swipe === 'job' ? wSwipe(card.dataset.id, d) : pick(card.dataset.lid, card.dataset.id, d), d === 'down' ? 0 : 200);
  };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
}

/* =====================================================================
   ACTIONS
   ===================================================================== */
let chatUnsub = null;
function openOv(o, fromPop) {
  unsettle(); const prevOv = S.ov;
  if (o && !prevOv && o.type !== 'gate' && !o.gate && !ovPushed) { try { history.pushState({ jxov: 1 }, '', location.href); ovPushed = true; } catch (e) {} }
  else if (!o && prevOv && ovPushed && !fromPop) { ovPushed = false; if (history.state && history.state.jxov) { skipPop = true; history.back(); } }
  if (chatUnsub && (!o || o.type !== 'job' || o.id !== S.ov?.id)) { chatUnsub(); chatUnsub = null; }
  if (S.ov?.type === 'gate' && (!o || o.key !== S.ov.key)) stopCam();
  S.ov = o;
  if (o && o.type === 'job' && !chatUnsub && S.db) {
    const lid = o.id;
    chatUnsub = S.db.collection(`chats/${lid}/msgs`).orderBy('at').limit(300).onSnapshot(s => { S.msgs[lid] = s.docs.map(d => ({ id: d.id, ...d.data() })); const c = $('#chatlist'); if (c) { c.innerHTML = chatMsgs(lid); c.scrollTop = c.scrollHeight; } }, e => console.warn(e));
  }
  render(true);
  const f = $('#overlay-root .sheet button:not([disabled]), #overlay-root .sheet input'); if (o && f && o.type !== 'job') f.focus({ preventScroll: true });
}
async function wSwipe(lid, d) {
  if (d === 'right') return act.interest({ id: lid });
  if (d === 'up') { await privSet('saved', { [lid]: true }); toast('Sparad i väntelistan'); return render(true); }
  if (d === 'left') { await privSet('skipped', { [lid]: true }); return render(true); }
}
async function pick(lid, wid, d) {
  if (d !== 'down' && d !== 'left' && kundMissing().length) return toast('Lägg till profilbild och telefon överst först.');
  if (d === 'down') return openOv({ type: 'worker', id: wid, back: { type: 'choose', id: lid } });
  const ref = doc(`interests/${lid}_${wid}`);
  if (d === 'left') return guard(async () => { await ref.update({ state: 'rejected' }); });
  if (d === 'up') return guard(async () => { await ref.update({ state: 'waitlist', at: now() }); toast('Satt på väntelistan'); });
  if (d === 'right') return guard(() => chooseWorker(lid, wid));
}
async function chooseWorker(lid, wid) {
  const ref = doc('listings/' + lid);
  const lease = await ref.acquire({ holder: S.uid, ttlMs: 10000 });
  if (!lease.acquired) { toast('Bokningen uppdateras just nu – försök igen om en stund.'); return; }
  const snap = await ref.get(); const x = snap.data();
  if (!x || x.status !== 'open' || x.workerId) { toast('Jobbet är redan tillsatt.'); return; }
  const it = S.interests.find(i => i.listingId === lid && i.workerId === wid);
  if (!it || !['interested', 'waitlist'].includes(it.state)) { toast('Joxaren är inte längre intresserad.'); return; }
  const clash = S.listings.find(o => o.id !== lid && o.workerId === wid && ACTIVE.includes(o.status) && overlaps(o, x));
  if (clash) { toast('Joxaren är redan bokad den tiden. Välj någon annan.'); return; }
  const code = rand4(); await privSet('codes', { [lid + '_kund']: code });
  const rr = workerRate(wid).rate; const price = Math.round(rr * x.dur); const fee = Math.round(price * COMMISSION);
  await ref.update({ pay: { rate: rr, price, fee, payout: price - fee, ref: payRef(lid) },
    status: 'booked', workerId: wid, bookedAt: now(), codeHashC: await codeHash(lid, code), codeHashW: null, codeStep: 0, attW: 0, attC: 0, startAt: x.when === 'now' ? now() : x.startAt });
  await doc(`interests/${lid}_${wid}`).update({ state: 'chosen' });
  await notify(wid, 'joxare', `Du har blivit vald för "${x.tpl || catOf(x.cat).name}"! Adressen syns nu i jobbet.`, lid);
  toast('Joxare vald!'); S.ov = { type: 'job', id: lid }; openOv(S.ov);
}

const act = {
  back() { history.length > 1 ? history.back() : go(''); },
  ovx(d) { openOv(d); },
  ov(d) { openOv({ type: d.type, id: d.id, kind: d.kind, lid: d.lid, topic: d.topic, back: S.ov && S.ov.type !== d.type ? S.ov : null }); },
  close() { if (S.ov?.gate) return; const b = S.ov?.back; openOv(b || null); },
  ovbg() { /* bakgrunden är låst – stäng med Tillbaka/krysset */ },
  page(d) { openOv({ type: 'page', p: d.p }); },
  login(d) { setSess(d.app, true); go(d.app); render(true); },
  authmode(d) { S.ui.auth = { ...(S.ui.auth || {}), [d.app]: d.v }; if (d.v !== 'forgot') S.ui.needPw = false; if (!route().endsWith('-login')) go(d.app + '-login'); render(true); scrollTo(0, 0); },
  logout(d) { if (HOSTED) { if (confirm('Logga ut från Joxat på den här enheten?')) HOSTED.logout(); return; } setSess(d.app, false); S.ui.auth = { ...(S.ui.auth || {}), [d.app]: 'login' }; go(d.app + '-login'); toast('Du är utloggad'); render(true); },
  mode(d) { try { localStorage.setItem('jx-mode-' + d.app, d.v); } catch (e) {} render(true); },
  tojobs() { const j = document.getElementById('jx-jobs'); if (j) j.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  needphone() { const el = $('#needphone'); const v = (el?.value || '').trim(); if (v.replace(/\D/g, '').length < 7) { toast('Skriv ett giltigt telefonnummer.'); el?.focus(); return; } guard(async () => { await cprivSet({ phone: v }); toast('Telefonnumret är sparat'); }); },
  needgo(d) { S.ui.acc = { ...(S.ui.acc || {}), [d.acc]: true }; if (S.ov) S.ov = null; go('kund-settings'); },
  bigtext(d) { if (window.jxBigText) window.jxBigText(d.v === '1'); render(true); toast(d.v === '1' ? 'Större text är på' : 'Normal textstorlek'); },
  amode() { const v = mode('admin') === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('jx-mode-admin', v); } catch (e) {} render(true); },
  newcat(d) { openOv({ type: 'svc', id: d.cat }); },
  caldate(d) { saveNl(); const t = (S.ui.nl.startAt || defaultStart()).slice(11, 16); S.ui.nl.startAt = d.v + 'T' + t; render(true); },
  calmonth(d) { saveNl(); const [ds] = (S.ui.nl.startAt || defaultStart()).split('T'); const cur = S.ui.calView || { y: +ds.slice(0, 4), m: +ds.slice(5, 7) - 1 }; const m = cur.m + +d.d; S.ui.calView = { y: cur.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 }; render(true); },
  wheelpick(d, el) { const w = el.closest('.wheel'); const bs = [...w.querySelectorAll('button')]; w.scrollTo({ top: bs.indexOf(el) * 40, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  draftsave() { saveNl(); const n = S.ui.nl; if (!n || !n.cat) return; const id = n.draftId || nid(); const d = { savedAt: now() }; for (const k of DRAFT_KEYS) if (n[k] !== undefined && n[k] !== null && n[k] !== '') d[k] = n[k];
    guard(async () => { await cprivSet({ drafts: { ...((S.cpriv || {}).drafts || {}), [id]: d } }); S.ui.nl = null; S.ui.calView = null; toast('Utkastet är sparat. Du hittar det under plusknappen.'); go('kund-new'); }); },
  draftopen(d) { const dr = ((S.cpriv || {}).drafts || {})[d.id]; if (!dr) return; S.ui.nl = { ...dr, step: 3, draftId: d.id }; delete S.ui.nl.savedAt; S.ui.calView = null; S.ui.err.nl = null; if (route() === 'kund-new') render(true); else go('kund-new'); },
  draftdel(d) { guard(async () => { const ds = { ...((S.cpriv || {}).drafts || {}) }; delete ds[d.id]; await cprivSet({ drafts: ds }); toast('Utkastet är borttaget'); }); },
  svcpick(d) { openOv({ type: 'svcdesc', id: d.cat, tpl: d.tpl, other: !!d.other }); },
  nlimgdel() { saveNl(); S.ui.nl.img = null; render(true); },
  nlsub(d) { saveNl(); const n = S.ui.nl; const go = +d.d; const sub = Math.max(0, Math.min(4, +n.sub || 0));
    if (go > 0) { const e = sub === 0 && !(n.desc || '').trim() ? 'Beskriv vad som ska göras.' : sub === 1 && S.assets && !n.img ? 'Lägg till en bild på jobbet.' : sub === 2 && !(n.address || '').trim() ? 'Ange adressen.' : sub === 3 && !(Math.round(+n.dur) >= 60 && Math.round(+n.dur) <= 480) ? 'Tiden måste vara mellan 60 och 480 minuter.' : ''; if (e) { S.ui.err.nl = e; return render(true); } }
    S.ui.err.nl = null; n.sub = Math.max(0, Math.min(4, sub + go)); render(true); scrollTo(0, 0); },
  nlstep(d) { saveNl(); S.ui.nl.step = +d.s; S.ui.err.nl = null; render(true); },
  nlbill(d) { saveNl(); S.ui.nl.billing = d.v === 'job' ? 'job' : 'time'; render(true); },
  nlwhen(d) { saveNl(); S.ui.nl.when = d.v; if (d.v === 'scheduled' && !S.ui.nl.startAt) S.ui.nl.startAt = defaultStart(); render(true); },
  booktab(d) { S.ui.bookTab = d.v; render(true); },
  rmode(d) { S.ui.radarMode = d.v; render(true); },
  ledit(d) { const x = L(d.id); if (!x || x.status !== 'open' || x.customerId !== S.uid) return;
    const sd = new Date(x.startAt || now()); const c = catOf(x.cat);
    S.ui.nl = { step: 3, editId: x.id, cat: x.cat, tpl: x.tpl || c.name, other: !c.tpl.includes(x.tpl), desc: x.desc || '', follow: x.follow || '', address: x.address || '', instr: x.instr || '', when: x.when, startAt: x.when === 'scheduled' ? `${ymd(sd)}T${pad2(sd.getHours())}:${pad2(sd.getMinutes())}` : null, dur: Math.round((x.dur || 1) * 60), billing: x.billing === 'job' ? 'job' : 'time', img: x.img || null };
    S.ui.err.nl = null; S.ov = null; go('kund-new'); },
  plusnew() { if (S.ui.nl && S.ui.nl.editId) S.ui.nl = null; S.ov = null; S.ui.err.nl = null; if (route() === 'kund-new') { render(true); scrollTo(0, 0); } else go('kund-new'); },
  leditcancel() { const id = S.ui.nl?.editId; S.ui.nl = null; if (id) S.nextOv = { type: 'job', id }; go('kund'); },
  async radar(d, el) { const me = S.d.workers[S.uid]; if (!me || S.ui.radarBusy) return; const want = !(me.online && !inSchool(me));
    if (want && !workerOk(S.uid)) return toast(NOT_OK_MSG); if (want && inSchool(me)) return toast('Du kan inte gå online under lektion eller en rast kortare än 1,5 timme.');
    S.ui.radarBusy = true; S.ui.radarFx = { k: want ? 'on' : 'off', at: Date.now() };
    try { navigator.vibrate?.(want ? [14, 50, 22] : 12); } catch (e) {}
    const box = el.closest('.radarbox'); if (box) { box.classList.remove('fx-on', 'fx-off'); void box.offsetWidth; box.classList.toggle('on', want); box.classList.add('fx-' + (want ? 'on' : 'off')); box.style.setProperty('--fxd', '0ms'); }
    try { await guard(async () => { await doc('workers/' + S.uid).update({ online: want }); }); } finally { S.ui.radarBusy = false; } },
  admtx(d) { S.ui.admTx = Math.max(0, (S.ui.admTx || 0) + +d.v); render(true); },
  atab(d) { S.ui.adminTab = d.v; if ((d.v === 'support' || d.v === 'complaint') && !S.adminTickets) act.aload(); if (d.v === 'pay' && !S.adminReps) act.apayload(); render(true); },
  copy(d) { navigator.clipboard?.writeText(d.text).then(() => toast('Kopierat'), () => toast('Kunde inte kopiera – markera texten manuellt')); },
  readall() { guard(async () => { for (const n of S.notifs.filter(n => !n.read && n.app === appOf(route()))) await doc('notifications/' + n.id).update({ read: true }); }); },
  notif(d) { const n = S.notifs.find(x => x.id === d.id); if (!n) return; if (!n.read) doc('notifications/' + n.id).update({ read: true }).catch(() => {}); if (!n.lid) return; const x = L(n.lid); if (!x) return toast('Jobbet finns inte längre'); const app = appOf(route()); if (app === 'kund' && x.customerId === S.uid && x.status === 'open') openOv({ type: 'choose', id: x.id }); else if ((app === 'kund' && x.customerId === S.uid) || (app === 'joxare' && x.workerId === S.uid)) openOv({ type: 'job', id: x.id }); else openOv({ type: 'wjob', id: x.id }); },
  unskip() { guard(async () => { S.priv.skipped = {}; await doc(`data/users/${S.uid}/skipped`).set({}); }); },
  save(d) { guard(async () => { const s = (S.priv.saved || {})[d.id]; await privSet('saved', { [d.id]: s ? undefined : true }); toast(s ? 'Borttagen från väntelistan' : 'Sparad i väntelistan'); }); },
  interest(d) {
    return guard(async () => {
      const x = L(d.id); const me = S.d.workers[S.uid];
      if (!workerOk(S.uid)) return toast(NOT_OK_MSG);
      if (!x || x.status !== 'open') return toast('Jobbet är inte längre öppet.');
      if (x.when === 'now' && (!me.online || inSchool(me))) return toast('Gå online för att visa intresse för direktjobb.');
      const ref = doc(`interests/${x.id}_${S.uid}`); const ex = await ref.get();
      if (ex.exists && ex.data().state !== 'withdrawn') return toast('Du har redan visat intresse.');
      await ref.set({ listingId: x.id, workerId: S.uid, customerId: x.customerId, state: 'interested', at: now() });
      if ((S.priv.saved || {})[x.id]) await privSet('saved', { [x.id]: undefined });
      await notify(x.customerId, 'kund', `${pubName(me)} vill hjälpa dig med "${x.tpl || catOf(x.cat).name}". Tryck för att välja.`, x.id);
      toast('Intresse skickat!');
    });
  },
  withdraw(d) { guard(async () => { await doc(`interests/${d.id}_${S.uid}`).update({ state: 'withdrawn' }); toast('Intresset är tillbakadraget'); }); },
  pick(d) { pick(d.lid, d.id, d.d); },
  wswipe(d) { wSwipe(d.id, d.d); },
  onway(d) { guard(async () => { const x = L(d.id); await setListing(x.id, { status: 'onway', onwayAt: now() }); await notify(x.customerId, 'kund', `${pubName(S.d.workers[S.uid])} är på väg!`, x.id); shareLoc(x.id).catch(() => {}); }); },
  arrived(d) { guard(async () => { const x = L(d.id); await setListing(x.id, { status: 'arrived', arrivedAt: now() }); await notify(x.customerId, 'kund', `${pubName(S.d.workers[S.uid])} är framme. Visa din säkerhetskod.`, x.id); }); },
  loc(d) { toast('Hämtar position…'); shareLoc(d.id, true).catch(e => toast(dbErr(e))); },
  locc(d) { shareCustLoc(d.id); },
  swishopen(d) { S.ui.swOpened = { ...(S.ui.swOpened || {}), [d.id]: now() }; const x = L(d.id); try { if (x && x.pay && navigator.clipboard) navigator.clipboard.writeText(swishMsg(x)); } catch (e) {} location.href = 'swish://'; },
  payrep(d) { guard(async () => { const x = L(d.id); if (!x || !x.pay || x.customerId !== S.uid) return; await doc(`payreports/${S.uid}/items/${x.id}`).set({ lid: x.id, amount: x.pay.price, ref: x.pay.ref, method: 'swish', at: now() }); toast('Tack! Joxat bekräftar betalningen när den kommit in.'); }); },
  payundo(d) { guard(async () => { await doc(`payreports/${S.uid}/items/${d.id}`).delete(); }); },
  apaid(d) { guard(async () => { const x = L(d.id); if (!x || !x.pay) return; if (S.d.paid[x.id]) return; await doc('paid/' + x.id).set({ lid: x.id, customerId: x.customerId, workerId: x.workerId, amount: x.pay.price, fee: x.pay.fee, payout: x.pay.payout, ref: x.pay.ref, method: 'swish', at: now(), by: S.uid }); await notify(x.customerId, 'kund', `Din betalning på ${kr(x.pay.price)} (${x.pay.ref}) är mottagen. Tack!`, x.id); await notify(x.workerId, 'joxare', `Kundens betalning är mottagen. ${kr(x.pay.payout)} läggs i din plånbok när jobbet är klart.`, x.id); toast('Betalningen är bekräftad'); }); },
  aunpaid(d) { if (!confirm('Ta bort bekräftelsen? Joxarens kredit för jobbet försvinner.')) return; guard(async () => { await doc('paid/' + d.id).delete(); }); },
  apayout(d) { const r = (S.adminReqs || []).find(q => q.id === d.id); if (!r) return; if (d.v === 'paid' && !confirm(`Har du swishat ${kr(r.amount)} till ${r.phone}? Detta registrerar uttaget.`)) return; guard(async () => { await doc('payouts/' + r.id).set({ workerId: r.uid, amount: r.amount, state: d.v, at: now(), by: S.uid }); await notify(r.uid, 'joxare', d.v === 'paid' ? `Ditt uttag på ${kr(r.amount)} är utbetalt till ${r.phone}.` : `Ditt uttag på ${kr(r.amount)} avslogs. Kontakta kundtjänst vid frågor.`, null); }); },
  apayload() { guard(async () => { const reps = [], reqs = []; for (const uid of Object.keys(S.d.customers)) { const s = await S.db.collection(`payreports/${uid}/items`).get(); s.docs.forEach(d => reps.push({ id: d.id, uid, ...d.data() })); } for (const uid of Object.keys(S.d.workers)) { const s = await S.db.collection(`payoutreq/${uid}/items`).get(); s.docs.forEach(d => reqs.push({ id: d.id, uid, ...d.data() })); } S.adminReps = reps; S.adminReqs = reqs; }); },
  wdel(d) { guard(async () => { if (S.d.payouts[d.id]) return toast('Uttaget är redan hanterat.'); await doc(`payoutreq/${S.uid}/items/${d.id}`).delete(); toast('Uttagsbegäran borttagen'); }); },
  loccoff(d) { guard(async () => { await setListing(d.id, { locC: null }); toast('Din plats delas inte längre'); }); },
  acfg() { guard(async () => { await doc('config/app').set({ ...(S.cfg || {}), requireLoc: !reqLoc(), at: now() }); }); },
  setphoto(d) { guard(async () => { const x = L(d.id); if (!x || x.status !== 'verified' || x.photoMode || x.customerId !== S.uid || !PHOTO_CHOICES.includes(d.v)) return; await doc('listings/' + x.id).update({ photoMode: d.v }); await notify(x.workerId, 'joxare', `Kunden valde bildregel: ${PHOTO[d.v]}.`, x.id); }); },
  start(d) { guard(async () => { const x = L(d.id); const why = x && x.status === 'verified' ? startBlock(x) : 'Jobbet kan inte startas i det här läget.'; if (why) return toast(why); await setListing(x.id, { status: 'started', startedAt: now() }, { kind: 'start', by: S.uid }); await notify(x.customerId, 'kund', 'Jobbet har startat!', x.id); }); },
  endreq(d) { guard(async () => { const x = L(d.id); if (!x || x.status !== 'started') return; await setListing(x.id, { status: 'awaiting', endReqAt: now() }, { kind: 'endreq', by: S.uid }); await notify(x.customerId, 'kund', 'Joxaren vill avsluta jobbet – svara JA eller NEJ.', x.id); toast('Väntar på kundens svar'); }); },
  decide(d) { guard(async () => { const x = L(d.id); if (!x || x.status !== 'awaiting' || x.customerId !== S.uid) return;
    if (d.v === 'no') { await setListing(x.id, { status: 'started' }, { kind: 'endno', by: S.uid }); await notify(x.workerId, 'joxare', 'Kunden svarade NEJ – jobbet är inte klart. Fortsätt arbeta.', x.id); return toast('Joxaren får fortsätta arbeta'); }
    const fx = await finalizePrice(x);
    if (x.photoMode === 'none' || phaseDone(x, 'after')) return finishJob(fx);
    await setListing(x.id, { status: 'after', approvedAt: now() }, { kind: 'endyes', by: S.uid }); await notify(x.workerId, 'joxare', 'Kunden godkände avslut – ta efter-bilden.', x.id); }); },
  snap(d) { snapPhoto(d.id, d.kind); },
  testerdel(d) { guard(async () => { if (!confirm('Ta bort ' + d.email + ' som testkonto?')) return; await HOSTED.setTester(d.email, false); S.testers = null; toast(d.email + ' är inte längre testkonto'); render(); }); },
  skip(d) { guard(async () => { const x = L(d.id); const role = myRole(x); if (!x || !canSkip(role)) return toast('Bara testkonton kan hoppa över steg.');
    let next = SKIP_NEXT[x.status]; if (!next) return;
    if (next === 'after' && (!x.photoMode || x.photoMode === 'none')) next = 'done';
    const t = now(); const patch = { status: next };
    if (next === 'onway') patch.onwayAt = t; if (next === 'arrived') patch.arrivedAt = t;
    if (next === 'verified') Object.assign(patch, { codeStep: 2, verifiedAt: t });
    if (next === 'started') patch.startedAt = t; if (next === 'awaiting') patch.endReqAt = t; if (next === 'after') patch.approvedAt = t;
    if (next === 'done') Object.assign(patch, { doneAt: t, approvedAt: x.approvedAt || t, loc: null, locC: null, trail: [] });
    stopCam(); await setListing(x.id, patch, { kind: 'skip', by: S.uid, from: x.status }); toast('Hoppade över: ' + STATUS[x.status]); }); },
  finish(d) { guard(async () => { const x = L(d.id); if (x.status !== 'approved') return toast('Kunden måste godkänna först.'); await setListing(x.id, { status: 'done', doneAt: now(), loc: null, locC: null, trail: [] }); await notify(x.customerId, 'kund', 'Passet är avslutat. Tack för att du använder Joxat!', x.id); }); },
  noshow(d) { guard(async () => { const x = L(d.id); const role = myRole(x); const by = role === 'kund' ? x.workerId : x.customerId; await setListing(x.id, { status: 'cancelled', loc: null, locC: null, trail: [] }, { kind: 'noshow', by, reason: role === 'kund' ? 'Joxaren kom inte' : 'Kunden var inte på plats' }); await notify(by, role === 'kund' ? 'joxare' : 'kund', 'Bokningen har rapporterats som utebliven.', x.id); }); },
  quick(d) { sendMsg(d.id, d.text); },
  addrdel(d) { guard(async () => { const cp = S.cpriv || {}; const a = [...(cp.addresses || [])]; const [rm] = a.splice(+d.i, 1); await cprivSet({ addresses: a, address: cp.address === rm ? (a[0] || '') : cp.address }); }); },
  addrdef(d) { guard(async () => { await cprivSet({ address: (S.cpriv.addresses || [])[+d.i] }); }); },
  schedsave() { const b = S.ui.scan && S.ui.scan.blocks; if (!b) return;
    guard(async () => { await doc('workers/' + S.uid).update({ schedule: b.map(x => ({ d: +x.d, f: x.f, t: x.t })), scheduleAt: now() }); S.ui.scan = null; toast('Ditt skolschema är sparat.'); }); },
  schdel(d) { guard(async () => { const s = [...(S.d.workers[S.uid].schedule || [])]; s.splice(+d.i, 1); await doc('workers/' + S.uid).update({ schedule: s }); }); },
  diditgo() { guard(async () => { try { const r = await HOSTED.diditStart(location.origin + location.pathname); if (r && r.already) return toast('Ditt ID är redan verifierat.'); if (r && r.url) { location.href = r.url; return; } } catch (e) { S.ui.idvOff = true; render(true); toast(e.message || 'Kunde inte starta ID-kontrollen.'); } }); },
  idsend() { const c = S.idcheck || {}; if (!c.idFront || !c.idSelfie) return toast('Ta båda bilderna först.');
    guard(async () => { await doc('idchecks/' + S.uid).set({ ...c, idSentAt: now() }); toast('Skickat! Vi hör av oss när ID:t är granskat.'); }); },
  aidok(d) { guard(async () => { const v = S.d.verifications[d.id] || {}; await doc('verifications/' + d.id).set({ ...v, idVerified: true, idVerifiedAt: now(), idRejected: null, idRejectedAt: null, by: S.uid }); await notify(d.id, 'joxare', 'Ditt ID är verifierat.', null); toast('ID godkänt'); }); },
  apnr(d) { guard(async () => { const s = await doc('idchecks/' + d.id).get(); S.ui.pnr = { ...(S.ui.pnr || {}), [d.id]: s.exists ? s.data() : { pnr: 'Saknas' } }; }); },
  averif(d) { guard(async () => { const v = S.d.verifications[d.id] || {}; await doc('verifications/' + d.id).set({ ...v, [d.f]: !v[d.f], [d.f + 'At']: now(), by: S.uid }); }); },
  ablock(d) { guard(async () => { const b = S.d.blocks[d.id]?.blocked; await doc('blocks/' + d.id).set({ blocked: !b, at: now() }); if (!b) await doc('workers/' + d.id).get().then(s => s.exists && s.data().online ? doc('workers/' + d.id).update({ online: false }) : 0); }); },
  aload() { guard(async () => { const ids = [...new Set([...Object.keys(S.d.customers), ...Object.keys(S.d.workers)])]; const out = []; for (const uid of ids) { const s = await S.db.collection(`tickets/${uid}/items`).get(); s.docs.forEach(d => out.push({ id: d.id, uid, ...d.data() })); } S.adminTickets = out; }); },
  aclose(d) { guard(async () => { await doc(`tickets/${d.uid}/items/${d.id}`).update({ status: 'closed' }); const t = S.adminTickets.find(x => x.id === d.id); if (t) t.status = 'closed'; }); }
};
function pickService(cat, tpl, other) {
  saveNl(); const prev = S.ui.nl || {}; const same = prev.cat === cat;
  S.ui.nl = { ...(same ? prev : { when: 'now' }), step: 3, cat, tpl, other: !!other, follow: same ? prev.follow : '' }; S.ui.err.nl = null;
  if (route() === 'kund-new') { S.ov = null; render(true); scrollTo(0, 0); } else go('kund-new');
}
function saveNl() { const f = $('form[data-form=nl3]') || $('form[data-form=nl2]'); if (!f) return; const fd = new FormData(f); for (const [k, v] of fd) if (typeof v === 'string') S.ui.nl[k] = v; }
async function cprivSet(patch) { const next = { ...(S.cpriv || {}), ...patch }; S.cpriv = next; await doc('cprivate/' + S.uid).set(next); }
async function finishJob(x) {
  await setListing(x.id, { status: 'done', doneAt: now(), approvedAt: x.approvedAt || now(), loc: null, locC: null, trail: [] }, { kind: 'done', by: S.uid });
  if (x.customerId === S.uid) await notify(x.workerId, 'joxare', 'Jobbet är godkänt och klart. Tack!', x.id);
  else await notify(x.customerId, 'kund', x.pay ? `Jobbet är klart! Swisha ${kr(x.pay.price)} till Joxat – öppna appen för betalningsuppgifterna.` : 'Jobbet är godkänt och klart. Tack!', x.id);
}
/* ---------- camera: in-app capture, private storage ---------- */
async function startCam() {
  const v = $('#camv'); if (!v || v._on) return; v._on = 1; const st = $('#camst');
  const fallback = msg => { const w = $('#camwrap'), f = $('#camfb'), b = $('#snap'); if (w) w.hidden = true; if (b) b.hidden = true; if (f) f.hidden = false; if (st) st.textContent = msg; bindFiles(); };
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-gum');
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (!v.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    stopCam(); S.cam = stream; v.srcObject = stream; await v.play().catch(() => {});
    $('#snap').disabled = false; st.textContent = 'Rikta kameran mot jobbet och tryck på Ta bild.';
  } catch (e) { fallback('Kameran kan inte öppnas direkt här. Tryck på knappen – telefonens kamera öppnas och bilden måste tas nu.'); }
}
function stopCam() { if (S.cam) { S.cam.getTracks().forEach(t => t.stop()); S.cam = null; } }
async function snapPhoto(lid, kind) {
  const v = $('#camv'); if (!v || !v.videoWidth) return toast('Kameran är inte redo än.');
  const c = document.createElement('canvas'); const sc = Math.min(1, 1600 / v.videoWidth); c.width = v.videoWidth * sc; c.height = v.videoHeight * sc;
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); if (!b) return toast('Kunde inte ta bilden.');
  await savePhoto(lid, kind, new File([b], `${kind}-${now()}.jpg`, { type: 'image/jpeg' }));
}
async function savePhoto(lid, kind, file) {
  if (S.busy) return; S.busy = true; const st = $('#camst'); if (st) st.textContent = 'Sparar bilden…'; const sb = $('#snap'); if (sb) sb.disabled = true;
  try {
    const x = L(lid); const role = myRole(x); if (!x || !needPhoto(x, role)) throw { msg: 'Ingen bild krävs av dig just nu.' };
    const asset = await upload(file, 'image', 'private');
    await S.db.collection(`photos/${S.uid}/items`).add({ listingId: lid, role, kind, asset, at: now() });
    { const cur = await doc('listings/' + lid).get(); await doc('listings/' + lid).update({ ph: { ...((cur.data() || {}).ph || {}), [phKey(kind, role)]: now() } }); }
    stopCam(); toast(kind === 'before' ? 'Före-bilden är sparad' : 'Efter-bilden är sparad');
  } catch (e) { toast(e.msg || dbErr(e)); if (st) st.textContent = e.msg || 'Försök igen.'; if (sb) sb.disabled = false; }
  finally { S.busy = false; render(true); }
}
const GEO_ERR = { 1: 'Platsåtkomst nekades.', 2: 'Positionen kunde inte bestämmas just nu.', 3: 'Det tog för lång tid att hämta positionen.' };
function locPatch(x, p) {
  const pt = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy || 0), at: now() };
  const tr = [...(x.trail || [])]; const last = tr[tr.length - 1];
  if (!last || distM({ lat: last[0], lng: last[1] }, pt) > 15) tr.push([pt.lat, pt.lng, pt.at]);
  return { loc: pt, trail: tr.slice(-40), locNote: null };
}
async function shareLoc(lid, manual) {
  const geo = navigator.geolocation;
  const fail = async (msg) => { stopWatch(lid); await setListing(lid, { loc: null, locNote: msg }); if (manual) toast(msg); };
  if (!geo) return fail('Platstjänster stöds inte i den här webbläsaren.');
  await new Promise(res => geo.getCurrentPosition(async p => { const x = L(lid); if (x) await setListing(lid, locPatch(x, p)); startWatch(lid); if (manual) toast('Livekartan är aktiv'); res(); },
    async e => { await fail((GEO_ERR[e && e.code] || 'Platsen är inte tillgänglig.') + ' ' + geoHelp()); res(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }));
}
function startWatch(lid) {
  S.watch = S.watch || {}; if (S.watch[lid] != null || !navigator.geolocation?.watchPosition) return;
  let lastW = 0, lastPt = null;
  S.watch[lid] = navigator.geolocation.watchPosition(p => {
    const x = L(lid); if (!x || !TRACKED.includes(x.status) || x.workerId !== S.uid) return stopWatch(lid);
    const pt = { lat: p.coords.latitude, lng: p.coords.longitude }; const moved = lastPt ? distM(lastPt, pt) : 1e9;
    if (now() - lastW < 15000 && moved < 30) return; // throttle writes
    lastW = now(); lastPt = pt; setListing(lid, locPatch(x, p)).catch(e => console.warn(e));
  }, e => { if (e && e.code === 1) { stopWatch(lid); setListing(lid, { locNote: GEO_ERR[1] + ' ' + geoHelp() }).catch(() => {}); } }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
}
function stopWatch(lid) { if (S.watch && S.watch[lid] != null) { navigator.geolocation?.clearWatch(S.watch[lid]); delete S.watch[lid]; } }
async function shareCustLoc(lid) {
  const geo = navigator.geolocation; if (!geo) return toast('Platstjänster stöds inte i den här webbläsaren.');
  toast('Hämtar din plats…');
  geo.getCurrentPosition(p => setListing(lid, { locC: { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), at: now() } }).then(() => toast('Din plats visas på kartan')).catch(e => toast(dbErr(e))),
    e => toast((GEO_ERR[e && e.code] || 'Platsen är inte tillgänglig.') + ' ' + geoHelp()), { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
}
async function sendMsg(lid, text, img) {
  text = (text || '').trim(); if (!text && !img) return;
  try { await S.db.collection(`chats/${lid}/msgs`).add({ from: S.uid, role: myRole(L(lid)), text: text.slice(0, 1000), img: img || null, at: now() }); const x = L(lid); const mr = myRole(x); const to = mr === 'kund' ? x.workerId : x.customerId; if (!S.ui.lastMsgNote || now() - S.ui.lastMsgNote > 60000) { S.ui.lastMsgNote = now(); notify(to, mr === 'kund' ? 'joxare' : 'kund', 'Nytt meddelande i chatten.', lid); } } catch (e) { toast(dbErr(e)); }
}

/* ---------- forms ---------- */
// Testkonton (webbversionen): admin lägger till och tar bort e-postadresser när som helst.
function testersCard() {
  if (!HOSTED || !HOSTED.listTesters) return '';
  if (!S.testers && !S.testersLoading) { S.testersLoading = true; HOSTED.listTesters().then(r => { S.testers = r; }, e => { S.testers = { error: dbErr(e) }; }).finally(() => { S.testersLoading = false; render(); }); }
  const list = S.testers;
  const rows = !list ? '<p class="mute small">Laddar…</p>' : list.error ? `<p class="err">${esc(list.error)}</p>` : !list.length ? '<p class="mute small">Inga testkonton ännu.</p>'
    : `<ul class="stack" style="list-style:none;padding:0;margin:0">${list.map(t => `<li class="row" style="justify-content:space-between;gap:10px"><span><strong>${esc(t.email)}</strong> <span class="pill ${t.registered ? 'ok' : 'warn'}">${t.registered ? 'Konto skapat' : 'Inte registrerad än'}</span></span><button type="button" class="btn sm bad" data-act="testerdel" data-email="${esc(t.email)}" aria-label="Ta bort ${esc(t.email)} som testkonto">Ta bort</button></li>`).join('')}</ul>`;
  return `<section class="card stack" style="max-width:640px;margin-bottom:16px" aria-labelledby="tst-h"><h2 id="tst-h">Testkonton</h2>
    <p class="mute small">Lägg till en e-postadress och registrera dig sedan med den på inloggningssidan. Testkonton får knappen "Hoppa över steg" i jobb där både kunden och joxaren är testkonton. Riktiga användares jobb påverkas aldrig.</p>
    <form class="row" data-form="testerAdd" style="gap:8px;flex-wrap:wrap"><label class="f" style="flex:1 1 240px">E-post<input class="i" type="email" name="email" required autocomplete="off" placeholder="test1@exempel.se"></label><button class="btn pri" style="align-self:flex-end">Lägg till</button></form>
    ${rows}</section>`;
}
const forms = {
  async regKund(fd, f) {
    const v = Object.fromEntries(fd); const err = m => { f.querySelector('[data-err]').textContent = m; };
    if (!v.firstName.trim() || !v.lastName.trim()) return err('Fyll i för- och efternamn.');
    if (!ORTER.includes(v.ort)) return err('Välj din ort i listan.');
    if (v.address.trim().length < 3) return err('Fyll i din gatuadress.');
    if (!validEmail(v.email || '')) return err('Fyll i en giltig e-postadress.');
    if (!validPhone(v.phone)) return err('Fyll i ett giltigt svenskt telefonnummer.');
    { const pe = pwErr(v); if (pe) return err(pe); }
    if (!v.photo || !v.photo.size) return err('Profilbild krävs så att joxaren vet vem de möter.');
    if (!v.terms) return err('Du behöver godkänna villkoren.');
    if (S.d.customers[S.uid]) return err('Det finns redan ett kundkonto för dig. Logga in i stället.');
    err('');
    await guard(async () => {
      const addr = /,/.test(v.address) ? v.address.trim() : `${v.address.trim()}, ${v.ort}`;
      await doc('cprivate/' + S.uid).set({ phone: v.phone.trim(), lastName: v.lastName.trim().slice(0, 40), address: addr, addresses: [addr], entry: '', ...(await newCreds(v.email, v.pw)) });
      const photo = await upload(v.photo, 'image');
      await doc('customers/' + S.uid).set({ firstName: v.firstName.trim().slice(0, 40), lastName: lastInit(v.lastName), ort: v.ort, photo, createdAt: now(), terms: now() });
      S.ui.auth = { ...(S.ui.auth || {}), kund: 'login' }; setSess('kund', true); go('kund'); try { if (!localStorage.getItem('jx-welcomed')) { localStorage.setItem('jx-welcomed', '1'); toast('Välkommen till Joxat!'); } } catch (e) {}
    });
  },
  async regJoxare(fd, f) {
    const v = Object.fromEntries(fd); const err = m => { f.querySelector('[data-err]').textContent = m; };
    if (!v.firstName.trim() || !v.lastName.trim()) return err('Fyll i för- och efternamn.');
    if (!validPnr(v.pnr)) return err('Personnumret är inte giltigt.');
    v.school = schoolOf(v); if (!ALL_SCHOOLS.includes(v.school)) return err(v.level === 'uni' ? 'Välj ditt universitet i listan.' : 'Välj din gymnasieskola i listan.');
    if (!ORTER.includes(v.ort)) return err('Välj var du bor i listan.');
    if (!validEmail(v.email)) return err('Fyll i en giltig e-postadress.');
    if (!validPhone(v.phone)) return err('Fyll i ett giltigt svenskt telefonnummer.');
    { const pe = pwErr(v); if (pe) return err(pe); }
    if (S.d.workers[S.uid]) return err('Det finns redan ett joxarkonto för dig. Logga in i stället.');
    if (!v.photo || !v.photo.size) return err('Profilbild krävs.');
    if (!v.cv || !v.cv.size) return err('CV krävs (PDF).');
    if (!v.terms) return err('Du behöver godkänna avtalet.');
    err(''); if (S.busy) return; S.busy = true; const btn = f.querySelector('button.pri'); btn.disabled = true; btn.textContent = 'Sparar…';
    try {
      const photo = await upload(v.photo, 'image'); const cv = await upload(v.cv, 'pdf');
      await doc('idchecks/' + S.uid).set({ pnr: v.pnr.replace(/\s/g, ''), phone: v.phone.trim(), lastName: v.lastName.trim().slice(0, 40), cvName: v.cv.name.slice(0, 100), ...(await newCreds(v.email, v.pw)) });
      await doc('workers/' + S.uid).set({ firstName: v.firstName.trim().slice(0, 40), lastName: lastInit(v.lastName), school: v.school, ort: v.ort, bio: (v.bio || '').trim().slice(0, 400), program: (v.program || '').trim().slice(0, 80), showProgram: !!v.showProgram, photo, cv, online: false, schedule: [], distance: 10, createdAt: now(), agreement: now() });
      S.busy = false; S.ui.auth = { ...(S.ui.auth || {}), joxare: 'login' }; setSess('joxare', true); go('joxare'); toast('Välkommen, joxare!'); render(true);
    } catch (e) { S.busy = false; err(e.msg || dbErr(e)); btn.disabled = false; btn.textContent = 'Skapa joxarkonto'; }
  },
  async loginPw(fd, f) {
    const app = f.dataset.app; const v = Object.fromEntries(fd); const err = m => { f.querySelector('[data-err]').textContent = m; };
    if (!validEmail(v.email || '') || !v.pw) return err('Fyll i e-post och lösenord.');
    S.ui.lastEmail = v.email.trim();
    const prof = app === 'kund' ? S.d.customers[S.uid] : S.d.workers[S.uid];
    if (!prof) return err(`Vi hittade inget ${app === 'kund' ? 'kund' : 'joxar'}konto. Är du ny? Skapa ett konto.`);
    const c = app === 'kund' ? S.cpriv : S.idcheck;
    if (!c || !c.pwHash) { S.ui.needPw = true; S.ui.auth = { ...(S.ui.auth || {}), [app]: 'forgot' }; render(true); return toast('Ditt konto saknar lösenord – välj ett.'); }
    const tries = S.ui.pwTries || 0; if (tries >= 5) return err('För många försök. Använd "Glömt lösenord?".');
    const btn = f.querySelector('button.pri'); btn.disabled = true;
    const ok = c.email === v.email.trim().toLowerCase() && await pwHash(v.pw, c.pwSalt) === c.pwHash;
    btn.disabled = false;
    if (!ok) { S.ui.pwTries = tries + 1; return err('Fel e-post eller lösenord.'); }
    S.ui.pwTries = 0; setSess(app, true); go(app); toast('Inloggad'); render(true);
  },
  async setPw(fd, f) {
    const app = f.dataset.app; const v = Object.fromEntries(fd); const err = m => { f.querySelector('[data-err]').textContent = m; };
    if (!validEmail(v.email || '')) return err('Fyll i en giltig e-postadress.');
    { const pe = pwErr(v); if (pe) return err(pe); }
    await guard(async () => {
      const creds = await newCreds(v.email, v.pw);
      if (app === 'kund') await cprivSet(creds); else await doc('idchecks/' + S.uid).set({ ...(S.idcheck || {}), ...creds });
      S.ui.needPw = false; S.ui.pwTries = 0; S.ui.auth = { ...(S.ui.auth || {}), [app]: 'login' }; setSess(app, true); go(app); toast('Lösenordet är sparat');
    });
  },
  async changePw(fd, f) {
    const app = f.dataset.app; const v = Object.fromEntries(fd); const c = app === 'kund' ? S.cpriv : S.idcheck;
    if (HOSTED) { if (!validPw(v.pw || '')) return toast('Lösenordet måste vara minst 8 tecken och innehålla både bokstav och siffra.'); if (v.pw !== v.pw2) return toast('Lösenorden matchar inte.'); return guard(async () => { await HOSTED.changePassword(v.cur || '', v.pw); f.reset(); toast('Lösenordet är ändrat'); }); }
    if (c && c.pwHash && await pwHash(v.cur || '', c.pwSalt) !== c.pwHash) return toast('Nuvarande lösenord stämmer inte.');
    { const pe = pwErr(v); if (pe) return toast(pe); }
    await guard(async () => { const creds = await newCreds(c?.email || '', v.pw); creds.email = c?.email || creds.email; if (app === 'kund') await cprivSet(creds); else await doc('idchecks/' + S.uid).set({ ...(S.idcheck || {}), ...creds }); f.reset(); toast('Lösenordet är ändrat'); });
  },
  svcDesc(fd, f) { const v = Object.fromEntries(fd); const err = m => { f.querySelector('[data-err]').textContent = m; }; const other = !!f.dataset.other;
    const title = other ? (v.title || '').trim() : f.dataset.tpl; if (other && title.length < 3) return err('Skriv kort vad du behöver hjälp med (minst 3 tecken).');
    if ((v.desc || '').trim().length < 5) return err('Beskriv vad som ska göras (minst 5 tecken).');
    const prev = S.ui.nl && S.ui.nl.cat === f.dataset.cat ? S.ui.nl : { when: 'now' };
    S.ui.nl = { ...prev, step: 3, sub: 1, cat: f.dataset.cat, tpl: title.slice(0, 60), other, desc: v.desc.trim(), follow: (v.follow || '').trim() }; S.ui.err.nl = null; S.ov = null;
    if (route() === 'kund-new') render(true); else go('kund-new'); },
  nl2(fd) { const c = catOf(S.ui.nl.cat); const v = Object.fromEntries(fd);
    if (c.tpl.length) { if (!S.ui.nl.tpl) { S.ui.err.nl = 'Välj ett snabbval.'; return render(true); } S.ui.nl.follow = (v.follow || '').trim(); }
    else { if (!(v.tpl || '').trim()) { S.ui.err.nl = 'Beskriv kort vad du behöver hjälp med.'; return render(true); } S.ui.nl.tpl = v.tpl.trim(); }
    S.ui.err.nl = null; S.ui.nl.step = 3; render(true); },
  async nl3(fd) {
    if (!S.ui.nl?.editId && kundMissing().length) return toast('Lägg till profilbild och telefon ovanför knappen först.');
    saveNl(); const n = S.ui.nl; const err = m => { S.ui.err.nl = m; render(true); };
    if (!(n.desc || '').trim()) return err('Skriv en beskrivning.');
    if (!n.editId && myListings().some(mustPay)) return err('Du behöver swisha för ditt senaste jobb innan du kan lägga upp ett nytt.');
    if (S.assets && !n.img) return err('Lägg till en bild på jobbet. Den hjälper joxaren att förstå vad som ska göras.');
    if ((n.address || '').trim().length < 5) return err('Skriv adressen där jobbet ska göras.');
    const durMin = Math.round(+n.dur); if (!(durMin >= 60 && durMin <= 480)) return err('Uppskattad tid måste vara minst 60 och högst 480 minuter.'); const dur = Math.round(durMin / 60 * 10000) / 10000;
    let startAt = now();
    if (n.when === 'scheduled') { startAt = new Date(n.startAt || '').getTime(); if (!startAt) return err('Välj dag och tid i kalendern.'); if (startAt < now() + 3600e3 - 60e3) return err('Schemalagd tid måste vara minst en timme fram i tiden.'); if (startAt > now() + 90 * 864e5) return err('Du kan boka högst 90 dagar fram.'); }
    S.ui.err.nl = null;
    if (n.editId) { const x = L(n.editId);
      if (!x || x.status !== 'open' || x.customerId !== S.uid) return err('Annonsen kan inte längre ändras.');
      return guard(async () => {
        await doc('listings/' + x.id).update({ cat: n.cat, tpl: n.tpl || null, follow: n.follow || '', desc: n.desc.trim().slice(0, 800), address: n.address.trim().slice(0, 160), instr: (n.instr || '').trim().slice(0, 400), when: n.when === 'scheduled' ? 'scheduled' : 'now', startAt, dur, billing: n.billing === 'job' ? 'job' : 'time', img: n.img || null, editedAt: now() });
        for (const i of activeInts(x)) await notify(i.workerId, 'joxare', `Annonsen "${x.tpl || catOf(x.cat).name}" har ändrats. Titta igenom den igen.`, x.id); S.ui.nl = null; S.ui.calView = null; toast('Ändringarna är sparade.'); S.nextOv = { type: 'job', id: x.id }; go('kund');
      }); }
    await guard(async () => {
      const id = nid();
      await doc('listings/' + id).set({ customerId: S.uid, cat: n.cat, tpl: n.tpl || null, follow: n.follow || '', desc: n.desc.trim().slice(0, 800), address: n.address.trim().slice(0, 160), instr: (n.instr || '').trim().slice(0, 400), when: n.when === 'scheduled' ? 'scheduled' : 'now', startAt, dur, billing: n.billing === 'job' ? 'job' : 'time', img: n.img || null, photoMode: null, ph: {}, status: 'open', workerId: null, events: [], createdAt: now() });
      const cp = S.cpriv || {}; if (!(cp.addresses || []).includes(n.address.trim())) await cprivSet({ addresses: [...(cp.addresses || []), n.address.trim()] });
      if (n.draftId) { const ds = { ...((S.cpriv || {}).drafts || {}) }; delete ds[n.draftId]; await cprivSet({ drafts: ds }); }
      S.ui.nl = null; S.ui.calView = null;
      if (n.when === 'scheduled') toast('Annonsen är publicerad. Du får en notis när joxare visar intresse.');
      else { toast('Annonsen är publicerad!'); S.nextOv = { type: 'choose', id }; }
      go('kund');
    });
  },
  async kProfile(fd) { const v = Object.fromEntries(fd); if (!v.firstName.trim() || !v.lastName.trim()) return toast('Namn krävs.'); if (v.phone && !validPhone(v.phone)) return toast('Ogiltigt telefonnummer.'); await guard(async () => { await doc('customers/' + S.uid).update({ firstName: v.firstName.trim().slice(0, 40), lastName: lastInit(v.lastName) }); await cprivSet({ lastName: v.lastName.trim().slice(0, 40), phone: v.phone.trim() }); toast('Sparat'); }); },
  async kAddr(fd) { const a = (fd.get('addr') || '').trim(); if (a.length < 5) return toast('Fyll i en adress.'); await guard(async () => { const cp = S.cpriv || {}; await cprivSet({ addresses: [...new Set([...(cp.addresses || []), a])], address: cp.address || a }); toast('Adress tillagd'); }); },
  async wProfile(fd) {
    const v = Object.fromEntries(fd); v.school = schoolOf(v); if (!ALL_SCHOOLS.includes(v.school)) return toast(v.level === 'uni' ? 'Välj ditt universitet i listan.' : 'Välj din gymnasieskola i listan.'); if (!ORTER.includes(v.ort)) return toast('Välj var du bor i listan.');
    if (S.busy) return; S.busy = true; render(true);
    try { const patch = { school: v.school, ort: v.ort, bio: (v.bio || '').trim().slice(0, 400), program: (v.program || '').trim().slice(0, 80), showProgram: !!v.showProgram };
      if (v.photo && v.photo.size) patch.photo = await upload(v.photo, 'image'); if (v.cv && v.cv.size) patch.cv = await upload(v.cv, 'pdf');
      await doc('workers/' + S.uid).update(patch); toast('Profilen är sparad'); } catch (e) { toast(e.msg || dbErr(e)); } finally { S.busy = false; render(true); }
  },
  async schAdd(fd) { const v = Object.fromEntries(fd); const ds = fd.getAll('d').map(Number); if (!ds.length) return toast('Välj minst en dag.'); if (!v.f || !v.t || v.f >= v.t) return toast('Sluttiden måste vara efter starttiden.'); await guard(async () => { await doc('workers/' + S.uid).update({ schedule: [...(S.d.workers[S.uid].schedule || []), ...ds.map(d => ({ d, f: v.f, t: v.t }))] }); toast('Schemat är uppdaterat'); }); },
  async chat(fd, f) { const t = fd.get('text'); f.reset(); await sendMsg(f.dataset.id, t); f.querySelector('input').focus(); },
  async code(fd, f) {
    const code = (fd.get('code') || '').trim(); const lid = f.dataset.id;
    if (!/^\d{4}$/.test(code)) return toast('Koden är fyra siffror.');
    if (window.JOXAT_RPC) {
      // webbversionen: koden kontrolleras på servern (hashen är aldrig synlig, max 5 försök)
      return guard(async () => {
        const x = L(lid); const r = await window.JOXAT_RPC.verifyCode(lid, code);
        if (!r.ok) return toast(r.message || 'Fel kod.');
        await notify(x && x.customerId, 'kund', 'Koden stämde! Välj nu vem som tar bilder.', lid); toast('Koden är verifierad');
      });
    }
    await guard(async () => {
      const snap = await doc('listings/' + lid).get(); const x = { id: lid, ...snap.data() }; const role = myRole(x);
      if (x.status !== 'arrived') return toast('Koden kan bara anges när joxaren är framme.');
      if (role !== 'joxare') return toast('Det är joxaren som matar in kundens kod.');
      if ((x.attW || 0) >= MAX_CODE_TRIES) return toast('För många försök.');
      if (await codeHash(lid, code) === x.codeHashC) { await setListing(lid, { status: 'verified', verifiedAt: now(), codeStep: 2 }, { kind: 'verified', by: S.uid }); await notify(x.customerId, 'kund', 'Koden stämde! Välj nu vem som tar bilder.', lid); toast('Koden är verifierad'); }
      else { await doc('listings/' + lid).update({ attW: (x.attW || 0) + 1 }); toast('Fel kod.'); }
    });
  },
  async review(fd, f) {
    const lid = f.dataset.id; const x = L(lid); const role = myRole(x); const st = +fd.get('stars');
    if (!role || !['approved', 'done'].includes(x.status)) return toast('Omdöme kan bara lämnas efter godkänt jobb.');
    if (!(st >= 1 && st <= 5)) return toast('Välj 1–5 stjärnor.');
    await guard(async () => {
      const ref = doc(`reviews/${lid}_${role}`); if ((await ref.get()).exists) { toast('Du har redan lämnat omdöme.'); return openOv(null); }
      await ref.set({ listingId: lid, from: S.uid, to: role === 'kund' ? x.workerId : x.customerId, role, stars: st, text: (fd.get('text') || '').trim().slice(0, 500), at: now() });
      toast('Tack för ditt omdöme!'); openOv(S.ov?.back || null);
    });
  },
  aidno(fd, f) { const reason = (fd.get('reason') || '').trim(); if (reason.length < 3) return toast('Skriv kort varför ID:t nekas.');
    guard(async () => { const id = f.dataset.id; const v = S.d.verifications[id] || {}; await doc('verifications/' + id).set({ ...v, idVerified: false, idRejected: reason.slice(0, 160), idRejectedAt: now(), by: S.uid }); await notify(id, 'joxare', 'Ditt ID kunde inte godkännas. Öppna Profil för att se varför och skicka nya bilder.', null); toast('ID nekat – joxaren har fått en notis'); }); },
  async ticket(fd, f) {
    const v = Object.fromEntries(fd); if (!v.subject.trim() || !v.body.trim()) return toast('Välj vad det gäller och skriv ett meddelande.');
    if (f.dataset.kind === 'complaint' && !v.lid) return toast('Välj vilken bokning det gäller.');
    await guard(async () => { await S.db.collection(`tickets/${S.uid}/items`).add({ type: f.dataset.kind, app: v.app, lid: v.lid || null, subject: v.subject.trim().slice(0, 100), body: v.body.trim().slice(0, 2000), status: 'open', replies: [], at: now() }); toast('Ärendet är skickat. Vi svarar här i appen.'); openOv(null); });
  },
  async cancel(fd, f) {
    const x = L(f.dataset.id); const role = myRole(x); const info = cancelInfo(x, role); const reason = (fd.get('reason') || '').trim();
    if (info.late && reason.length < 3) return toast('Ange en orsak.');
    if (!['open', 'booked', 'onway'].includes(x.status)) return toast('Bokningen kan inte avbokas i det här läget.');
    await guard(async () => {
      if (role === 'kund' && x.status === 'open' && !x.workerId) { const ints = activeInts(x); openOv(null); await doc('listings/' + x.id).delete(); for (const i of ints) { await doc(`interests/${x.id}_${i.workerId}`).update({ state: 'cancelled' }).catch(() => {}); await notify(i.workerId, 'joxare', `Annonsen "${x.tpl || catOf(x.cat).name}" har tagits bort.`, x.id); } toast('Annonsen är borttagen'); openOv(null); return; }
      if (role === 'kund') { await setListing(x.id, { status: 'cancelled', loc: null, locC: null, trail: [] }, { kind: 'cancel', by: S.uid, late: !!info.late, regret: !!info.regret, reason: reason || (info.regret ? 'Ånger' : 'Avbokad av kund') }); if (x.workerId) await notify(x.workerId, 'joxare', `Kunden har avbokat "${x.tpl || catOf(x.cat).name}".`, x.id); }
      else { await setListing(x.id, { status: 'open', workerId: null, codeHashC: null, codeHashW: null, codeStep: 0, loc: null, bookedAt: null }, { kind: 'cancel', by: S.uid, late: !!info.late, reason: reason || 'Avbokad av joxare' }); await doc(`interests/${x.id}_${S.uid}`).update({ state: 'cancelled' }); await notify(x.customerId, 'kund', `Joxaren avbokade "${x.tpl || catOf(x.cat).name}". Annonsen är öppen igen.`, x.id); }
      toast('Avbokat'); openOv(null);
    });
  },
  async testerAdd(fd) { const e = String(fd.get('email') || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast('Skriv en giltig e-postadress.');
    await guard(async () => { await HOSTED.setTester(e, true); S.testers = null; const inp = document.querySelector('form[data-form=testerAdd] [name=email]'); if (inp) inp.value = ''; toast(e + ' är nu testkonto'); }); },
  async importData(fd) { const f = fd.get('file'); if (!f || !f.size) return toast('Välj exportfilen först.'); let data; try { data = JSON.parse(await f.text()); } catch (e) { return toast('Filen är inte giltig JSON.'); }
    await guard(async () => { const r = await HOSTED.importData(data); toast(`Importerat: ${r.docs} dokument, ${r.accounts} konton. Logga ut och in igen för att se din data.`); }); },
  async withdraw(fd) { const v = Object.fromEntries(fd); const amt = Math.floor(+v.amount); const wal = walletOf(S.uid);
    if (!(amt >= 1)) return toast('Ange ett belopp i hela kronor.'); if (amt > wal.balance) return toast(`Du kan ta ut högst ${kr(wal.balance)}.`); if (!validPhone(v.phone || '')) return toast('Ange ditt Swish-nummer (svenskt mobilnummer).');
    await guard(async () => { await S.db.collection(`payoutreq/${S.uid}/items`).add({ amount: amt, phone: v.phone.trim(), at: now() }); toast('Uttaget är begärt – Joxat swishar pengarna till dig.'); }); },
  async swishCfg(fd) { const v = Object.fromEntries(fd); const nr = (v.nr || '').replace(/[\s-]/g, ''); if (nr && !/^(123\d{7}|0\d{8,9}|\+46\d{8,9})$/.test(nr)) return toast('Ange ett giltigt Swish-nummer (123 xxx xx xx för företag, eller mobilnummer).');
    await guard(async () => { await doc('config/app').set({ ...(S.cfg || {}), swishNumber: (v.nr || '').trim(), swishName: (v.name || '').trim().slice(0, 60), at: now() }); toast('Swish-uppgifterna är sparade'); }); },
  async areply(fd, f) { const text = (fd.get('text') || '').trim(); if (!text) return; await guard(async () => { const t = S.adminTickets.find(x => x.id === f.dataset.id); const replies = [...(t.replies || []), { by: 'admin', text: text.slice(0, 2000), at: now() }]; await doc(`tickets/${f.dataset.uid}/items/${f.dataset.id}`).update({ replies, status: 'answered' }); t.replies = replies; t.status = 'answered'; await notify(f.dataset.uid, t.app, `Support har svarat på "${t.subject}".`, null); }); }
};
const changes = {
  tsort(el) { S.ui.tsort = el.value; render(true); },
  async online(el) { const me = S.d.workers[S.uid]; if (el.checked && inSchool(me)) { el.checked = false; return toast('Du kan inte gå online under lektion eller en rast kortare än 1,5 timme.'); } await guard(async () => { await doc('workers/' + S.uid).update({ online: el.checked }); }); },
  async schedimg(el) { const f = el.files && el.files[0]; if (!f || !HOSTED || !HOSTED.scanSchedule) return;
    if (!/^image\//.test(f.type)) { S.ui.scan = { err: 'Välj en bild.' }; return render(true); }
    S.ui.scan = { busy: true }; render(true);
    try { const { b64, mime } = await shrinkImage(f, 1800); const r = await HOSTED.scanSchedule(b64, mime);
      S.ui.scan = r && r.ok && r.blocks && r.blocks.length ? { blocks: r.blocks } : { err: (r && r.reason) || 'Det gick inte att läsa schemat. Ta en tydligare bild av hela veckan.' };
    } catch (e) { S.ui.scan = { err: e.message || 'Kunde inte läsa schemat just nu.' }; }
    render(true); },
  distance(el) { el.previousElementSibling && (el.closest('label').querySelector('output').textContent = el.value + ' km'); clearTimeout(changes.dt); changes.dt = setTimeout(() => doc('workers/' + S.uid).update({ distance: +el.value }).catch(e => toast(dbErr(e))), 600); },
  async camfile(el) { const f = el.files[0]; if (!f) return; if (f.lastModified && now() - f.lastModified > 10 * 60e3) { el.value = ''; return toast('Bilden måste tas nu med kameran – äldre bilder från galleriet godtas inte.'); } await savePhoto(el.dataset.id, el.dataset.kind, f); },
  async kphoto(el) { const f = el.files[0]; if (!f) return; try { toast('Laddar upp…'); const id = await upload(f, 'image'); await doc('customers/' + S.uid).update({ photo: id }); toast('Profilbilden är uppdaterad'); } catch (e) { toast(e.msg || dbErr(e)); } render(true); },
  async wphoto(el) { const f = el.files[0]; if (!f) return; try { toast('Laddar upp…'); const id = await upload(f, 'image'); await doc('workers/' + S.uid).update({ photo: id }); toast('Profilbilden är uppdaterad'); } catch (e) { toast(e.msg || dbErr(e)); } render(true); },
  async idimg(el) { const f = el.files[0]; if (!f) return; const k = el.dataset.k; if (!['idFront', 'idSelfie'].includes(k)) return;
    try { toast('Laddar upp bilden…'); const id = await upload(f, 'image', 'id'); await doc('idchecks/' + S.uid).set({ ...(S.idcheck || {}), [k]: id }); toast('Bilden är sparad'); } catch (e) { toast(e.msg || dbErr(e)); } },
  async wcv(el) { const f = el.files[0]; if (!f) return; try { toast('Laddar upp…'); const id = await upload(f, 'pdf'); await doc('workers/' + S.uid).update({ cv: id }); if (S.idcheck) await doc('idchecks/' + S.uid).update({ cvName: f.name.slice(0, 100) }); toast('CV:t är uppdaterat'); } catch (e) { toast(e.msg || dbErr(e)); } render(true); },
  async nlimg(el) { const f = el.files[0]; if (!f) return; saveNl(); try { toast('Laddar upp bild…'); S.ui.nl.img = await upload(f, 'image'); if (S.ui.err.nl && /bild/i.test(S.ui.err.nl)) S.ui.err.nl = null; toast('Bilden är tillagd'); } catch (e) { toast(e.msg || dbErr(e)); } render(true); },
  async chatimg(el) { const f = el.files[0]; if (!f) return; try { toast('Laddar upp bild…'); const id = await upload(f, 'image'); await sendMsg(el.dataset.id, '', id); } catch (e) { toast(e.msg || dbErr(e)); } }
};

document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; const a = act[el.dataset.act]; if (!a) return; if (el.tagName === 'A') e.preventDefault(); a(el.dataset, el, e); });
document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); if (f.dataset.form !== 'chat') document.activeElement?.blur?.(); const fn = forms[f.dataset.form]; if (fn) fn(new FormData(f), f); });
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && !el._direct && changes[el.dataset.change]) changes[el.dataset.change](el); });
// File inputs get a direct listener so a pick still counts if a live update re-renders the page while the picker is open.
function bindFiles() { document.querySelectorAll('input[type=file][data-change]').forEach(el => { if (el._direct) return; el._direct = true; el.addEventListener('change', () => changes[el.dataset.change] && changes[el.dataset.change](el)); }); }
document.addEventListener('input', e => { if (e.target.matches('[data-tsearch]')) { const q = e.target.value.trim().toLowerCase(); let n = 0; document.querySelectorAll('.tm-card[data-q]').forEach(c => { const hit = !q || q.split(/\s+/).every(w => c.dataset.q.includes(w)); c.hidden = !hit; n += hit; }); const no = document.querySelector('.tm-none'); if (no) no.hidden = n > 0; return; } if (e.target.dataset.change === 'distance') changes.distance(e.target);
  if (e.target.dataset.filter === 'svclist') { const q = e.target.value.trim().toLowerCase(); let n = 0; document.querySelectorAll('#svclist .svcopt').forEach(b => { const hit = !q || b.textContent.toLowerCase().includes(q); b.hidden = !hit; n += hit; }); const nr = document.querySelector('#svclist [data-noresult]'); if (nr) nr.hidden = n > 0; } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.ov) act.close(); });
/* pointer-reactive light across the app (fine pointers). Only CSS variables on the hovered elements change. */
(() => {
  const mq = matchMedia('(hover: hover) and (pointer: fine)'), rm = matchMedia('(prefers-reduced-motion: reduce)');
  const SEL = '[data-app=admin] .admrail, [data-app=admin] .glass, [data-app=admin] .admtx, [data-app=admin] .card, [data-app=admin] .scroll, [data-app=admin] .admgoal, .admcard, .card.tap, .cat, .door, .planbtn, .btn';
  let raf = 0, ev = null, lastCard = null;
  const frame = () => { raf = 0; const e = ev; if (!e) return;
    const t = e.target instanceof Element ? e.target : null; if (!t) return;
    for (let el = t.closest(SEL); el; el = el.parentElement && el.parentElement.closest(SEL)) {
      const r = el.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
      el.style.setProperty('--mx', x + 'px'); el.style.setProperty('--my', y + 'px');
      if (el.classList.contains('admcard') && !rm.matches) { el.classList.add('tracking'); el.style.setProperty('--ry', ((x / r.width - .5) * 8).toFixed(2) + 'deg'); el.style.setProperty('--rx', ((.5 - y / r.height) * 8).toFixed(2) + 'deg'); lastCard = el; }
    }
    if (lastCard && !t.closest('.admcard')) { lastCard.classList.remove('tracking'); lastCard.style.setProperty('--rx', '0deg'); lastCard.style.setProperty('--ry', '0deg'); lastCard = null; }
  };
  document.addEventListener('pointermove', e => { if (!mq.matches || e.pointerType !== 'mouse') return; ev = e; if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
  document.addEventListener('pointerleave', () => { if (lastCard) { lastCard.classList.remove('tracking'); lastCard.style.setProperty('--rx', '0deg'); lastCard.style.setProperty('--ry', '0deg'); lastCard = null; } });
})();
/* Intoningar spelas bara direkt efter ett sidbyte eller när en ruta öppnas – inte när sidan ritas om av en uppdatering. */
let settleT = 0;
function unsettle() { const h = document.documentElement; h.classList.remove('settled'); clearTimeout(settleT); settleT = setTimeout(() => h.classList.add('settled'), 650); }
function onNav() { unsettle(); const nx = S.nextOv; S.nextOv = null; if (nx) openOv(nx); else if (S.ov) openOv(null); else render(true); scrollTo(0, 0); }
addEventListener(PATHS ? 'popstate' : 'hashchange', onNav);
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => render(true));
new MutationObserver(() => render(true)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* =====================================================================
   INIT
   ===================================================================== */
/* =====================================================================
   TEAM (steg 1): grupper av verifierade joxare som kunder kan skicka förfrågan till.
   teams/<id> = teamet (ledaren skriver) · teamok/<id> = Joxats godkännande + avtalad provision (bara admin)
   teamreq/<id> = kundens förfrågan, teamets prisförslag och diskussionen
   ===================================================================== */
const TEAM_FEE_DEFAULT = 0.15; // bara förslag i adminrutan – provisionen avtalas med varje team och sparas i teamok/<id>.fee
const TEAM_MAIL = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent('Ansökan om att starta ett team') + '&body=' + encodeURIComponent('Hej Joxat!\n\nVi vill starta ett team. Svar på dina frågor:\n\nTeamnamn:\nInriktning (t.ex. städ, flytt, trädgård, teknik, hårklippning):\nNamn på alla som är med (alla måste vara verifierade joxare):\nErfarenhet inom området:\nTidigare jobb eller referenser:\nÖnskat pris per timme för teamet:\nTider ni kan jobba (t.ex. 08–12 eller 17–19):\n\nMed vänlig hälsning\n');
const TSTAT = { open: 'Väntar på teamet', offered: 'Prisförslag att svara på', accepted: 'Överenskommet', declined: 'Avböjd' };
const TDAYS = ['Vardagar', 'Helger', 'Alla dagar', 'Måndagar', 'Tisdagar', 'Onsdagar', 'Torsdagar', 'Fredagar', 'Lördagar', 'Söndagar'];
// Exempelprofiler (visas bara om admin inte stängt av dem under Inställningar). De ligger i koden, inte i databasen, och går inte att skicka förfrågan till.
const DEMO = (() => {
  const D = 24 * 3600 * 1000, t = Date.now();
  const rv = [['Punktlig, trevlig och väldigt noggrann. Rekommenderas!', 5], ['Snabb hjälp och bra kommunikation.', 5], ['Jättebra jobbat, bokar igen.', 4], ['Duktig och glad – allt blev klart i tid.', 5], ['Mycket nöjd, tack!', 5]];
  const mk = (n, f, l, school, program, bio, avg, cnt, done) => ({ id: 'demo-' + n, firstName: f, lastName: l, school, program, showProgram: true, bio, avg, cnt, done });
  const ws = [
    mk(1, 'Elin', 'Andersson', 'Linnéuniversitetet', 'Ekonomprogrammet', 'Noggrann och van vid att städa ihop med andra.', 4.9, 21, 26),
    mk(2, 'Omar', 'Khalil', 'Linnéuniversitetet', 'Maskinteknik', 'Stark, ordentlig och bra på att planera bärjobb.', 4.8, 17, 20),
    mk(3, 'Siri', 'Lindqvist', 'Katedralskolan', 'Samhällsprogrammet', 'Gillar att få saker att se fräscha ut.', 4.7, 12, 14),
    mk(4, 'Noah', 'Berg', 'Teknikum', 'Teknikprogrammet', 'Hjälper gärna till med teknik och gör det enkelt att förstå.', 5.0, 9, 11),
    mk(5, 'Maja', 'Sjöberg', 'Linnéuniversitetet', 'Biologi', 'Älskar trädgård och att vara utomhus.', 4.8, 15, 18),
    mk(6, 'Leo', 'Holm', 'Kungsmadskolan', 'Naturvetenskap', 'Pålitlig och alltid i tid.', 4.6, 8, 10),
    mk(7, 'Alva', 'Nilsson', 'Linnéuniversitetet', 'Design', 'Kreativ, och bra på att ge klipp och stil.', 4.9, 13, 16),
    mk(8, 'Ali', 'Rashid', 'Teknikum', 'Fordon och transport', 'Praktisk och bra på tunga lyft.', 4.7, 10, 12),
    mk(9, 'Ida', 'Persson', 'Katedralskolan', 'Estetiska programmet', 'Snabb, glad och noggrann.', 4.8, 11, 13),
    mk(10, 'Hugo', 'Ek', 'Linnéuniversitetet', 'Datateknik', 'Teknikintresserad och tålmodig.', 4.9, 14, 17),
    mk(11, 'Nora', 'Thorsson', 'Kungsmadskolan', 'Samhällsvetenskap', 'Ordning och reda är min grej.', 4.7, 7, 8),
    mk(12, 'Jonas', 'Fransson', 'Linnéuniversitetet', 'Byggnadsteknik', 'Van vid att arbeta både ute och inne.', 4.8, 9, 11),
    mk(13, 'Wilma', 'Dahl', 'Katedralskolan', 'Naturvetenskap', 'Hjälpsam och positiv.', 4.9, 6, 7),
    mk(14, 'Samir', 'Mahmoud', 'Teknikum', 'Elprogrammet', 'Bra på tekniska uppgifter.', 4.8, 8, 9)
  ];
  const w = {}; ws.forEach(x => { w[x.id] = x; });
  const rate = id => { const x = w[id]; const list = rv.slice(0, 3).map(([text, stars], i) => ({ stars, text, at: t - (6 + i * 9) * D })); const good = Math.round(x.cnt * 0.9); return { rate: Math.min(200, 90 + good * 5), done: x.done, good, avg: x.avg, n: x.cnt, list }; };
  const hr = (a, b, c, d) => [{ days: a, from: b, to: c }, ...(d ? [{ days: d[0], from: d[1], to: d[2] }] : [])];
  const tm = (n, name, cat, focus, leader, members, services, hours, bio) => ({ id: 'demo-t' + n, name, cat, focus, leader, members, services, hours, bio, priceNote: 'Slutpriset avtalas med dig i prisförslaget.' });
  const sv = (name, from, to, unit) => ({ name, from, to: to || null, unit: unit || 'job' });
  const teams = [
    tm(1, 'Växjö Städteam', 'stad', 'Hemstäd och flyttstäd', 'demo-1', ['demo-1', 'demo-3', 'demo-9'], [sv('Hemstädning (upp till 60 kvm)', 900, 1400), sv('Flyttstädning', 1800, 3500), sv('Fönsterputs', 600, 1200), sv('Extra städtimme', 280, null, 'hour')], hr('Vardagar', '16:00', '19:00', ['Helger', '09:00', '15:00']), 'Tre studenter som städar tillsammans. Vi kommer med egen utrustning och är klara på halva tiden.'),
    tm(2, 'Flyttkrafterna', 'bara', 'Flytt och tunga lyft', 'demo-2', ['demo-2', 'demo-8', 'demo-6', 'demo-12'], [sv('Flytt av lägenhet (1–2 rum)', 2500, 4000), sv('Flytt av lägenhet (3+ rum)', 4500, 8000), sv('Tömma förråd', 1200, 2500), sv('Extra bärtimme', 420, null, 'hour')], hr('Alla dagar', '08:00', '12:00', ['Alla dagar', '17:00', '19:00']), 'Fyra starka joxare för flytt, bärhjälp och tömning av förråd. Vi lyfter säkert och tar hand om dina saker.'),
    tm(3, 'Grönt & Fint', 'tradgard', 'Trädgårdsskötsel', 'demo-5', ['demo-5', 'demo-13', 'demo-12'], [sv('Gräsklippning (villatomt)', 500, 900), sv('Häckklippning', 600, 1200), sv('Rensa rabatter', 700, 1300), sv('Snöskottning (uppfart)', 250, 450)], hr('Vardagar', '17:00', '19:00', ['Lördagar', '08:00', '14:00']), 'Gräsklippning, häckklippning, rensning och snöskottning med eget redskap.'),
    tm(4, 'TechHjälpen', 'teknik', 'Hjälp med mobil, dator och wifi', 'demo-4', ['demo-4', 'demo-10', 'demo-14'], [sv('Sätta upp wifi och router', 500, 800), sv('Installera TV och ljud', 600, 1000), sv('Hjälp med mobil eller dator', 300, null, 'hour')], hr('Vardagar', '16:00', '19:00'), 'Vi sätter upp wifi, TV, mobiler och datorer och förklarar så att du förstår.'),
    tm(5, 'Fade Crew', 'annat', 'Hårklippning', 'demo-7', ['demo-7', 'demo-11'], [sv('Herrklippning', 250, 350), sv('Damklippning', 350, 600), sv('Barnklippning', 200, 300)], hr('Helger', '10:00', '16:00', ['Vardagar', '17:00', '19:00']), 'Klippning och styling hemma hos dig. Vi har egen maskin och sax.')
  ];
  return { w, teams, rate };
})();
const showDemo = () => !S.cfg || S.cfg.showDemo !== false;
const isDemo = id => String(id || '').startsWith('demo');
const wById = id => S.d.workers[id] || (showDemo() ? DEMO.w[id] : null);
const vById = id => S.d.verifications[id] || (isDemo(id) ? { idVerified: true, schoolVerified: true } : {});
const verifiedW = id => { const v = vById(id); return !!(v.idVerified && v.schoolVerified); };
const teamOk = id => isDemo(id) || !!(S.d.teamok[id] && S.d.teamok[id].ok);
const teamFee = id => { const f = S.d.teamok[id] && S.d.teamok[id].fee; return typeof f === 'number' ? f : TEAM_FEE_DEFAULT; };
const allTeams = () => [...Object.entries(S.d.teams).map(([id, t]) => ({ id, ...t })), ...(showDemo() ? DEMO.teams : [])];
const teamById = id => allTeams().find(t => t.id === id);
const liveTeams = () => allTeams().filter(t => teamOk(t.id));
const myTeams = () => allTeams().filter(t => !isDemo(t.id) && (t.leader === S.uid || (t.members || []).includes(S.uid)));
const teamMembers = t => (t.members || []).filter(id => wById(id) && verifiedW(id));
const teamServices = t => (t.services && t.services.length) ? t.services : (t.rate ? [{ name: 'Arbete', from: t.rate, to: t.rateMax || null, unit: 'hour' }] : []);
const svPrice = v => `${v.to && v.to > v.from ? v.from.toLocaleString('sv-SE') + '–' + v.to.toLocaleString('sv-SE') : v.from.toLocaleString('sv-SE')} kr${v.unit === 'hour' ? '/h' : ''}`;
const priceText = t => { const l = teamServices(t); if (!l.length) return 'Pris enligt offert'; const m = l.reduce((a, v) => (v.from < a.from ? v : a), l[0]); return (l.length > 1 || (m.to && m.to > m.from) ? 'Från ' : '') + m.from.toLocaleString('sv-SE') + ' kr' + (m.unit === 'hour' ? '/h' : ''); };
function teamStats(t) {
  const ids = teamMembers(t); let n = 0, sum = 0, done = 0;
  for (const id of ids) { const r = workerRate(id); n += r.n || 0; sum += (r.avg || 0) * (r.n || 0); done += r.done || 0; }
  return { members: ids.length, n, avg: n ? sum / n : 0, done };
}
const hoursText = t => (t.hours || []).map(h => `${h.days} ${h.from}–${h.to}`).join(' · ') || 'Efter överenskommelse';
function teamLogo(t, cls = '') {
  if (t.logo) return `<img class="tlogo ${cls}" src="${blob(t.logo)}" alt="">`;
  let h = 0; for (const c of String(t.name || '')) h = (h * 31 + c.charCodeAt(0)) % 360;
  const ini = String(t.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  return `<span class="tlogo ${cls}" style="background:linear-gradient(135deg,hsl(${h} 80% 62%),hsl(${(h + 30) % 360} 75% 42%));color:#fff" aria-hidden="true">${esc(ini)}</span>`;
}
const TCOL = { stad: ['#9CBDF2', '#6F97DE'], bara: ['#F5B98A', '#E2915A'], tradgard: ['#93CFA8', '#62AE80'], teknik: ['#B6A4F0', '#8E78DA'], sno: ['#98D0EA', '#68AED2'], djur: ['#EBC48C', '#CF9F5E'], arenden: ['#EBA3C6', '#CF77A3'], annat: ['#F2A8A2', '#D97C75'] };
const tcol = t => TCOL[t.cat] || TCOL.annat;
const tStep = x => x.status === 'declined' ? -1 : S.d.paid[x.id] ? 3 : x.status === 'accepted' ? 2 : x.status === 'offered' ? 1 : 0;
function tStepper(x) {
  const st = tStep(x); if (st < 0) return `<div class="tm-steps off"><span class="pill bad">${x.withdrawn ? 'Tillbakadragen' : 'Avböjd'}</span></div>`;
  const L = ['Förfrågan', 'Prisförslag', 'Överenskommet', 'Betalt'];
  return `<ol class="tm-steps" aria-label="Status: ${esc(L[st])}">${L.map((l, i) => `<li class="${i < st ? 'done' : i === st ? 'now' : ''}"><span class="d" aria-hidden="true">${i < st ? '✓' : i + 1}</span><span class="l">${l}</span></li>`).join('')}</ol>`;
}
const isoDay = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const dayIn = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
const nextDow = w => { const d = new Date(); d.setDate(d.getDate() + ((w - d.getDay() + 7) % 7 || 7)); return isoDay(d); };
const tChip = (name, v, label) => `<button type="button" data-act="tfill" data-name="${esc(name)}" data-v="${esc(v)}">${esc(label || v)}</button>`;
const tNeedsMe = x => (x.customerId === S.uid && x.status === 'offered') || (x.leader === S.uid && x.status === 'open');
const tSearchTxt = t => [t.name, t.focus, catOf(t.cat).name, ...teamServices(t).map(v => v.name)].join(' ').toLowerCase();
const avStack = (ids, n = 4) => `<span class="tm-avs">${ids.slice(0, n).map(id => avatar(wById(id), 0, 'xs')).join('')}${ids.length > n ? `<span class="avatar xs more">+${ids.length - n}</span>` : ''}</span>`;
const memberRow = id => { const w = wById(id); if (!w) return ''; const r = workerRate(id); return `<button class="tm-mem" data-act="ov" data-type="worker" data-id="${esc(id)}">${avatar(w, 0, 'sm')}<span class="grow"><strong>${esc(pubName(w))}</strong><span class="mute small">${esc(w.school || '')}${w.showProgram && w.program ? ' · ' + esc(w.program) : ''}</span></span><span class="tm-mem-r">${r.n ? `<span class="tm-rate">★ ${r.avg.toFixed(1)}</span>` : '<span class="newbadge">Ny</span>'}<span class="mute small">${r.done} jobb</span></span></button>`; };
function teamCard(t) {
  const c = catOf(t.cat); const st = teamStats(t); const [a, b] = tcol(t); const mem = teamMembers(t);
  return `<button class="tm-card" data-act="ov" data-type="team" data-id="${esc(t.id)}" data-q="${esc(tSearchTxt(t))}" style="--ta:${a};--tb:${b}">
   <span class="tm-cover" aria-hidden="true"><span class="tm-em">${c.em}</span></span>
   <span class="tm-body"><span class="tm-head">${teamLogo(t)}<span class="grow"><strong class="tm-name">${esc(t.name)}</strong><span class="tm-focus">${esc(t.focus || c.name)}</span></span><span class="tm-price"><small>${priceText(t).startsWith('Från') ? 'från' : ''}</small>${esc(priceText(t).replace(/^Från /, ''))}</span></span>
   <span class="tm-meta"><span class="tm-rate">★ ${st.n ? st.avg.toFixed(1) : 'Ny'}</span>${st.n ? `<span class="mute">${st.n} ${st.n === 1 ? "omdöme" : "omdömen"}</span>` : ''}<span class="dot" aria-hidden="true"></span><span class="mute">${st.done} jobb</span><span class="grow"></span>${avStack(mem)}</span>
   <span class="tm-hours">${esc(hoursText(t))}</span></span></button>`;
}
function kTeams() {
  const cat = S.ui.tcat || ''; const sort = S.ui.tsort || 'rate'; const all = liveTeams();
  const minP = t => { const l = teamServices(t); return l.length ? Math.min(...l.map(v => v.from)) : 1e9; };
  const list = (cat ? all.filter(t => t.cat === cat) : all).slice().sort((p, q) => sort === 'price' ? minP(p) - minP(q) : sort === 'jobs' ? teamStats(q).done - teamStats(p).done : teamStats(q).avg - teamStats(p).avg);
  const cats = CATS.filter(c => all.some(t => t.cat === c.id));
  const mine = S.treqs.filter(x => x.customerId === S.uid).sort((a, b) => (tNeedsMe(b) - tNeedsMe(a)) || (b.at - a.at));
  const act = mine.filter(tNeedsMe).length;
  return `<div class="tm-intro"><div><strong>Boka ett helt team</strong><p>Små grupper av verifierade joxare som jobbar ihop och sätter sitt eget pris.</p></div><ul><li>✓ Granskade av Joxat</li><li>✓ Pris innan du bestämmer dig</li><li>✓ Betala tryggt via Joxat</li></ul></div>
  ${mine.length ? `<section class="tm-sec"><div class="row between"><h2>Dina förfrågningar</h2>${act ? `<span class="pill warn">${act} att svara på</span>` : `<span class="pill">${mine.length}</span>`}</div><div class="tm-reqs">${mine.map(x => { const t = teamById(x.tid) || { name: 'Team', cat: 'annat' }; const [a, b] = tcol(t); return `<button class="tm-req" data-act="ov" data-type="treq" data-id="${esc(x.id)}" style="--ta:${a};--tb:${b}"><span class="row">${teamLogo(t)}<span class="grow"><strong>${esc(t.name)}</strong><span class="mute small">${esc((x.desc || '').slice(0, 60))}</span></span></span>${tStepper(x)}${x.status === 'offered' && x.offer ? `<span class="tm-req-cta">Prisförslag ${kr(x.offer.price)} · svara →</span>` : x.status === 'accepted' && !S.d.paid[x.id] ? '<span class="tm-req-cta">Överenskommet · betala →</span>' : ''}</button>`; }).join('')}</div></section>` : ''}
  <section class="tm-sec"><h2>Team i Växjö</h2>
  <div class="tm-tools"><label class="tm-search"><span aria-hidden="true">🔍</span><input type="search" data-tsearch placeholder="Sök team eller tjänst, t.ex. flyttstäd" aria-label="Sök team"></label>
   <select class="i tm-sort" data-change="tsort" aria-label="Sortera"><option value="rate" ${sort === 'rate' ? 'selected' : ''}>Bäst betyg</option><option value="price" ${sort === 'price' ? 'selected' : ''}>Lägst pris</option><option value="jobs" ${sort === 'jobs' ? 'selected' : ''}>Flest jobb</option></select></div>
  ${cats.length > 1 ? `<div class="tm-chips" role="group" aria-label="Filtrera">${[['', 'Alla'], ...cats.map(c => [c.id, c.em + ' ' + c.name])].map(([id, n]) => `<button data-act="tcat" data-v="${id}" aria-pressed="${cat === id}">${esc(n)}</button>`).join('')}</div>` : ''}
  <div class="tm-list">${list.length ? list.map(teamCard).join('') : '<div class="empty">Inga team är öppna ännu.</div>'}<p class="mute tm-none" hidden>Inget team matchar sökningen.</p></div></section>`;
}
function wTeamsCard() {
  const mine = myTeams(); const reqs = S.treqs.filter(x => x.leader === S.uid && x.status !== 'declined'); const open = reqs.filter(x => x.status === 'open').length;
  return `<div class="card stack tm-wcard"><div class="row between"><h2>Team</h2>${open ? `<span class="pill warn">${open} ny${open > 1 ? 'a' : ''}</span>` : ''}</div>
   ${mine.length ? mine.map(t => { const [a, b] = tcol(t); const n = reqs.filter(x => x.tid === t.id && x.status === 'open').length; return `<button class="tm-mine" data-act="ov" data-type="team" data-id="${esc(t.id)}" style="--ta:${a};--tb:${b}">${teamLogo(t)}<span class="grow"><strong>${esc(t.name)}</strong><span class="mute small">${t.leader === S.uid ? 'Du är teamledare' : 'Du är med i teamet'}${n ? ` · ${n} ny förfrågan` : ''}</span></span><span class="pill ${teamOk(t.id) ? 'ok' : (S.d.teamok[t.id] ? 'bad' : 'warn')}">${teamOk(t.id) ? 'Godkänt' : S.d.teamok[t.id] ? 'Avslaget' : 'Väntar'}</span></button>`; }).join('')
   : `<p class="mute small">Jobba ihop med andra joxare under eget namn och pris. Mejla oss för att starta ett team.</p>`}
   <a class="btn" href="${TEAM_MAIL}">${mine.length ? 'Mejla oss om ett nytt team' : 'Mejla oss och be om ett team'}</a></div>`;
}
function adminTeams() {
  const rows = Object.entries(S.d.teams).map(([id, t]) => { const ok = S.d.teamok[id]; const ld = S.d.workers[t.leader]; const names = (t.members || []).map(m => { const w = S.d.workers[m]; return w ? `${esc(pubName(w))}${verifiedW(m) ? '' : ' ej verifierad'}` : 'okänd'; }).join(', ');
    return `<tr><td><div class="row">${teamLogo(t)}<span><strong>${esc(t.name)}</strong><br><span class="small">${esc(t.focus || catOf(t.cat).name)}</span></span></div></td><td>${esc(ld ? fullOrInit(ld) : 'okänd')}<br><span class="small">${names}</span></td><td>${priceText(t)}<br><span class="small">${esc(hoursText(t))}</span></td><td><span class="pill ${ok ? (ok.ok ? 'ok' : 'bad') : 'warn'}">${ok ? (ok.ok ? 'Godkänt' : 'Avslaget') : 'Väntar'}</span></td><td><label class="small">Provision % <input class="i" type="number" name="fee" min="0" max="60" step="0.5" value="${Math.round(((ok && typeof ok.fee === 'number') ? ok.fee : TEAM_FEE_DEFAULT) * 1000) / 10}" style="width:80px"></label></td><td><div class="row"><button class="btn sm pri" data-act="teamdec" data-id="${esc(id)}" data-ok="1">${ok && ok.ok ? 'Spara provision' : 'Godkänn'}</button><button class="btn sm" data-act="ov" data-type="teamform" data-id="${esc(id)}">Ändra</button><button class="btn sm bad" data-act="teamdec" data-id="${esc(id)}" data-ok="0">${ok && ok.ok ? 'Dra tillbaka' : 'Avslå'}</button></div></td></tr>`; });
  return `<p class="mute small" style="max-width:720px">Joxare mejlar er när de vill starta ett team. När du beslutat att ett team är okej skapar du det här åt dem. Provisionen avtalar du med varje team – det är den procent Joxat behåller på teamets jobb.</p><div><button class="btn pri" data-act="ov" data-type="teamform">Skapa team</button></div>${rows.length ? `<div class="scroll"><table><thead><tr><th>Team</th><th>Ledare och medlemmar</th><th>Pris och tider</th><th>Status</th><th>Avgift</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<div class="empty">Inga team ännu.</div>'}${adminTeamPay()}`;
}
const demoCard = () => `<div class="card stack" style="max-width:640px;margin-top:16px"><h2>Exempelprofiler</h2><label class="switch"><span>Visa exempelteam och exempeljoxare för kunder</span><input type="checkbox" data-act="acfgdemo" ${showDemo() ? 'checked' : ''}></label><p class="mute small">Exempelprofilerna ligger bara i appen, inte i databasen, och kunder kan inte skicka förfrågan till dem. Stäng av innan skarp lansering.</p></div>`;

Object.assign(OV, {
  team(o) {
    const t = teamById(o.id); if (!t) return sheet('Team', '<div class="empty">Teamet finns inte.</div>');
    const c = catOf(t.cat); const mem = teamMembers(t); const mine = t.leader === S.uid && !isDemo(t.id); const ok = teamOk(t.id); const [a, b] = tcol(t);
    const reqs = mine ? S.treqs.filter(x => x.tid === t.id).sort((p, q) => q.at - p.at) : [];
    const canAsk = !mine && ok && !!S.d.customers[S.uid]; const st = teamStats(t); const allV = mem.length > 0 && mem.every(verifiedW);
    return sheet('Team', `<div class="tm-page" style="--ta:${a};--tb:${b}">
     <div class="tm-hero"><span class="tm-hero-em" aria-hidden="true">${c.em}</span>${teamLogo(t, 'lg')}<div class="tm-hero-t"><h2>${esc(t.name)}</h2><p>${esc(t.focus || c.name)}</p></div></div>
     <div class="tm-badges"><span class="pill ${ok ? 'ok' : 'warn'}">${ok ? '✓ Godkänt av Joxat' : 'Väntar på godkännande'}</span>${allV ? '<span class="pill ok">✓ Alla ID- och skolverifierade</span>' : ''}<span class="pill">Bara ungdomar</span></div>
     <div class="tm-stats"><div><strong>${st.n ? st.avg.toFixed(1) : '–'}</strong><span>★ betyg${st.n ? ` (${st.n})` : ''}</span></div><div><strong>${st.done}</strong><span>utförda jobb</span></div><div><strong>${mem.length}</strong><span>joxare</span></div></div>
     ${t.bio ? `<p class="tm-bio">${esc(t.bio)}</p>` : ''}
     <section class="tm-box"><h3>Tjänster och priser</h3><ul class="tm-prices">${teamServices(t).map(v => `<li><span>${esc(v.name)}</span><strong>${svPrice(v)}</strong></li>`).join('') || '<li><span class="mute">Pris enligt offert</span></li>'}</ul>${t.priceNote ? `<p class="mute small">${esc(t.priceNote)}</p>` : ''}</section>
     <section class="tm-box"><h3>Arbetstider</h3><div class="tm-hrs">${(t.hours || []).map(h => `<span><b>${esc(h.days)}</b>${esc(h.from)}–${esc(h.to)}</span>`).join('') || '<span>Efter överenskommelse</span>'}</div></section>
     <section class="tm-box"><h3>Så jobbar teamet</h3><div class="tm-mems">${mem.map(memberRow).join('') || '<div class="empty">Inga verifierade medlemmar.</div>'}</div></section>
     ${!mine ? `<section class="tm-box tm-how"><h3>Så funkar det</h3><ol><li><b>Skicka en förfrågan</b><span>Beskriv jobbet och när du vill ha hjälp.</span></li><li><b>Få ett prisförslag</b><span>Teamet svarar med pris och tid. Ni kan chatta först.</span></li><li><b>Godkänn och betala</b><span>Inget är bindande förrän du godkänner. Du swishar till Joxat.</span></li></ol></section>` : ''}
     ${mine ? `${reqs.length ? (() => { const G = { nya: reqs.filter(x => x.status === 'open'), pag: reqs.filter(x => x.status === 'offered' || (x.status === 'accepted' && !S.d.payouts[x.id])), klara: reqs.filter(x => x.status === 'declined' || S.d.payouts[x.id]) }; const tab = S.ui.ttab && G[S.ui.ttab] ? S.ui.ttab : (G.nya.length ? 'nya' : 'pag'); const shown = G[tab];
     return `<section class="tm-box"><h3>Förfrågningar</h3><div class="seg tm-tabs" role="group" aria-label="Visa">${[['nya', 'Nya'], ['pag', 'Pågående'], ['klara', 'Klara']].map(([k, n]) => `<button data-act="ttab" data-v="${k}" aria-pressed="${tab === k}">${n}${G[k].length ? ` <b>${G[k].length}</b>` : ''}</button>`).join('')}</div><div class="tm-reqs">${shown.length ? '' : '<p class="mute small">Inget här just nu.</p>'}${shown.map(x => `<button class="tm-req" data-act="ov" data-type="treq" data-id="${esc(x.id)}"><span class="row">${avatar(S.d.customers[x.customerId], 1, 'sm')}<span class="grow"><strong>${esc(pubName(S.d.customers[x.customerId]))}</strong><span class="mute small">${esc((x.desc || '').slice(0, 70))}</span></span></span>${tStepper(x)}</button>`).join('')}</div></section>`; })() : '<p class="mute small">Inga förfrågningar än.</p>'}${teamAcctCard(t)}<button class="btn" data-act="ov" data-type="teamform" data-id="${esc(t.id)}">Redigera team</button>` : ''}
     ${canAsk ? `<div class="tm-cta"><span><small>${priceText(t).startsWith('Från') ? 'Från' : 'Pris'}</small><strong>${esc(priceText(t).replace(/^Från /, ''))}</strong></span><button class="btn pri big" data-act="treqnew" data-id="${esc(t.id)}">Skicka förfrågan</button></div>` : (!mine && ok && !S.d.customers[S.uid] ? '<div class="note">Skapa ett kundkonto för att skicka förfrågan till teamet.</div>' : '')}</div>`);
  },
  treqnew(o) {
    const t = teamById(o.id); if (!t) return sheet('Förfrågan', '<div class="empty">Teamet finns inte.</div>'); const [a, b] = tcol(t);
    return sheet('Ny förfrågan', `<form class="stack tm-new" data-form="treqNew" data-id="${esc(t.id)}" style="--ta:${a};--tb:${b}">
     <div class="tm-to">${teamLogo(t)}<span><span class="mute small">Till</span><strong>${esc(t.name)}</strong></span></div>
     ${teamServices(t).length ? `<div><p class="small" style="margin:0 0 6px"><strong>Vad gäller det?</strong> <span class="mute">Tryck för att lägga till</span></p><div class="tm-chips">${teamServices(t).map(v => `<button type="button" data-act="tsvc" data-v="${esc(v.name)}">${esc(v.name)}</button>`).join('')}</div></div>` : ''}
     <label class="f">Beskriv jobbet<textarea class="i" name="desc" rows="4" maxlength="800" required placeholder="T.ex. flyttstäd av en trea, ungefär 70 kvm"></textarea></label>
     <div><label class="f">När passar det?<input class="i" name="wish" maxlength="120" placeholder="T.ex. lördag förmiddag"></label><div class="tm-chips tm-quick">${['Så snart som möjligt', 'I veckan', 'Nästa helg', 'Flexibelt'].map(v => tChip('wish', v)).join('')}</div></div>
     <label class="f">Budget <span class="hint">valfritt</span><input class="i" name="budget" type="number" min="0" step="50" inputmode="numeric" placeholder="kr"></label>
     <p class="tm-fine">Inget är bindande. Teamet svarar med ett prisförslag som du själv godkänner.</p>
     ${needsInline('skickar förfrågan')}<p class="err small" data-err></p><button class="btn pri big" ${kundMissing().length ? 'disabled' : ''}>Skicka förfrågan</button></form>`, { back: { act: 'close' } });
  },
  treq(o) {
    const x = S.treqs.find(r => r.id === o.id); if (!x) return sheet('Förfrågan', '<div class="empty">Förfrågan finns inte.</div>');
    const t = teamById(x.tid) || { name: 'Team', id: x.tid, cat: 'annat' }; const isC = x.customerId === S.uid, isL = x.leader === S.uid; const of = x.offer; const fee = teamFee(x.tid); const [a, b] = tcol(t);
    const cu = S.d.customers[x.customerId];
    const when = of ? `${of.date ? new Date(of.date + 'T12:00').toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Datum enligt överenskommelse'}${of.from ? ' · ' + esc(of.from) + (of.to ? '–' + esc(of.to) : '') : ''}` : '';
    const offerBox = of ? `<div class="tm-offer${x.status === 'accepted' ? ' ok' : ''}"><span class="tm-offer-k">${x.status === 'accepted' ? 'Överenskommet pris' : 'Prisförslag'}</span><strong class="tm-offer-p">${kr(of.price)}</strong><span class="tm-offer-w">${when}</span>${of.note ? `<span class="tm-offer-n">${esc(of.note)}</span>` : ''}${isL ? `<span class="tm-offer-f">Joxat behåller ${Math.round(fee * 1000) / 10} % · teamet får ≈ ${kr(of.price * (1 - fee))}</span>` : ''}</div>` : (x.status === 'open' ? `<div class="tm-wait"><span class="tm-pulse" aria-hidden="true"></span>${isL ? 'Kunden väntar på ert prisförslag.' : 'Teamet tittar på din förfrågan och svarar med pris och tid.'}</div>` : '');
    const msgs = (x.msgs || []).map(m => `<div class="msg ${m.from === S.uid ? 'me' : ''}"><span class="tm-from">${m.from === x.customerId ? esc(pubName(cu)) : esc(t.name)}</span>${esc(m.text)}<span class="tm-at">${fmtDT(m.at)}</span></div>`).join('');
    const svs = teamServices(t).filter(v => v.unit !== 'hour').slice(0, 4); const hrs = (t.hours || []).slice(0, 3);
    const offerForm = isL && x.status !== 'accepted' && x.status !== 'declined' ? `<form class="tm-box stack" data-form="treqOffer" data-id="${esc(x.id)}"><h3>${of ? 'Ändra prisförslag' : 'Lämna prisförslag'}</h3>${x.budget ? `<p class="mute small">Kundens budget: <strong>${kr(x.budget)}</strong></p>` : ''}<label class="f">Totalpris (kr)<input class="i" name="price" type="number" min="10" step="10" inputmode="numeric" required value="${of ? of.price : ''}"></label>${svs.length || x.budget ? `<div class="tm-chips tm-quick">${x.budget ? tChip('price', x.budget, 'Budget ' + kr(x.budget)) : ''}${svs.map(v => tChip('price', v.from, v.name.replace(/\s*\(.*\)/, '') + ' ' + kr(v.from))).join('')}</div>` : ''}<label class="f">Datum<input class="i" name="date" type="date" value="${of && of.date ? esc(of.date) : ''}"></label><div class="tm-chips tm-quick">${tChip('date', dayIn(1), 'Imorgon')}${tChip('date', nextDow(6), 'Lördag')}${tChip('date', nextDow(0), 'Söndag')}${tChip('date', dayIn(7), 'Om en vecka')}</div><div class="grid2"><label class="f">Från<input class="i" name="from" type="time" value="${of && of.from ? esc(of.from) : ''}"></label><label class="f">Till<input class="i" name="to" type="time" value="${of && of.to ? esc(of.to) : ''}"></label></div>${hrs.length ? `<div class="tm-chips tm-quick">${hrs.map(h => `<button type="button" data-act="tfill" data-name="from" data-v="${esc(h.from)}" data-name2="to" data-v2="${esc(h.to)}">${esc(h.days)} ${esc(h.from)}–${esc(h.to)}</button>`).join('')}</div>` : ''}<label class="f">Kommentar<input class="i" name="note" maxlength="300" value="${of && of.note ? esc(of.note) : ''}" placeholder="T.ex. inkluderar material"></label><button class="btn pri">${of ? 'Skicka nytt förslag' : 'Skicka prisförslag'}</button></form>` : '';
    const dec = isC && x.status === 'offered' ? `<div class="tm-dec"><button class="btn pri big" data-act="treqacc" data-id="${esc(x.id)}">Godkänn förslaget</button><button class="btn bad" data-act="treqdec" data-id="${esc(x.id)}">Avböj</button></div>`
      : isC && x.status === 'open' ? `<button class="btn bad outline" data-act="treqwd" data-id="${esc(x.id)}">Dra tillbaka förfrågan</button>`
      : x.status === 'declined' ? `<div class="note small">${x.withdrawn ? (isL ? 'Kunden drog tillbaka förfrågan.' : 'Du drog tillbaka förfrågan.') : (isL ? 'Kunden avböjde förslaget.' : 'Du avböjde förslaget.')}</div>` : '';
    return sheet(t.name, `<div class="tm-page tm-thread" style="--ta:${a};--tb:${b}">
     ${tStepper(x)}
     <div class="tm-job"><div class="row">${isL ? avatar(cu, 1, 'sm') : teamLogo(t)}<span class="grow"><strong>${isL ? esc(pubName(cu)) : esc(t.name)}</strong><span class="mute small">Skickad ${fmtDT(x.at)}</span></span></div>
      <p class="tm-desc">${esc(x.desc)}</p><div class="tm-tags">${x.wish ? `<span>${esc(x.wish)}</span>` : ''}${x.budget ? `<span>Budget ${kr(x.budget)}</span>` : ''}<span>${esc(pubName(cu))}</span></div></div>
     ${offerBox}${dec}${x.status === 'accepted' ? '<div class="note ok">Överenskommet! Nästa steg är betalningen nedan.</div>' : ''}${teamPayBox(x)}${offerForm}
     <section class="tm-box tm-chat"><h3>Diskussion</h3><div class="msgs">${msgs || '<p class="mute small">Inga meddelanden än. Ställ gärna en fråga.</p>'}</div>
     ${x.status !== 'declined' ? `<div class="tm-chips tm-quick">${(isL ? ['Tack! Vi återkommer med pris snart.', 'Finns det parkering?', 'Vilken våning bor du på?', 'Vi ses då!'] : ['Vad ingår i priset?', 'Kan ni ta med utrustning?', 'Går det en annan dag?', 'Tack, det låter bra!']).map(v => tChip('text', v)).join('')}</div><form class="tm-send" data-form="treqMsg" data-id="${esc(x.id)}"><input class="i" name="text" maxlength="500" placeholder="Skriv ett meddelande" required aria-label="Meddelande"><button class="btn pri" aria-label="Skicka">Skicka</button></form>` : ''}</section>
     <div class="tm-fine">${trustNote()}</div></div>`);
  },
  teamform(o) {
    const t = o.id ? teamById(o.id) : null; if (!S.admin && (!t || t.leader !== S.uid || isDemo(t.id))) return sheet('Team', '<div class="empty">Team skapas av Joxat. Mejla oss om du vill starta ett.</div>');
    const cand = Object.keys(S.d.workers).filter(id => verifiedW(id) && !S.d.blocks[id]?.blocked); const sel = new Set((t && t.members) || []);
    const hrs = [0, 1, 2].map(i => (t && t.hours && t.hours[i]) || {});
    return sheet(t ? 'Redigera team' : 'Skapa team', `<form class="stack" data-form="teamSave" ${t ? `data-id="${esc(t.id)}"` : ''}><p class="mute small">${S.admin ? 'Du skapar teamet åt en joxare. Det blir godkänt direkt.' : 'Du kan ändra teamets namn, pris, tider, logga och beskrivning. Medlemmar ändras av Joxat.'}</p>
     ${S.admin ? `<label class="f">Teamledare<select class="i" name="leader" required>${Object.keys(S.d.workers).filter(id => verifiedW(id)).map(id => `<option value="${esc(id)}" ${t && t.leader === id ? 'selected' : ''}>${esc(fullOrInit(S.d.workers[id]))}</option>`).join('')}</select></label><label class="f">Avtalad provision (%)<input class="i" name="fee" type="number" min="0" max="60" step="0.5" value="${t ? Math.round(teamFee(t.id) * 1000) / 10 : TEAM_FEE_DEFAULT * 100}"></label>` : ''}
     <label class="f">Teamnamn<input class="i" name="name" maxlength="40" required value="${esc(t ? t.name : '')}"></label>
     <label class="f">Kategori<select class="i" name="cat">${CATS.map(c => `<option value="${c.id}" ${t && t.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
     <label class="f">Inriktning<input class="i" name="focus" maxlength="60" placeholder="T.ex. flyttstäd, hårklippning" value="${esc(t ? t.focus || '' : '')}"></label>
     <label class="f">Om teamet<textarea class="i" name="bio" rows="3" maxlength="500">${esc(t ? t.bio || '' : '')}</textarea></label>
     <h3>Priser</h3><p class="mute small">Lägg till de tjänster teamet utför och vad de kostar. Ange "till" om priset varierar. Välj "per timme" bara om teamet tar betalt per timme.</p>
     ${[0, 1, 2, 3, 4].map(i => { const v = (t && teamServices(t)[i]) || {}; return `<div class="stack" style="gap:6px"><input class="i" name="sn${i}" maxlength="60" placeholder="Tjänst, t.ex. Flyttstädning" value="${esc(v.name || '')}" aria-label="Tjänst ${i + 1}"><div class="row"><input class="i" name="sf${i}" type="number" min="10" step="10" inputmode="numeric" placeholder="Pris från" value="${v.from || ''}" aria-label="Pris från"><input class="i" name="st${i}" type="number" min="10" step="10" inputmode="numeric" placeholder="till" value="${v.to || ''}" aria-label="Pris till"><select class="i" name="su${i}" aria-label="Enhet"><option value="job" ${v.unit !== 'hour' ? 'selected' : ''}>per tjänst</option><option value="hour" ${v.unit === 'hour' ? 'selected' : ''}>per timme</option></select></div></div>`; }).join('')}
     <label class="f">Om priserna (valfritt)<input class="i" name="priceNote" maxlength="160" placeholder="T.ex. offert vid större jobb" value="${esc(t ? t.priceNote || '' : '')}"></label>
     <h3>Arbetstider</h3><p class="mute small">Ange tidsfönster, till exempel 08–12 eller 17–19.</p>
     ${hrs.map((h, i) => `<div class="row"><select class="i" name="hd${i}" aria-label="Dagar">${TDAYS.map(d => `<option ${h.days === d ? 'selected' : ''}>${d}</option>`).join('')}</select><input class="i" type="time" name="hf${i}" value="${esc(h.from || '')}" aria-label="Från"><input class="i" type="time" name="ht${i}" value="${esc(h.to || '')}" aria-label="Till"></div>`).join('')}
     ${S.admin ? `<h3>Medlemmar</h3><p class="mute small">Teamledaren är med automatiskt. Bara verifierade joxare kan läggas till.</p>` : ''}
     ${S.admin ? cand.map(id => { const w = S.d.workers[id]; return `<label class="card row"><input type="checkbox" name="m" value="${esc(id)}" ${sel.has(id) ? 'checked' : ''}>${avatar(w, 0, 'sm')}<span>${esc(pubName(w))}</span></label>`; }).join('') || '<div class="note">Det finns inga andra verifierade joxare att lägga till ännu.</div>' : ''}
     <label class="f">Logga ${t && t.logo ? '(byt)' : ''}<input class="i" type="file" name="logo" accept="image/png,image/jpeg,image/webp"></label>
     <p class="err small" data-err></p><button class="btn pri big">${t ? 'Spara ändringar' : 'Skapa team'}</button></form>`, { back: { act: 'close' } });
  }
});
Object.assign(act, {
  wtab(d) { S.ui.wtab = d.v === 'team' ? 'team' : 'joxare'; render(true); },
  tcat(d) { S.ui.tcat = d.v || ''; render(true); },
  ttab(d) { S.ui.ttab = d.v; render(true); },
  tfill(d, el) { const f = el.closest('.sheet') || document; const set = (n, v) => { const i = (el.closest('form') || f).querySelector(`[name="${n}"]`) || f.querySelector(`[name="${n}"]`); if (i) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } return i; };
    const i = set(d.name, d.v); if (d.name2) set(d.name2, d.v2); el.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el ? 'true' : 'false')); if (i && d.name === 'text') i.focus(); },
  tsvc(d, el) { const ta = el.closest('form').querySelector('textarea[name=desc]'); if (!ta) return; const v = d.v; if (!ta.value.includes(v)) ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + v + ': '; el.setAttribute('aria-pressed', 'true'); ta.focus(); },
  treqnew(d) { openOv({ type: 'treqnew', id: d.id, back: S.ov }); },
  treqacc(d) { guard(async () => { await doc('teamreq/' + d.id).update({ status: 'accepted', acceptedAt: now() }); const x = S.treqs.find(r => r.id === d.id); if (x) await notify(x.leader, 'joxare', 'Kunden godkände ert prisförslag.', null); toast('Du har godkänt förslaget'); }); },
  treqwd(d) { const x = S.treqs.find(r => r.id === d.id); if (!x || x.customerId !== S.uid || x.status !== 'open') return; if (!confirm('Vill du dra tillbaka förfrågan till teamet?')) return;
    guard(async () => { await doc('teamreq/' + d.id).update({ status: 'declined', withdrawn: true, withdrawnAt: now() }); await notify(x.leader, 'joxare', 'Kunden drog tillbaka sin förfrågan.', null); toast('Förfrågan är tillbakadragen'); }); },
  treqdec(d) { guard(async () => { await doc('teamreq/' + d.id).update({ status: 'declined' }); const x = S.treqs.find(r => r.id === d.id); if (x) await notify(x.leader, 'joxare', 'Kunden avböjde prisförslaget.', null); toast('Du har avböjt förslaget'); }); },
  teamdec(d, el) {
    if (!S.admin) return;
    const ok = d.ok === '1'; const inp = el.closest('tr').querySelector('input[name=fee]'); const pct = Math.max(0, Math.min(60, parseFloat(String(inp.value).replace(',', '.')) || 0));
    guard(async () => { const t = S.d.teams[d.id]; await doc('teamok/' + d.id).set({ ok, fee: Math.round(pct * 10) / 1000, at: now() }); if (t) await notify(t.leader, 'joxare', ok ? `Teamet "${t.name}" är godkänt!` : `Teamet "${t.name}" blev inte godkänt. Kontakta oss på ${CONTACT_EMAIL}.`, null); toast(ok ? 'Teamet är godkänt' : 'Teamet är avslaget'); });
  },
  acfgdemo(d, el) { guard(async () => { await doc('config/app').set({ ...(S.cfg || {}), showDemo: !!el.checked, at: now() }); }); }
});
Object.assign(forms, {
  async treqNew(fd, f) {
    const err = m => { f.querySelector('[data-err]').textContent = m; }; const id = f.dataset.id; const t = teamById(id);
    if (!t) return err('Teamet finns inte.');
    if (kundMissing().length) return err('Lägg till profilbild och telefon först.');
    if (isDemo(id) || !teamOk(id)) return err('Det här teamet tar inte emot förfrågningar just nu.');
    const desc = String(fd.get('desc') || '').trim(); if (desc.length < 5) return err('Beskriv jobbet med några ord.');
    const budget = Math.max(0, Math.round(+fd.get('budget') || 0));
    await guard(async () => { const rid = nid(); await doc('teamreq/' + rid).set({ tid: id, customerId: S.uid, leader: t.leader, cat: t.cat, desc: desc.slice(0, 800), wish: String(fd.get('wish') || '').trim().slice(0, 120), ...(budget ? { budget } : {}), status: 'open', msgs: [], at: now() }); await notify(t.leader, 'joxare', `Ny förfrågan till teamet "${t.name}".`, null); toast('Förfrågan är skickad'); openOv({ type: 'treq', id: rid }); });
  },
  async treqOffer(fd, f) {
    const x = S.treqs.find(r => r.id === f.dataset.id); if (!x || x.leader !== S.uid) return;
    const price = Math.round(+fd.get('price') || 0); if (price < 1) return toast('Ange ett pris.');
    const from = String(fd.get('from') || ''), to = String(fd.get('to') || ''); if (from && to && from >= to) return toast('Sluttiden måste vara efter starttiden.');
    await guard(async () => { await doc('teamreq/' + x.id).update({ offer: { price, date: String(fd.get('date') || ''), from, to, note: String(fd.get('note') || '').trim().slice(0, 300), at: now() }, status: 'offered' }); await notify(x.customerId, 'kund', 'Teamet har skickat ett prisförslag.', null); toast('Prisförslaget är skickat'); });
  },
  async treqMsg(fd, f) {
    const x = S.treqs.find(r => r.id === f.dataset.id); const text = String(fd.get('text') || '').trim(); if (!x || !text) return;
    await guard(async () => { await doc('teamreq/' + x.id).update({ msgs: [...(x.msgs || []), { from: S.uid, text: text.slice(0, 500), at: now() }] }); await notify(x.customerId === S.uid ? x.leader : x.customerId, x.customerId === S.uid ? 'joxare' : 'kund', 'Nytt meddelande i en teamförfrågan.', null); });
  },
  async teamSave(fd, f) {
    const err = m => { f.querySelector('[data-err]').textContent = m; }; const id = f.dataset.id; const old = id ? S.d.teams[id] : null;
    if (!S.admin && !(old && old.leader === S.uid)) return err('Team skapas av Joxat. Mejla oss om du vill starta ett.');
    const name = String(fd.get('name') || '').trim(); if (name.length < 2) return err('Ge teamet ett namn.');
    const services = []; for (let i = 0; i < 5; i++) { const nm = String(fd.get('sn' + i) || '').trim(), fr = Math.round(+fd.get('sf' + i) || 0), to = Math.round(+fd.get('st' + i) || 0); if (!nm && !fr) continue; if (!nm || fr < 10) return err('Ange både tjänst och pris på varje rad du fyller i.'); if (to && to < fr) return err('Priset "till" kan inte vara lägre än "från".'); services.push({ name: nm.slice(0, 60), from: fr, to: to || null, unit: fd.get('su' + i) === 'hour' ? 'hour' : 'job' }); }
    if (!services.length) return err('Lägg till minst en tjänst med pris.');
    let leader = old ? old.leader : S.uid, members = old ? (old.members || []) : [];
    if (S.admin) {
      leader = String(fd.get('leader') || ''); if (!S.d.workers[leader] || !verifiedW(leader)) return err('Välj en verifierad joxare som teamledare.');
      members = [leader, ...fd.getAll('m').filter(m => m !== leader && S.d.workers[m] && verifiedW(m))];
      if (members.length < 2) return err('Ett team behöver minst två verifierade joxare.');
    }
    const hours = []; for (let i = 0; i < 3; i++) { const a = fd.get('hf' + i), b = fd.get('ht' + i); if (a && b) { if (a >= b) return err('Sluttiden måste vara efter starttiden.'); hours.push({ days: String(fd.get('hd' + i)), from: a, to: b }); } }
    if (!hours.length) return err('Lägg till minst ett tidsfönster.');
    const cat = CATS.some(c => c.id === fd.get('cat')) ? fd.get('cat') : 'annat';
    await guard(async () => {
      let logo = old && old.logo || null; const lf = fd.get('logo'); if (lf && lf.size) logo = await upload(lf, 'image');
      const data = { name: name.slice(0, 40), cat, focus: String(fd.get('focus') || '').trim().slice(0, 60), bio: String(fd.get('bio') || '').trim().slice(0, 500), services, priceNote: String(fd.get('priceNote') || '').trim().slice(0, 160), hours, members, leader, logo, at: old ? old.at || now() : now() };
      const tid = id || nid(); await doc('teams/' + tid).set(data);
      if (S.admin) { const pct = Math.max(0, Math.min(60, parseFloat(String(fd.get('fee')).replace(',', '.')) || 0)); const cur = S.d.teamok[tid]; await doc('teamok/' + tid).set({ ok: cur ? cur.ok : true, fee: Math.round(pct * 10) / 1000, at: now() }); }
      for (const m of members) if (m !== S.uid && !(old && (old.members || []).includes(m))) await notify(m, 'joxare', `Du är med i teamet "${data.name}".`, null);
      toast(id ? 'Teamet är uppdaterat' : 'Teamet är skapat och godkänt'); openOv(null);
    });
  }
});


// ---- Team steg 2: betalning via Joxats Swish, utbetalning till teamets avtalade konto ----
const teamRef = id => 'T' + String(id).slice(-6).toUpperCase();
const teamPayOf = x => { const price = Number(x.offer && x.offer.price) || 0; const fee = Math.round(price * teamFee(x.tid)); return { price, fee, payout: price - fee, ref: teamRef(x.id) }; };
const teamPayX = x => ({ id: x.id, teamName: (teamById(x.tid) || {}).name || 'Team', pay: teamPayOf(x) });
const teamAcct = tid => S.d.teampay[tid] || null;
function teamPayBox(x) {
  if (x.status !== 'accepted' || !x.offer) return '';
  const px = teamPayX(x); const pd = S.d.paid[x.id]; const po = S.d.payouts[x.id]; const isC = x.customerId === S.uid, isL = x.leader === S.uid; const rep = (S.myReports || {})[x.id]; const sw = swishInfo();
  if (isL) { const a = teamAcct(x.tid);
    return `<div class="card stack"><h3>Betalning</h3><p class="mute small">Kunden swishar ${kr(px.pay.price)} till Joxat. Joxat behåller ${Math.round(teamFee(x.tid) * 1000) / 10} % och swishar ${kr(px.pay.payout)} till teamets konto${a ? ' (' + esc(a.nr) + ', ' + esc(a.name) + ')' : ''}.</p>
     <p>${po ? `<span class="pill ok">Utbetalt ${fmtD(po.at)}</span>` : pd ? '<span class="pill warn">Kunden har betalat – utbetalning på väg</span>' : '<span class="pill">Väntar på kundens betalning</span>'}</p>${a ? '' : '<div class="note warn small">Joxat har inte lagt in ert utbetalningskonto än.</div>'}</div>`; }
  if (!isC) return '';
  if (pd) return `<div class="note ok">Din betalning på ${kr(px.pay.price)} är mottagen. Tack!</div>`;
  if (!sw) return '<div class="note">Joxat lägger snart in Swish-uppgifter här.</div>';
  return `<div class="card stack"><h3>Betala</h3><p class="mute small">Du swishar ${kr(px.pay.price)} till Joxat. Joxat betalar sedan ut till teamet.</p>${rep ? `<div class="note">Du angav ${fmtDT(rep.at)} att du har swishat. Joxat bekräftar när pengarna kommit in.</div><button class="btn sm" data-act="payundo" data-id="${esc(x.id)}">Jag har inte swishat ändå</button>` : `${swishButton(px)}<button class="btn pri big" data-act="tpayrep" data-id="${esc(x.id)}">Jag har swishat</button>`}</div>`;
}
function teamAcctCard(t) {
  const a = teamAcct(t.id); const rq = S.d.teampayreq[t.id];
  return `<div class="card stack"><h3>Utbetalningskonto</h3><p class="mute small">Det Swish-konto Joxat betalar ut teamets pengar till, enligt avtalet. Ledaren tar emot hela beloppet och delar det.</p>
   ${a ? `<p><strong>${esc(a.nr)}</strong> · ${esc(a.name)}</p>` : '<p class="mute small">Inget konto inlagt än – Joxat lägger in det.</p>'}
   ${rq ? `<div class="note small">Begäran om nytt konto väntar: ${esc(rq.nr)} (${esc(rq.name)})${rq.why ? ' – ' + esc(rq.why) : ''}.</div><button class="btn sm" data-act="tacctcancel" data-id="${esc(t.id)}">Ta tillbaka begäran</button>`
   : `<form class="stack" data-form="teamAcctReq" data-id="${esc(t.id)}"><p class="small"><strong>Begär att byta konto</strong></p><div class="grid2"><label class="f">Swish-nummer<input class="i" name="nr" required placeholder="070 123 45 67"></label><label class="f">Kontoinnehavare<input class="i" name="name" required maxlength="60"></label></div><label class="f">Anledning<input class="i" name="why" maxlength="200" placeholder="Valfritt"></label><p class="err small" data-err></p><button class="btn">Skicka begäran till Joxat</button></form>`}</div>`;
}
function adminTeamPay() {
  const reqs = S.treqs.filter(x => x.status === 'accepted' && x.offer).sort((a, b) => (b.acceptedAt || 0) - (a.acceptedAt || 0));
  const reps = S.adminReps || [];
  const accts = Object.entries(S.d.teams).map(([id, t]) => { const a = teamAcct(id); const rq = S.d.teampayreq[id];
    return `<tr><td>${esc(t.name)}</td><td>${rq ? `<span class="pill warn">Begäran</span> ${esc(rq.nr)} (${esc(rq.name)})${rq.why ? '<br><span class="small mute">' + esc(rq.why) + '</span>' : ''}<br><button class="btn sm pri" data-act="tacctdec" data-id="${esc(id)}" data-v="1">Godkänn byte</button> <button class="btn sm bad" data-act="tacctdec" data-id="${esc(id)}" data-v="0">Avslå</button>` : '–'}</td><td><div class="row"><input class="i" name="nr" value="${esc(a ? a.nr : '')}" placeholder="Swish-nummer" style="width:150px"><input class="i" name="name" value="${esc(a ? a.name : '')}" placeholder="Kontoinnehavare" style="width:170px"><button class="btn sm pri" data-act="tacctsave" data-id="${esc(id)}">Spara konto</button></div></td></tr>`; }).join('');
  const jobs = reqs.map(x => { const p = teamPayOf(x); const t = teamById(x.tid) || { name: 'Team' }; const pd = S.d.paid[x.id]; const po = S.d.payouts[x.id]; const rp = reps.find(r => r.id === x.id && r.uid === x.customerId); const a = teamAcct(x.tid);
    return `<tr><td>${esc(t.name)}<br><span class="small mute">${esc(pubName(S.d.customers[x.customerId]))} · <code>${esc(p.ref)}</code></span></td><td>${kr(p.price)}<br><span class="small mute">avgift ${kr(p.fee)} · till team ${kr(p.payout)}</span></td><td>${pd ? `<span class="pill ok">Mottagen ${fmtD(pd.at)}</span>` : rp ? 'Kunden har swishat ' + fmtDT(rp.at) : '<span class="pill warn">Ej mottagen</span>'}</td><td>${po ? `<span class="pill ok">Utbetald ${fmtD(po.at)}</span>` : pd ? `<button class="btn sm pri" data-act="tpayout" data-id="${esc(x.id)}" ${a ? '' : 'disabled title="Lägg in utbetalningskonto först"'}>Markera utbetald${a ? ' till ' + esc(a.nr) : ''}</button>` : '–'}</td><td>${pd ? (po ? '' : `<button class="btn sm" data-act="tunpaid" data-id="${esc(x.id)}">Ångra</button>`) : `<button class="btn sm pri" data-act="tpaid" data-id="${esc(x.id)}">Bekräfta mottagen</button>`}</td></tr>`; }).join('');
  return `<h2>Utbetalningskonton</h2><div class="scroll"><table><thead><tr><th>Team</th><th>Begäran om byte</th><th>Konto enligt avtal</th></tr></thead><tbody>${accts || '<tr><td colspan="3" class="mute">Inga team.</td></tr>'}</tbody></table></div>
   <div class="row between"><h2>Teamjobb att betala</h2><button class="btn sm" data-act="apayload">Hämta kundernas betalanmälningar</button></div><div class="scroll"><table><thead><tr><th>Team och kund</th><th>Belopp</th><th>Kundens betalning</th><th>Utbetalning</th><th></th></tr></thead><tbody>${jobs || '<tr><td colspan="5" class="mute">Inga godkända teamjobb ännu.</td></tr>'}</tbody></table></div>`;
}

Object.assign(act, {
  tpayrep(d) { guard(async () => { const x = S.treqs.find(r => r.id === d.id); if (!x || x.customerId !== S.uid || x.status !== 'accepted') return; const p = teamPayOf(x); await doc(`payreports/${S.uid}/items/${x.id}`).set({ lid: x.id, team: true, amount: p.price, ref: p.ref, method: 'swish', at: now() }); toast('Tack! Joxat bekräftar betalningen när den kommit in.'); }); },
  tpaid(d) { guard(async () => { if (!S.admin) return; const x = S.treqs.find(r => r.id === d.id); if (!x || !x.offer || S.d.paid[x.id]) return; const p = teamPayOf(x); await doc('paid/' + x.id).set({ lid: x.id, team: true, tid: x.tid, customerId: x.customerId, workerId: x.leader, amount: p.price, fee: p.fee, payout: p.payout, ref: p.ref, method: 'swish', at: now(), by: S.uid }); await notify(x.customerId, 'kund', `Din betalning på ${kr(p.price)} (${p.ref}) är mottagen. Tack!`, null); await notify(x.leader, 'joxare', `Kundens betalning på ${kr(p.price)} är mottagen. Joxat swishar ${kr(p.payout)} till teamets konto.`, null); toast('Betalningen är bekräftad'); }); },
  tunpaid(d) { guard(async () => { if (!S.admin || S.d.payouts[d.id]) return; await doc('paid/' + d.id).delete(); }); },
  tpayout(d) { const x = S.treqs.find(r => r.id === d.id); const a = x && teamAcct(x.tid); if (!S.admin || !x || !a || !S.d.paid[x.id] || S.d.payouts[x.id]) return; const p = teamPayOf(x); if (!confirm(`Har du swishat ${kr(p.payout)} till ${a.nr} (${a.name})? Detta registrerar utbetalningen.`)) return;
    guard(async () => { await doc('payouts/' + x.id).set({ team: true, tid: x.tid, amount: p.payout, to: a.nr, state: 'paid', at: now(), by: S.uid }); await notify(x.leader, 'joxare', `Utbetalning på ${kr(p.payout)} är swishad till teamets konto (${a.nr}).`, null); toast('Utbetalningen är registrerad'); }); },
  tacctsave(d, el) { if (!S.admin) return; const row = el.closest('tr'); const nr = row.querySelector('input[name=nr]').value.trim(), name = row.querySelector('input[name=name]').value.trim().slice(0, 60);
    if (!/^(123\d{7}|0\d{8,9}|\+46\d{8,9})$/.test(nr.replace(/[\s-]/g, '')) || !name) return toast('Ange ett giltigt Swish-nummer och ett kontonamn.');
    guard(async () => { await doc('teampay/' + d.id).set({ nr, name, at: now(), by: S.uid }); toast('Utbetalningskontot är sparat'); }); },
  tacctdec(d) { if (!S.admin) return; const rq = S.d.teampayreq[d.id]; const t = S.d.teams[d.id]; if (!rq || !t) return;
    guard(async () => { if (d.v === '1') await doc('teampay/' + d.id).set({ nr: rq.nr, name: rq.name, at: now(), by: S.uid }); await doc('teampayreq/' + d.id).delete(); await notify(t.leader, 'joxare', d.v === '1' ? `Ert utbetalningskonto är bytt till ${rq.nr} (${rq.name}).` : 'Joxat avslog begäran om att byta utbetalningskonto. Kontakta oss vid frågor.', null); toast(d.v === '1' ? 'Kontot är bytt' : 'Begäran avslagen'); }); },
  tacctcancel(d) { guard(async () => { await doc('teampayreq/' + d.id).delete(); toast('Begäran är borttagen'); }); }
});
Object.assign(forms, {
  async teamAcctReq(fd, f) { const t = S.d.teams[f.dataset.id]; if (!t || t.leader !== S.uid) return; const nr = String(fd.get('nr') || '').trim(), name = String(fd.get('name') || '').trim().slice(0, 60), why = String(fd.get('why') || '').trim().slice(0, 200);
    if (!/^(123\d{7}|0\d{8,9}|\+46\d{8,9})$/.test(nr.replace(/[\s-]/g, '')) || !name) return toast('Ange ett giltigt Swish-nummer och ett kontonamn.');
    await guard(async () => { await doc('teampayreq/' + f.dataset.id).set({ nr, name, why, by: S.uid, at: now() }); toast('Begäran är skickad till Joxat'); }); }
});

async function init() {
  render(true);
  const slow = setTimeout(() => { S.slow = true; render(); }, 10000);
  if (!window.claude || !window.claude.use) { S.noDb = true; clearTimeout(slow); return render(true); }
  [S.db, S.user, S.assets] = await Promise.all([claude.use('db'), claude.use('user'), claude.use('assets')]);
  if (S.user) { S.uid = await S.user.id(); S.admin = !!(await S.user.canEdit()); }
  if (!S.db || !S.uid) { S.noDb = true; clearTimeout(slow); return render(true); }
  let pending = 0; const got = new Set();
  const done = (k) => { if (!got.has(k)) { got.add(k); if (got.size >= pending) { S.ready = true; clearTimeout(slow); unsettle(); } } render(); };
  const onErr = k => e => { console.warn(k, e); done(k); };
  const mapSub = (name) => { pending++; S.db.collection(name).onSnapshot(s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data()); S.d[name] = m; done(name); }, onErr(name)); };
  const listSub = (name, key, q) => { pending++; (q || S.db.collection(name)).onSnapshot(s => { S[key] = s.docs.map(d => ({ id: d.id, ...d.data() })); done(key); }, onErr(key)); };
  ['customers', 'workers', 'verifications', 'blocks', 'paid', 'payouts', 'teams', 'teamok', 'teampay', 'teampayreq'].forEach(mapSub);
  listSub('teamreq', 'treqs');
  pending++; S.db.collection(`payreports/${S.uid}/items`).onSnapshot(s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data()); S.myReports = m; done('myReports'); }, onErr('myReports'));
  listSub(`payoutreq/${S.uid}/items`, 'myPayReq');
  // annonser; i webbversionen ligger adress och portinstruktioner i lsecret/<id> (bara kund, bokad joxare och admin får läsa)
  const mergeL = () => { S.listings = (S.listingsRaw || []).map(x => S.lsec && S.lsec[x.id] ? { ...x, ...S.lsec[x.id] } : x); };
  pending++; S.db.collection('listings').onSnapshot(s => { S.listingsRaw = s.docs.map(d => ({ id: d.id, ...d.data() })); mergeL(); done('listings'); }, onErr('listings'));
  if (HOSTED) { pending++; S.db.collection('lsecret').onSnapshot(s => { const m = {}; s.docs.forEach(d => m[d.id] = d.data()); S.lsec = m; mergeL(); done('lsec'); }, onErr('lsec')); }
  listSub('interests', 'interests'); listSub('reviews', 'reviews');
  listSub('notifications', 'notifs', S.db.collection('notifications').where('to', '==', S.uid));
  listSub(`tickets/${S.uid}/items`, 'tickets');
  pending++; S.db.collection(`data/users/${S.uid}`).onSnapshot(s => { const p = {}; s.docs.forEach(d => p[d.id] = d.data()); S.priv = p; done('priv'); }, onErr('priv'));
  pending++; doc('config/app').onSnapshot(s => { S.cfg = s.exists ? s.data() : null; done('cfg'); }, onErr('cfg'));
  if (SCHEDULE_ON) doc('config/lov').onSnapshot(s => { S.lovCfg = s.exists ? s.data() : null; render(); }, () => {});
  pending++; S.db.collection(`photos/${S.uid}/items`).onSnapshot(s => { S.myPhotos = s.docs.map(d => ({ id: d.id, ...d.data() })); done('myPhotos'); }, onErr('myPhotos'));
  pending++; doc('idchecks/' + S.uid).onSnapshot(s => { S.idcheck = s.exists ? s.data() : null; done('idcheck'); }, onErr('idcheck'));
  pending++; doc('cprivate/' + S.uid).onSnapshot(s => { S.cpriv = s.exists ? s.data() : null; done('cpriv'); }, onErr('cpriv'));
}
init().catch(e => { console.error(e); S.noDb = true; render(true); });
}
