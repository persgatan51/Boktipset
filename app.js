// Boktipset – app.js (ES-modul, inget byggsteg)
import CONFIG from './config.js';

const WEB_VERSION = '2.0.1';
// Ändringslogg (nyast överst). Uppdatera vid varje ändring som märks för användaren.
const CHANGELOG = [
  { v: '2.0.1', d: '2026-12-30', t: 'Flikraden går fri', p: [
    'Android-appen: telefonens navigeringsknappar längst ner och statusraden längst upp ligger inte längre över appen. Kräver att du installerar den nya versionen av Android-appen.'
  ] },
  { v: '2.0.0', d: '2026-12-10', t: 'Helt ny design', p: [
    'Boktipset är omgjord från grunden för att kännas som en riktig app: ny typografi (Fraunces), varmare mörka färger och en svävande flikrad.',
    'Bokomslagen står i centrum. Tipsen har stora kort med en glöd från omslaget, och det bästa tipset visas först som Toppval.',
    'Hyllan visar dina böcker framåtvända på riktiga hyllplan. Du kan byta till lista uppe till höger.',
    'Lägg till böcker med plusknappen: sök så hittas rätt bok och omslag direkt.',
    'Bokdetaljer öppnas som ett ark underifrån som du drar ner för att stänga. Där kan du också skriva vad du gillade med boken.',
    'Författarsidor glider in från sidan med omslagen i en solfjäder, tidslinje över böckerna och serierna som rader med omslag.',
    'Nytt: "Snart ute" visar kommande böcker från dina favoritförfattare.',
    'Bakåtknappen och svep fungerar som i andra appar.'
  ] },
  { v: '1.4.0', d: '2026-12-10', t: 'Android-app', p: [
    'Boktipset finns nu som Android-app, på samma sätt som Nytt att se. Appen publiceras från GitHub.',
    'Bakåtknappen på telefonen stänger öppna rutor och går sedan tillbaka till Tips.'
  ] },
  { v: '1.3.0', d: '2026-12-09', t: 'Bokinfo från Google Books', p: [
    'Beskrivning, förlag, utgivningsår, sidantal, genre och betyg hämtas nu i första hand från Google Books.',
    'Större och skarpare omslag i bokrutan.',
    'Libris används som reserv och för att visa vilken serie boken ingår i.'
  ] },
  { v: '1.2.0', d: '2026-12-09', t: 'Kvällsläge', p: [
    'Nytt mörkt utseende med bärnstensgul accent och typsnittet DM Serif Display.',
    'Snyggare bokomslag med rygg och skugga. Böcker utan omslag får ett eget omslag med titeln.',
    'Hyllan har fått riktigare bokryggar och en hylla i trä.'
  ] },
  { v: '1.1.0', d: '2026-12-09', t: 'Nytt utseende för mobilen', p: [
    'Flikar längst ner: Tips, Hyllan, Sök och Profil.',
    'Omslag på tipsen och i hyllan, hämtade från Google Books.',
    'Inställningar, Gemini-nyckel och utloggning finns nu under Profil.'
  ] },
  { v: '1.0.0', d: '2026-12-09', t: 'Boktipset som egen app', p: [
    'Boktipset är nu en egen app som du kan lägga på hemskärmen.',
    'Logga in med samma konto som i PT-kingen. Hyllan, favoritförfattarna och tipsen från förra versionen är kvar.',
    'Sökrutan föreslår författare och böcker direkt från Libris medan du skriver.',
    'Tipsen kommer från Gemini (gratis). Lägg in din Gemini-nyckel under Profil.',
    'Omslag och beskrivningar hämtas från Libris och Google Books.'
  ] }
];

const sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
const LIBRIS_URL = CONFIG.SUPABASE_URL + '/functions/v1/boktipset-libris';

/* ---------- hjälpare ---------- */
const PAL = [['#8a3a30', '#4a1a14'], ['#2f527a', '#152a45'], ['#b07a2c', '#6a4413'], ['#2f6a5e', '#143a32'], ['#56437a', '#2a1f45'], ['#7a5232', '#3f2814'], ['#5d6a30', '#2f3714'], ['#94405e', '#521f33'], ['#34465a', '#161f2b'], ['#a45f36', '#5c2e15']];
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const pal = s => PAL[hash(s) % PAL.length];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const safeUrl = u => typeof u === 'string' && /^https:\/\//.test(u) ? u : '';
const safeImg = u => safeUrl(u) || (typeof u === 'string' && /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '');
const icon = (n, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const tap = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { } };
const lastName = a => String(a || '').trim().split(/\s+/).slice(-1)[0] || '';
const initials = n => String(n || '').trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
const mono = (name, size = '') => { const [a, b] = pal(name); return `<span class="mono" style="background:linear-gradient(135deg,${a},${b})${size}">${esc(initials(name))}</span>`; };
// Google Books-omslag i bättre upplösning
function bigCover(u) {
  u = safeUrl(u); if (!u) return '';
  try { const x = new URL(u); if (/books\.google/.test(x.host)) { x.searchParams.delete('zoom'); x.searchParams.set('fife', 'w400-h600'); return x.toString(); } } catch (e) { }
  return u;
}
// Libris skriver upphov som "Engman, Pascal, 1986-" → "Pascal Engman"
function personName(c) {
  const s = String(c || '').replace(/,?\s*\d{4}-?(\d{4})?\.?\s*$/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
  const m = s.match(/^([^,]+),\s*([^,]+)$/);
  return (m ? `${m[2]} ${m[1]}` : s).replace(/\s+/g, ' ').trim();
}

/* ---------- tillstånd ---------- */
const EMPTY = () => ({ books: [], authors: [], style: '', tips: [], analysis: '', feedback: {}, recent: [], geminiKey: '', covers: {} });
let state = EMPTY();
let user = null, saveTimer = null, lastNew = null, loaded = false;
const lsKey = () => 'bt-state-' + (user?.id || 'anon');
const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };

function setSync(text, cls = '') { const el = $('saveStatus'); if (el) { el.textContent = text; el.className = 'sync ' + cls; } }
function save() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(lsKey(), JSON.stringify(state)); } catch (e) { }
  if (!user || !loaded) return;
  setSync('Sparar…', 'busy');
  saveTimer = setTimeout(async () => {
    const { error } = await sb.from('bt_profiles').upsert({ user_id: user.id, data: state, updated_at: new Date().toISOString() });
    setSync(error ? 'Sparat i telefonen, synkas senare' : 'Allt är sparat', error ? 'err' : '');
  }, 500);
}

async function loadProfile() {
  loaded = false;
  let local = null;
  try { local = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { }
  state = Object.assign(EMPTY(), local || {});
  render();
  const { data, error } = await sb.from('bt_profiles').select('data').eq('user_id', user.id).maybeSingle();
  if (error) { setSync('Kunde inte nå servern, visar det som finns i telefonen', 'err'); loaded = true; return; }
  const r = Object.assign(EMPTY(), data?.data || {});
  if (local) {
    // Slå ihop: servern är grunden, lägg till sådant som bara finns lokalt (t.ex. ändrat utan nät)
    const titles = new Set(r.books.map(b => norm(b.title)));
    r.books.push(...(local.books || []).filter(b => !titles.has(norm(b.title))));
    r.authors = [...new Set([...r.authors, ...(local.authors || [])])];
    r.feedback = Object.assign({}, local.feedback, r.feedback);
    if (!r.geminiKey && local.geminiKey) r.geminiKey = local.geminiKey;
  }
  for (const k of Object.keys(r.covers || {})) if (!r.covers[k]) delete r.covers[k]; // försök igen med omslag som saknades
  state = r; loaded = true; render(); loadUpcoming();
  if (!data || local) save();
}

/* ---------- Libris (vår edge function, JSON-RPC) ---------- */
const lcache = new Map();
async function libris(tool, args) {
  const key = tool + JSON.stringify(args);
  if (lcache.has(key)) return lcache.get(key);
  const p = (async () => {
    const r = await fetch(LIBRIS_URL, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } })
    });
    if (!r.ok) throw new Error('Libris svarade ' + r.status);
    const j = await r.json();
    const res = j.result;
    if (!res || res.isError) throw new Error(res?.content?.[0]?.text || j.error?.message || 'Libris-fel');
    return res.structuredContent ?? JSON.parse(res.content?.[0]?.text || 'null');
  })();
  lcache.set(key, p);
  p.catch(() => lcache.delete(key));
  return p;
}

/* ---------- Gemini (gratisnivån, anropas direkt från appen) ---------- */
const GEMINI_MODELS = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
async function gemini(prompt) {
  const key = (state.geminiKey || '').trim();
  if (!key) { const e = new Error('Lägg in din Gemini-nyckel under Profil.'); e.code = 'no_key'; throw e; }
  let last = '';
  for (const model of GEMINI_MODELS) {
    const call = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } })
    });
    let r;
    try { r = await call(); if (r.status === 503) { await sleep(1500); r = await call(); } }
    catch { throw new Error('Kunde inte nå Gemini. Har du nät?'); }
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
      try { return JSON.parse(text); } catch { }
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Kunde inte tolka svaret från Gemini.');
      return JSON.parse(m[0]);
    }
    if (r.status === 400 && /API key/i.test(j.error?.message || '')) throw new Error('Gemini godkände inte nyckeln. Kolla den under Profil.');
    last = j.error?.message || String(r.status);
    if (![429, 404, 403, 500, 503].includes(r.status)) break;
  }
  throw new Error(/quota|429|exhausted/i.test(last) ? 'Dagens gratisanrop till Gemini är slut. Försök igen i morgon.'
    : /overload|unavailable|503|500/i.test(last) ? 'Gemini är överbelastat just nu. Försök igen om en stund.' : 'Gemini: ' + last);
}

/* ---------- omslag (Google Books via Libris-funktionen, sparas i profilen, hämtas när de syns) ---------- */
const ckey = (t, a) => norm(t) + '|' + norm(a);
const knownCover = (t, a) => bigCover(state.covers?.[ckey(t, a)]);
const phHtml = (t, a) => { const [c1, c2] = pal(t + a); return `<span class="ph v${hash(t) % 3}" style="background:linear-gradient(155deg,${c1},${c2})"><b>${esc(t)}</b><i>${esc(lastName(a))}</i></span>`; };
const coverAttrs = (t, a) => { const k = ckey(t, a); return `data-ck="${esc(k)}" data-t="${esc(t)}" data-a="${esc(a || '')}"${k in (state.covers || {}) ? '' : ' data-need="1"'}`; };
function coverHtml(t, a, cls = '', src = '') {
  const u = safeImg(src) || knownCover(t, a);
  return `<span class="cv${cls ? ' ' + cls : ''}" ${coverAttrs(t, a)}>${u ? `<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${esc(u)}">` : phHtml(t, a)}</span>`;
}
function ambHtml(t, a, src = '') {
  const u = safeImg(src) || knownCover(t, a), [c1, c2] = pal(t + a);
  return `<span class="amb" ${coverAttrs(t, a)}>${u ? `<img alt="" decoding="async" referrerpolicy="no-referrer" src="${esc(u)}">` : `<span class="phb" style="background:radial-gradient(50% 50% at 30% 35%,${c1},transparent),radial-gradient(50% 50% at 70% 60%,${c2},transparent)"></span>`}</span>`;
}
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); queueCover(e.target.dataset.t, e.target.dataset.a); }
}, { rootMargin: '300px' }) : null;
function lazy() {
  document.querySelectorAll('[data-need]').forEach(el => { el.removeAttribute('data-need'); if (io) io.observe(el); else queueCover(el.dataset.t, el.dataset.a); });
}
const cq = [], cpending = new Set(); let cactive = 0, coverSave = null;
function queueCover(t, a) {
  const k = ckey(t, a); if (!t || cpending.has(k) || k in (state.covers || {})) return;
  cpending.add(k); cq.push({ t, a, k }); pumpCovers();
}
function applyCover(k, u) {
  if (!u) return;
  const big = bigCover(u);
  const img = new Image(); img.referrerPolicy = 'no-referrer'; img.src = big;
  img.onload = () => document.querySelectorAll(`[data-ck="${CSS.escape(k)}"]`).forEach(el => {
    if (el.querySelector('img')) return;
    const i = document.createElement('img'); Object.assign(i, { alt: '', referrerPolicy: 'no-referrer', src: big });
    el.replaceChildren(i);
  });
}
function pumpCovers() {
  while (cactive < 2 && cq.length) {
    const { t, a, k } = cq.shift(); cactive++;
    libris('bok_detaljer', { titel: String(t), forfattare: String(a || ''), bilddata: false })
      .then(p => safeUrl(p?.omslag_url) || '').catch(() => null)
      .then(u => {
        cactive--;
        if (u !== null) {
          state.covers = state.covers || {}; state.covers[k] = u; applyCover(k, u);
          clearTimeout(coverSave); coverSave = setTimeout(save, 3000);
        }
        pumpCovers();
      });
  }
}

/* ---------- toast ---------- */
let toastTimer = null, toastAct = null;
function toast(msg, action, fn) {
  const t = $('toast'); clearTimeout(toastTimer);
  t.classList.remove('out'); t.hidden = false;
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  toastAct = fn || null;
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  toastTimer = setTimeout(() => { t.classList.add('out'); setTimeout(() => { t.hidden = true; }, 250); }, action ? 4200 : 2600);
}
$('toast').addEventListener('click', e => { if (e.target.closest('button') && toastAct) { toastAct(); toastAct = null; $('toast').hidden = true; } });

/* ---------- navigering: flikar, sidor som glider in och ark underifrån ---------- */
const TABS = ['tips', 'hylla', 'sok', 'profil'];
const TAB_NAMES = { tips: 'Tips', hylla: 'Hyllan', sok: 'Sök', profil: 'Profil' };
let curTab = 'tips';
const layers = []; // { type: 'page'|'sheet', el, close(anim) }
let armed = false, ignorePop = 0, guardTimer = null;

function syncGuard() {
  clearTimeout(guardTimer);
  guardTimer = setTimeout(() => {
    const need = !$('appView').hidden && (layers.length > 0 || curTab !== 'tips');
    if (need && !armed) { history.pushState({ bt: 1 }, ''); armed = true; }
    else if (!need && armed) { armed = false; ignorePop++; history.back(); }
  }, 0);
}
function handleBack() {
  const l = layers.pop();
  if (l) { l.close(true); updateBehind(); syncGuard(); return true; }
  if (!$('appView').hidden && curTab !== 'tips') { showTab('tips'); return true; }
  return false;
}
window.addEventListener('popstate', () => {
  if (ignorePop) { ignorePop--; return; }
  armed = false; handleBack(); syncGuard();
});
// Android-appens bakåtknapp. Returnerar true om något hanterades.
window.__back = () => { const r = handleBack(); syncGuard(); return r; };

function updateBehind() {
  const pages = layers.filter(l => l.type === 'page');
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('behind', s.classList.contains('on') && pages.length > 0));
  pages.forEach((p, i) => p.el.classList.toggle('behind', i < pages.length - 1));
}
function closeAll() {
  while (layers.length) layers.pop().close(false);
  updateBehind();
}
function showTab(name, keep) {
  if (!TABS.includes(name)) name = 'tips';
  if (!keep) closeAll();
  curTab = name;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.dataset.tab === name));
  document.querySelectorAll('#tabbar [data-tab]').forEach(b => { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('tabbar').style.setProperty('--ti', TABS.indexOf(name));
  if (name === 'profil') renderProfile();
  if (name === 'sok') renderSearchHome();
  ls.set('bt-tab', name);
  updateBehind(); syncGuard();
}
$('tabbar').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return; tap();
  if (b.dataset.tab === curTab) {
    if (layers.length) { closeAll(); syncGuard(); }
    else $('tab-' + curTab).scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  showTab(b.dataset.tab);
});
function bindScroll(el, th = 40) {
  const f = () => el.classList.toggle('scrolled', el.scrollTop > th);
  el.addEventListener('scroll', f, { passive: true }); f();
}
document.querySelectorAll('.screen').forEach(s => bindScroll(s));

function pushPage(html, th = 200) {
  const el = document.createElement('section');
  el.className = 'page'; el.innerHTML = html;
  $('stack').append(el);
  el.addEventListener('animationend', () => el.classList.add('ready'), { once: true });
  bindScroll(el, th);
  const layer = {
    type: 'page', el,
    close(anim) {
      if (!anim) { el.remove(); return; }
      el.classList.add('out');
      setTimeout(() => el.remove(), 330);
    }
  };
  layers.push(layer); updateBehind(); syncGuard();
  // Svep från vänsterkanten för att gå tillbaka
  let sx = null, dx = 0, t0 = 0, horiz = null;
  el.addEventListener('touchstart', e => { const x = e.touches[0].clientX; if (x < 28) { sx = x; dx = 0; t0 = Date.now(); horiz = null; } else sx = null; }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (sx === null) return;
    dx = e.touches[0].clientX - sx;
    if (horiz === null && Math.abs(dx) > 8) horiz = true;
    if (!horiz) return;
    el.classList.add('drag'); el.style.transform = `translateX(${Math.max(0, dx)}px)`;
  }, { passive: true });
  el.addEventListener('touchend', () => {
    if (sx === null || !el.classList.contains('drag')) { sx = null; return; }
    const v = dx / Math.max(1, Date.now() - t0);
    el.classList.remove('drag');
    if (dx > el.clientWidth * .33 || v > .6) { el.style.setProperty('--dx', Math.max(0, dx) + 'px'); el.style.transform = ''; if (layers[layers.length - 1] === layer) handleBack(); }
    else el.style.transform = '';
    sx = null;
  });
  return el;
}

function openSheet(html, cls = '') {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const sh = document.createElement('div'); sh.className = 'sheet' + (cls ? ' ' + cls : '');
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="grab" aria-hidden="true"></div><button class="icon-btn glass close" data-sclose aria-label="Stäng">${icon('x')}</button><div class="sheet-body">${html}</div>`;
  $('sheets').append(scrim, sh);
  sh.addEventListener('animationend', () => sh.classList.add('ready'), { once: true });
  const layer = {
    type: 'sheet', el: sh,
    close(anim) {
      if (!anim) { sh.remove(); scrim.remove(); return; }
      sh.classList.add('out'); scrim.classList.add('out');
      setTimeout(() => { sh.remove(); scrim.remove(); }, 300);
    }
  };
  scrim.addEventListener('click', () => { if (layers[layers.length - 1] === layer) handleBack(); });
  layers.push(layer); syncGuard();
  // Dra nedåt för att stänga
  const body = sh.querySelector('.sheet-body');
  let sy = null, dy = 0, t0 = 0;
  sh.addEventListener('touchstart', e => {
    if (e.target.closest('input,textarea')) { sy = null; return; }
    if (e.target.closest('.grab') || body.scrollTop <= 0) { sy = e.touches[0].clientY; dy = 0; t0 = Date.now(); } else sy = null;
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (sy === null) return;
    dy = e.touches[0].clientY - sy;
    if (dy <= 0) { if (sh.classList.contains('drag')) sh.style.transform = 'translateY(0)'; if (!sh.classList.contains('drag')) sy = null; return; }
    if (!sh.classList.contains('drag') && body.scrollTop > 0) { sy = null; return; }
    sh.classList.add('drag'); sh.style.transform = `translateY(${dy}px)`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  sh.addEventListener('touchend', () => {
    if (sy === null || !sh.classList.contains('drag')) { sy = null; return; }
    const v = dy / Math.max(1, Date.now() - t0);
    sh.classList.remove('drag');
    if (dy > 120 || v > .7) { sh.style.setProperty('--dy', dy + 'px'); sh.style.transform = ''; if (layers[layers.length - 1] === layer) handleBack(); }
    else { sh.classList.add('snap'); sh.style.transform = ''; setTimeout(() => sh.classList.remove('snap'), 380); }
    sy = null;
  });
  return sh;
}
const topSheet = () => { const l = layers[layers.length - 1]; return l && l.type === 'sheet' ? l : null; };
function closeTopSheet() { if (topSheet()) handleBack(); }

// Gömmer flikraden när tangentbordet är uppe
document.addEventListener('focusin', e => { if (e.target.matches('input,textarea')) document.body.classList.add('kb'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,textarea')) document.body.classList.remove('kb'); }, 80));

/* ---------- tips ---------- */
const GENRES = ['', 'Skönlitteratur', 'Deckare och spänning', 'Fantasy och science fiction', 'Facklitteratur', 'Bara svenska och nordiska'];
const GENRE_LABEL = { '': 'Allt', 'Skönlitteratur': 'Skönlitteratur', 'Deckare och spänning': 'Deckare och spänning', 'Fantasy och science fiction': 'Fantasy och sci-fi', 'Facklitteratur': 'Facklitteratur', 'Bara svenska och nordiska': 'Svenskt och nordiskt' };
let genre = ls.get('bt-genre', '');
if (!GENRES.includes(genre)) genre = '';
let tipsLoading = false, tipsFocus = '', analysisOpen = false, thinkTimer = null;
const FB = [['gillar', 'heart', 'Låter bra'], ['last', 'check', 'Läst'], ['nej', 'x', 'Inte för mig']];

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 13 ? 'God förmiddag' : h < 18 ? 'God eftermiddag' : 'God kväll';
}
function renderGenres() {
  $('genreChips').innerHTML = GENRES.map(g => `<button class="chip" role="radio" aria-checked="${g === genre}" data-genre="${esc(g)}">${esc(GENRE_LABEL[g])}</button>`).join('');
}
$('genreChips').addEventListener('click', e => { const c = e.target.closest('[data-genre]'); if (!c) return; tap(); genre = c.dataset.genre; ls.set('bt-genre', genre); renderGenres(); });

const THINK = ['Läser din hylla', 'Lyssnar efter tonen i prosan', 'Jämför tempo och berättarröst', 'Letar i bokhandelns hyllor', 'Väljer ut de bästa'];
function renderTips() {
  $('greet').textContent = greeting();
  const t = $('tips');
  clearInterval(thinkTimer);
  if (tipsLoading) {
    let i = 0;
    t.innerHTML = `<div class="thinking"><span class="dots"><i></i><i></i><i></i></span><span id="thinkTxt">${esc(tipsFocus ? 'Letar böcker som liknar ' + tipsFocus : THINK[0])}…</span></div><div class="skel"></div><div class="skel" style="opacity:.6"></div><div class="skel" style="opacity:.3"></div>`;
    if (!tipsFocus) thinkTimer = setInterval(() => { const el = $('thinkTxt'); if (el) el.textContent = THINK[++i % THINK.length] + '…'; }, 2200);
    return;
  }
  if (!state.tips.length) {
    const ready = state.books.length || state.authors.length || state.style;
    t.innerHTML = `<div class="empty"><div class="art">${[70, 86, 62, 78, 54].map((h, i) => `<span style="height:${h}px;background:linear-gradient(180deg,${pal('x' + i)[0]},${pal('x' + i)[1]})"></span>`).join('')}</div><h3>${ready ? 'Redo när du är' : 'Berätta vad du gillar'}</h3><p>${ready ? 'Tryck på knappen ovan så läser Gemini din hylla och föreslår böcker som passar just dig.' : 'Lägg några böcker på hyllan eller skriv in en favoritförfattare, så kan tipsen börja.'}</p>${ready ? '' : '<button class="btn pri" data-goto="hylla">' + icon('plus') + 'Lägg till böcker</button>'}</div>`;
    return;
  }
  const card = (r, i) => {
    const key = (r.titel + '|' + r.forfattare).toLowerCase(), f = state.feedback[key]?.v;
    return `<article class="tcard${i === 0 ? ' feat' : ''}${f === 'nej' ? ' dim' : ''}" style="animation-delay:${Math.min(i, 6) * 60}ms">${ambHtml(r.titel, r.forfattare)}
      <div class="tc-top"><button data-tipbok="${i}" aria-label="Visa ${esc(r.titel)}">${coverHtml(r.titel, r.forfattare)}</button>
      <div><div class="tc-num">${i === 0 ? icon('spark') + 'Toppval för dig' : String(i + 1).padStart(2, '0')}</div><h3><button data-tipbok="${i}" style="text-align:inherit">${esc(r.titel)}</button></h3>
      <div class="by"><button class="alink" data-author="${esc(r.forfattare)}">${esc(r.forfattare)}</button>${r.ar ? ' · ' + esc(r.ar) : ''}</div></div></div>
      ${r.varfor ? `<p class="why">${esc(r.varfor)}</p>` : ''}
      ${r.stil ? `<p class="stil">${icon('pen')}<span>${esc(r.stil)}</span></p>` : ''}
      <div class="fb">${FB.map(([v, ic, l]) => `<button data-fb="${i}" data-v="${v}" class="${f === v ? 'on' : ''}" aria-pressed="${f === v}">${icon(ic)}${l}</button>`).join('')}</div></article>`;
  };
  t.innerHTML = (state.analysis ? `<div class="profile-card${analysisOpen ? '' : ' clamp'}" data-analysis><p class="eyebrow">${icon('spark', 'ic')}Din läsprofil</p><p class="q">${esc(state.analysis)}</p>${state.analysis.length > 260 ? `<button class="more">${analysisOpen ? 'Visa mindre' : 'Läs hela'}</button>` : ''}</div>` : '')
    + card(state.tips[0], 0)
    + (state.tips.length > 1 ? `<div class="sec-head"><h2 class="h2">Fler för dig</h2><small>${plural(state.tips.length - 1, 'tips', 'tips')}</small></div>` + state.tips.slice(1).map((r, i) => card(r, i + 1)).join('') : '');
  t.querySelectorAll('.profile-card .eyebrow .ic').forEach(i => { i.style.width = '14px'; i.style.height = '14px'; });
}
$('tips').addEventListener('click', e => {
  if (e.target.closest('[data-analysis] .more')) { analysisOpen = !analysisOpen; renderTips(); lazy(); }
});

async function getTips(focus = '') {
  const st = $('tipStatus'); st.className = 'status pad'; st.textContent = '';
  showTab('tips');
  if (!focus && !state.books.length && !state.authors.length && !state.style.trim()) { st.textContent = 'Lägg till minst en bok, en författare eller en stilbeskrivning först.'; return; }
  if (!state.geminiKey) { st.className = 'status pad err'; st.textContent = 'Lägg in din Gemini-nyckel under Profil först (gratis).'; return; }
  const fbList = Object.values(state.feedback);
  const prompt = `Du är en kunnig, beläst bokhandlare. Ge bokrekommendationer på svenska.

Böcker personen gillat (titel, författare, varför):
${state.books.map(b => `- ${b.title}${b.author ? ' av ' + b.author : ''}${b.why ? ' (gillade: ' + b.why + ')' : ''}`).join('\n') || '- (inga)'}

Favoritförfattare: ${state.authors.join(', ') || '(inga)'}
Önskad skrivstil: ${state.style.trim() || '(ej angiven)'}
Avgränsning: ${genre || 'ingen'}${focus ? `\nVIKTIGT: den här gången ska förslagen främst likna ${focus} (i stil och känsla), men utan att föreslå böcker av samma författare mer än en gång.` : ''}
Tidigare förslag som personen gillade: ${fbList.filter(f => f.v === 'gillar').map(f => f.t + ' av ' + f.a).join('; ') || 'inga'}
Tidigare förslag som personen INTE ville ha: ${fbList.filter(f => f.v === 'nej').map(f => f.t + ' av ' + f.a).join('; ') || 'inga'}
Redan lästa: ${fbList.filter(f => f.v === 'last').map(f => f.t).join('; ') || 'inga'}

Gör så här: analysera först vad som förenar smaken, särskilt HUR böckerna är skrivna (prosa, berättarperspektiv, tempo, ton, struktur), inte bara tema. Föreslå sedan 10 verkliga, utgivna böcker som personen inte redan nämnt eller avfärdat. Max tre av favoritförfattarna själva; blanda gärna kända och mindre kända. Hitta inte på böcker. Om boken finns på svenska, ge den svenska titeln.

Svara ENDAST med JSON: {"analys":"2-3 meningar om personens smak och stil","forslag":[{"titel":"","forfattare":"","ar":"utgivningsår","varfor":"1-2 meningar som kopplar till personens böcker","stil":"kort om hur boken är skriven"}]}`;
  const go = $('go'); go.disabled = true; go.classList.add('busy');
  tipsLoading = true; tipsFocus = focus; renderTips();
  $('tab-tips').scrollTo({ top: 0, behavior: 'smooth' });
  try {
    const res = await gemini(prompt);
    if (!res || !Array.isArray(res.forslag)) throw new Error('Oväntat svar från Gemini');
    state.tips = res.forslag.filter(r => r && r.titel).slice(0, 12).map(r => ({ titel: String(r.titel), forfattare: String(r.forfattare || ''), ar: String(r.ar || ''), varfor: String(r.varfor || ''), stil: String(r.stil || '') }));
    state.analysis = String(res.analys || ''); analysisOpen = false;
    tipsLoading = false; render(); save();
    toast(`${plural(state.tips.length, 'nytt tips', 'nya tips')} till dig`);
  } catch (e) {
    tipsLoading = false; renderTips(); lazy();
    st.className = 'status pad err'; st.textContent = e.message || 'Något gick fel';
  } finally { go.disabled = false; go.classList.remove('busy'); }
}
$('go').addEventListener('click', () => { tap(); getTips(); });

/* ---------- snart ute från dina författare ---------- */
let upcoming = null;
async function loadUpcoming() {
  const authors = [...new Set(state.authors)].slice(0, 8);
  if (!authors.length) { upcoming = []; renderUpcoming(); return; }
  const key = 'bt-upc-' + authors.join('|');
  try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c) { upcoming = c; renderUpcoming(); return; } } catch (e) { }
  const out = [];
  await Promise.all(authors.map(async namn => {
    try {
      const lb = await libris('forfattare_bibliografi', { namn });
      (lb?.bocker || []).filter(b => b.kommande).forEach(b => out.push({ ...fromLibris(b, namn) }));
    } catch (e) { }
  }));
  out.sort((a, b) => (parseInt(a.ar) || 9999) - (parseInt(b.ar) || 9999));
  upcoming = out.slice(0, 12);
  try { sessionStorage.setItem(key, JSON.stringify(upcoming)); } catch (e) { }
  renderUpcoming();
}
function renderUpcoming() {
  const el = $('upcoming');
  if (!upcoming || !upcoming.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="sec-head" style="margin-top:22px"><h2 class="h2">Snart ute</h2><small>från dina författare</small></div><div class="hscroll">${upcoming.map((b, i) => `<button class="hitem" data-upc="${i}"><span class="cvw">${coverHtml(b.titel, b.forfattare)}<span class="badge">${icon('cal', 'ic')}${esc(b.ar || 'Snart')}</span></span><b>${esc(b.titel)}</b><small>${esc(b.forfattare)}</small></button>`).join('')}</div>`;
  el.querySelectorAll('.badge .ic').forEach(i => { i.style.width = '12px'; i.style.height = '12px'; });
  lazy();
}
$('upcoming').addEventListener('click', e => { const b = e.target.closest('[data-upc]'); if (b && upcoming[+b.dataset.upc]) openBook(upcoming[+b.dataset.upc]); });

/* ---------- hyllan ---------- */
let shelfMode = ls.get('bt-shelfmode', 'grid');
function renderShelf() {
  const n = state.books.length;
  const authors = new Set(state.books.map(b => norm(b.author)).filter(Boolean));
  const liked = Object.values(state.feedback).filter(f => f.v === 'gillar').length;
  $('shelfStats').innerHTML = `<div class="stat"><b>${n}</b><span>${n === 1 ? 'bok' : 'böcker'}</span></div><div class="stat"><b>${authors.size}</b><span>${authors.size === 1 ? 'författare' : 'författare'}</span></div><div class="stat"><b>${liked}</b><span>sparade tips</span></div>`;
  $('shelfMode').innerHTML = icon(shelfMode === 'grid' ? 'list' : 'grid');
  $('shelfMode').setAttribute('aria-label', shelfMode === 'grid' ? 'Visa som lista' : 'Visa som hylla');
  const el = $('shelf');
  if (!n) {
    el.innerHTML = `<div class="empty"><div class="art">${[64, 80, 58, 72].map((h, i) => `<span style="height:${h}px;opacity:${.35 + i * .1}"></span>`).join('')}</div><h3>Hyllan väntar</h3><p>Lägg till böcker du tyckt om, så lär sig Boktipset din smak.</p><button class="btn pri" data-addopen>${icon('plus')}Lägg till din första bok</button></div>`;
    return;
  }
  const books = [...state.books].reverse();
  if (shelfMode === 'list') {
    el.innerHTML = `<ul class="slist">${books.map((b, i) => `<li class="srow" data-shelf="${esc(b.id)}" style="animation-delay:${Math.min(i, 10) * 30}ms">${coverHtml(b.title, b.author, b.id === lastNew ? 'new' : '')}<div><b>${esc(b.title)}</b>${b.author ? `<div class="meta"><button class="alink" data-author="${esc(b.author)}">${esc(b.author)}</button></div>` : ''}${b.why ? `<em>”${esc(b.why)}”</em>` : ''}</div><span class="chev">${icon('chev')}</span></li>`).join('')}</ul>`;
    return;
  }
  const rows = [];
  for (let i = 0; i < books.length; i += 3) rows.push(books.slice(i, i + 3));
  el.innerHTML = `<div class="shelf-wrap">${rows.map(r => `<div class="shelf-row">${r.map(b => `<button data-shelf="${esc(b.id)}" aria-label="${esc(b.title)}${b.author ? ' av ' + esc(b.author) : ''}">${coverHtml(b.title, b.author, b.id === lastNew ? 'new' : '')}</button>`).join('')}${r.length < 3 && rows.length === 1 ? `<button class="ghost" data-addopen aria-label="Lägg till en bok">${icon('plus')}</button>` : ''}</div>`).join('')}</div>`;
}
$('shelfMode').addEventListener('click', () => { tap(); shelfMode = shelfMode === 'grid' ? 'list' : 'grid'; ls.set('bt-shelfmode', shelfMode); renderShelf(); lazy(); });
$('addFab').addEventListener('click', () => { tap(); openAddSheet(); });

const inShelf = t => state.books.some(b => norm(b.title) === norm(t));
function addToShelf(title, author, quiet) {
  if (inShelf(title)) return false;
  const nb = { id: newId(), title: String(title), author: String(author || ''), why: '' };
  state.books.push(nb); lastNew = nb.id; render(); save(); tap();
  if (!quiet) toast('Lagd på hyllan', 'Ångra', () => removeFromShelf(title, true));
  return true;
}
function removeFromShelf(title, quiet) {
  const b = state.books.find(x => norm(x.title) === norm(title)); if (!b) return;
  const idx = state.books.indexOf(b);
  state.books.splice(idx, 1); render(); save(); refreshMarks();
  if (!quiet) toast('Borttagen från hyllan', 'Ångra', () => { state.books.splice(idx, 0, b); render(); save(); refreshMarks(); });
}
// Uppdatera bokmärkesknappar efter ändring
function refreshMarks() {
  document.querySelectorAll('[data-markt]').forEach(m => { const on = inShelf(m.dataset.markt); m.classList.toggle('on', on); m.innerHTML = icon(on ? 'markok' : 'markadd'); m.setAttribute('aria-label', on ? 'På hyllan' : 'Lägg på hyllan'); });
}
const markBtn = (t, attrs) => `<button class="mark${inShelf(t) ? ' on' : ''}" data-markt="${esc(t)}" ${attrs} aria-label="${inShelf(t) ? 'På hyllan' : 'Lägg på hyllan'}">${icon(inShelf(t) ? 'markok' : 'markadd')}</button>`;

/* lägg till-ark med sökning */
let addSeq = 0, addTimer = null, addHits = [];
function openAddSheet() {
  const sh = openSheet(`<div class="sheet-pad"><h2>Lägg till en bok</h2><p class="sub">Sök så hittar vi rätt bok och omslag.</p>
    <form class="searchbar" style="position:static;margin:0 0 10px" data-addform>${icon('search')}<input id="addQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="Titel eller författare" aria-label="Sök bok"></form>
    <p class="status" id="addMsg"></p><ul class="rlist" id="addRes" style="padding:0"></ul>
    <button class="btn ghost wide" data-manual style="margin-top:8px">${icon('pen')}Hittar du inte boken? Skriv in den själv</button>
    <form id="manualForm" hidden style="margin-top:10px">
      <label class="field"><span>Bok</span><input id="bTitle" required placeholder="t.ex. Kallocain"></label>
      <label class="field"><span>Författare</span><input id="bAuthor" placeholder="t.ex. Karin Boye"></label>
      <label class="field"><span>Vad gillade du med den?</span><input id="bWhy" placeholder="t.ex. kylig stämning, korta kapitel"></label>
      <button class="btn pri wide" type="submit">${icon('markadd')}Lägg på hyllan</button>
    </form></div>`);
  const q = sh.querySelector('#addQ');
  setTimeout(() => q.focus(), 350);
  q.addEventListener('input', () => { clearTimeout(addTimer); const v = q.value.trim(); if (v.length < 3) { sh.querySelector('#addRes').innerHTML = ''; return; } addTimer = setTimeout(() => addSearch(sh, v), 420); });
  sh.querySelector('[data-addform]').addEventListener('submit', e => { e.preventDefault(); clearTimeout(addTimer); q.blur(); addSearch(sh, q.value.trim()); });
  sh.querySelector('#manualForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = sh.querySelector('#bTitle').value.trim(); if (!title) return;
    if (inShelf(title)) { toast('Den finns redan på hyllan'); return; }
    const b = { id: newId(), title, author: sh.querySelector('#bAuthor').value.trim(), why: sh.querySelector('#bWhy').value.trim() };
    state.books.push(b); lastNew = b.id; render(); save(); tap();
    e.target.reset(); toast('Lagd på hyllan');
  });
}
async function addSearch(sh, v) {
  if (!v) return;
  const seq = ++addSeq, msg = sh.querySelector('#addMsg'), ul = sh.querySelector('#addRes');
  msg.className = 'status'; msg.innerHTML = `<span class="loading-line"><span class="dots"><i></i><i></i><i></i></span>Söker i Libris…</span>`;
  try {
    const res = await libris('sok_bok', { fraga: v });
    if (seq !== addSeq) return;
    const seen = new Set();
    addHits = (res?.traffar || []).map(h => ({ titel: String(h.titel || ''), forfattare: personName(h.forfattare), ar: String(h.ar || '') }))
      .filter(h => { const k = norm(h.titel) + '|' + norm(h.forfattare); if (!h.titel || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 20);
    msg.textContent = addHits.length ? '' : 'Inga träffar. Prova en annan stavning eller skriv in boken själv.';
    ul.innerHTML = addHits.map((h, i) => `<li class="rrow">${coverHtml(h.titel, h.forfattare)}<div><b>${esc(h.titel)}</b><div class="meta">${esc([h.forfattare, h.ar].filter(Boolean).join(' · '))}</div></div>${markBtn(h.titel, `data-addhit="${i}"`)}</li>`).join('');
    lazy();
  } catch (e) { if (seq === addSeq) { msg.className = 'status err'; msg.textContent = 'Sökningen misslyckades: ' + e.message; } }
}

/* ---------- sök ---------- */
let lastRes = null;
const skey = s => norm(s).replace(/\s*(del|bok|nr|vol)?\.?\s*\d+\s*$/, '').replace(/[-\s]*(serien|serie|trilogin|trilogi|sviten|svit)$/, '').replace(/[^a-z0-9åäö ]/g, '').trim();
const fromLibris = (b, namn) => ({ titel: String(b.titel), forfattare: namn, ar: b.ar != null ? String(b.ar) : '', sort: '', serie: String(b.serie || ''), serie_del: Number(b.serie_del) || null, om: '', kommande: !!b.kommande, med: (Array.isArray(b.medforfattare) ? b.medforfattare : []).map(personName).join(', '), id: b.id || null, forlag: String(b.forlag || ''), sidor: b.sidor || null, isbn: Array.isArray(b.isbn) ? b.isbn : [] });

function mergeInfo(list, info) {
  const m = new Map(); (Array.isArray(info) ? info : []).forEach(x => { if (x && x.titel) m.set(norm(x.titel), x); });
  list.forEach(b => {
    const x = m.get(norm(b.titel)); if (!x) return;
    const xd = parseInt(x.del) || null;
    if (!b.serie && x.serie) { b.serie = String(x.serie); if (xd) b.serie_del = xd; }
    else if (b.serie && x.serie && !b.serie_del && xd && skey(b.serie) === skey(x.serie)) b.serie_del = xd;
    if (!b.sort && x.sort) b.sort = String(x.sort); if (!b.om && x.om) b.om = String(x.om);
  });
  const names = new Map(); list.forEach(b => { if (b.serie) { const k = skey(b.serie); if (!names.has(k)) names.set(k, b.serie); } });
  list.forEach(b => { if (b.serie) b.serie = names.get(skey(b.serie)) || b.serie; });
}
function remember(q) { state.recent = [q, ...(state.recent || []).filter(x => norm(x) !== norm(q))].slice(0, 8); save(); }

function renderSearchHome() {
  const home = $('searchHome');
  const show = !lastRes && !$('q').value.trim();
  home.hidden = !show; if (!show) return;
  const authors = [...new Map([...state.authors, ...state.books.map(b => b.author)].filter(Boolean).map(a => [norm(a), a])).values()].slice(0, 14);
  const rec = (state.recent || []).slice(0, 6);
  home.innerHTML = (authors.length ? `<div class="small-head"><span>Dina författare</span></div><div class="authors-row">${authors.map(a => `<button class="aitem" data-author="${esc(a)}">${mono(a)}<span>${esc(a)}</span></button>`).join('')}</div>` : '')
    + (rec.length ? `<div class="small-head"><span>Senaste sökningar</span><button data-clearrecent>Rensa</button></div><ul class="recent">${rec.map(r => `<li><button data-recent="${esc(r)}">${icon('clock')}<span>${esc(r)}</span>${icon('chev')}</button></li>`).join('')}</ul>` : '')
    + (!authors.length && !rec.length ? `<div class="empty"><h3>Hitta nästa bok</h3><p>Sök på en författare för att se allt hen skrivit, eller på en titel för att läsa om boken.</p></div>` : '');
}
$('searchHome').addEventListener('click', e => {
  if (e.target.closest('[data-clearrecent]')) { state.recent = []; save(); renderSearchHome(); return; }
  const r = e.target.closest('[data-recent]'); if (r) { $('q').value = r.dataset.recent; updateClear(); runSearch(r.dataset.recent); }
});
function updateClear() { $('qClear').hidden = !$('q').value; }
$('qClear').addEventListener('click', () => { $('q').value = ''; lastRes = null; $('resBox').innerHTML = ''; hideSugg(); updateClear(); renderSearchHome(); $('q').focus(); });

async function runSearch(q) {
  q = String(q || '').trim(); if (!q) return;
  hideSugg(); remember(q); $('q').blur();
  showTab('sok', true);
  lastRes = { typ: 'laddar' }; renderSearchHome();
  $('resBox').innerHTML = `<p class="status pad"><span class="loading-line"><span class="dots"><i></i><i></i><i></i></span>Söker i Libris…</span></p>`;
  try {
    const res = await libris('sok_bok', { fraga: q });
    const hits = (res?.traffar || []).map(h => ({ titel: String(h.titel || ''), forfattare: personName(h.forfattare), ar: String(h.ar || ''), id: h.id || null, isbn: h.isbn ? [String(h.isbn)] : [] })).filter(h => h.titel);
    // Är sökningen ett författarnamn? Då går vi direkt till författarsidan.
    const toks = norm(q).split(/\s+/).filter(Boolean);
    const cnt = new Map();
    hits.forEach(h => { if (h.forfattare && toks.every(t => norm(h.forfattare).includes(t))) cnt.set(h.forfattare, (cnt.get(h.forfattare) || 0) + 1); });
    const authors = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const seen = new Set();
    const list = hits.filter(h => { const k = norm(h.titel) + '|' + norm(h.forfattare); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 30);
    lastRes = { typ: 'sok', rubrik: q, authors: authors.slice(0, 3), bocker: list };
    renderResults();
    if (authors.length && toks.length >= 2 && cnt.get(authors[0]) >= 2) showAuthor(authors[0]);
  } catch (e) { lastRes = null; $('resBox').innerHTML = `<p class="status err pad">Sökningen misslyckades: ${esc(e.message)}</p>`; }
}
function renderResults() {
  const r = lastRes, box = $('resBox'); if (!r || r.typ !== 'sok') return;
  box.innerHTML = r.authors.map(a => `<button class="acard" data-author="${esc(a)}">${mono(a)}<div><b>${esc(a)}</b><span>Se alla böcker</span></div>${icon('chev')}</button>`).join('')
    + (r.bocker.length ? `<div class="small-head"><span>Böcker</span><span style="letter-spacing:0;text-transform:none">${plural(r.bocker.length, 'träff', 'träffar')}</span></div><ul class="rlist">${r.bocker.map((b, i) => `<li class="rrow" data-res="${i}">${coverHtml(b.titel, b.forfattare)}<div><b>${esc(b.titel)}</b><div class="meta">${b.forfattare ? `<button class="alink" data-author="${esc(b.forfattare)}">${esc(b.forfattare)}</button>` : ''}${b.ar ? ' · ' + esc(b.ar) : ''}</div></div>${markBtn(b.titel, `data-resadd="${i}"`)}</li>`).join('')}</ul><p class="fine pad">Träffar från Libris (Kungliga biblioteket).</p>`
      : `<div class="empty"><h3>Inga träffar</h3><p>Prova med författarens namn eller en annan stavning.</p></div>`);
  lazy();
}

/* sökförslag (lokalt + Libris), visas som lista under sökfältet */
let sIdx = -1, sItems = [], sTimer = null, sSeq = 0, sLoading = false, remote = [], remoteQ = '';
const SK = { forfattare: ['Författare', 'user'], bok: ['Bok', 'books'], senaste: ['Senaste sökning', 'clock'] };
function hideSugg() { clearTimeout(sTimer); sSeq++; sLoading = false; $('sugg').hidden = true; sIdx = -1; }
function localSugg(q) {
  const n = norm(q), out = [], seen = new Set();
  const add = (typ, namn, forf) => { if (!namn) return; const k = (typ === 'senaste' ? 's' : typ[0]) + norm(namn); if (seen.has(k) || !norm(namn).includes(n)) return; seen.add(k); out.push({ typ, namn: String(namn), forfattare: String(forf || '') }); };
  (state.recent || []).forEach(r => add('senaste', r));
  state.authors.forEach(a => add('forfattare', a));
  state.books.forEach(b => { if (b.author) add('forfattare', b.author); add('bok', b.title, b.author); });
  state.tips.forEach(t => { add('forfattare', t.forfattare); add('bok', t.titel, t.forfattare); });
  return out.slice(0, 5);
}
function showSugg(q) {
  const loc = localSugg(q), seen = new Set(loc.map(s => s.typ[0] + norm(s.namn)));
  const rem = remoteQ && norm(q).startsWith(norm(remoteQ)) ? remote.filter(s => !seen.has(s.typ[0] + norm(s.namn))) : [];
  sItems = [...loc, ...rem].slice(0, 10); sIdx = Math.min(sIdx, sItems.length - 1);
  const ul = $('sugg');
  if (!sItems.length && !sLoading) { ul.hidden = true; return; }
  ul.innerHTML = sItems.map((s, i) => `<li role="option" data-sg="${i}" aria-selected="${i === sIdx}">${s.typ === 'forfattare' ? mono(s.namn, ';width:36px;height:36px;font-size:14px') : `<span class="si">${icon(SK[s.typ][1])}</span>`}<span class="st"><b>${esc(s.namn)}</b><span>${s.typ === 'bok' && s.forfattare ? 'Bok av ' + esc(s.forfattare) : SK[s.typ][0]}</span></span></li>`).join('') + (sLoading ? '<li class="load" aria-hidden="true"><span class="dots"><i></i><i></i><i></i></span>&nbsp; Letar i Libris</li>' : '');
  ul.hidden = false;
}
async function fetchRemote(q) {
  const seq = ++sSeq; sLoading = true; showSugg(q);
  try {
    const res = await libris('sok_bok', { fraga: q });
    if (seq !== sSeq) return;
    const toks = norm(q).split(/\s+/).filter(Boolean);
    const authors = new Map(), books = [];
    for (const h of res?.traffar || []) {
      const a = personName(h.forfattare);
      if (a && toks.some(t => norm(a).includes(t))) authors.set(norm(a), a);
      if (h.titel && books.length < 6 && !books.some(b => norm(b.namn) === norm(h.titel))) books.push({ typ: 'bok', namn: String(h.titel), forfattare: a });
    }
    remote = [...[...authors.values()].slice(0, 4).map(a => ({ typ: 'forfattare', namn: a, forfattare: '' })), ...books];
    remoteQ = q;
  } catch (e) { if (seq !== sSeq) return; }
  sLoading = false;
  const cur = $('q').value.trim(); if (document.activeElement === $('q') && cur.length >= 2) showSugg(cur); else hideSugg();
}
function pickSugg(s) {
  if (!s) return; hideSugg(); tap();
  if (s.typ === 'forfattare') { remember(s.namn); showAuthor(s.namn); }
  else if (s.typ === 'bok') { $('q').blur(); openBook({ titel: s.namn, forfattare: s.forfattare }); }
  else { $('q').value = s.namn; runSearch(s.namn); }
}
$('q').addEventListener('input', e => {
  const q = e.target.value.trim(); clearTimeout(sTimer); sIdx = -1; updateClear();
  if (!q && lastRes?.typ !== 'sok') { lastRes = null; $('resBox').innerHTML = ''; }
  renderSearchHome();
  if (q.length < 2) { hideSugg(); return; }
  sSeq++; sLoading = false; showSugg(q);
  if (q.length >= 3) sTimer = setTimeout(() => fetchRemote(q), 420);
});
$('q').addEventListener('keydown', e => {
  const open = !$('sugg').hidden && sItems.length;
  if (e.key === 'ArrowDown' && open) { e.preventDefault(); sIdx = (sIdx + 1) % sItems.length; showSugg($('q').value.trim()); }
  else if (e.key === 'ArrowUp' && open) { e.preventDefault(); sIdx = sIdx <= 0 ? sItems.length - 1 : sIdx - 1; showSugg($('q').value.trim()); }
  else if (e.key === 'Enter' && open && sIdx >= 0) { e.preventDefault(); pickSugg(sItems[sIdx]); }
  else if (e.key === 'Escape') hideSugg();
});
$('q').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('q')) hideSugg(); }, 180));
$('sugg').addEventListener('mousedown', e => e.preventDefault());
$('sugg').addEventListener('click', e => { const li = e.target.closest('[data-sg]'); if (li) pickSugg(sItems[+li.dataset.sg]); });
$('searchForm').addEventListener('submit', e => { e.preventDefault(); hideSugg(); runSearch($('q').value); });

/* ---------- författarsida ---------- */
const pageCtx = new WeakMap();
async function showAuthor(namn) {
  namn = String(namn || '').trim(); if (!namn) return;
  hideSugg(); closeTopSheet();
  const r = { typ: 'forfattare', namn, beskrivning: '', src: '', bocker: [], loading: true, view: 'ar', filter: '', descOpen: false };
  r.el = pushPage(authorShell(r), 230);
  pageCtx.set(r.el, r);
  renderAuthor(r);
  let lb = null, err = '';
  try { lb = await libris('forfattare_bibliografi', { namn }); } catch (e) { err = e.message; }
  if (lb && lb.bocker?.length) {
    Object.assign(r, { loading: false, src: 'libris', bocker: lb.bocker.map(b => fromLibris(b, namn)) });
    renderAuthor(r); enrich(r);
    return;
  }
  // Sista utväg: Gemini
  if (!state.geminiKey) { Object.assign(r, { loading: false, msg: err ? 'Libris svarar inte just nu. Försök igen om en stund.' : `Libris hittade inga böcker av ${namn}. Kontrollera stavningen.` }); renderAuthor(r); return; }
  r.msg = 'Libris hittade inget. Frågar Gemini…'; renderAuthor(r);
  try {
    const res = await gemini(`Du är en kunnig bibliotekarie. Personen vill se alla böcker av författaren "${namn.replace(/"/g, "'")}" (stavfel kan förekomma). Lista författarskapet: verkliga, utgivna böcker i utgivningsordning, äldst först, upp till 80 titlar, utan omtryck och samlingsvolymer. Hitta aldrig på böcker. Känner du inte igen författaren, säg det i beskrivningen och lämna listan tom. Ge svenska titlar när boken finns på svenska. Svara på svenska, ENDAST med JSON: {"namn":"fullständigt namn","beskrivning":"2-3 meningar om författaren","bocker":[{"titel":"","ar":"","sort":"","serie":"","del":"","om":"max 15 ord"}]}`);
    const n = String(res?.namn || namn);
    const bocker = (Array.isArray(res?.bocker) ? res.bocker : []).filter(b => b && b.titel).map(b => ({ titel: String(b.titel), forfattare: n, ar: String(b.ar || ''), sort: String(b.sort || ''), serie: String(b.serie || ''), serie_del: parseInt(b.del) || null, om: String(b.om || '') })).sort((a, b) => (parseInt(a.ar) || 9999) - (parseInt(b.ar) || 9999));
    Object.assign(r, { loading: false, namn: n, beskrivning: String(res?.beskrivning || ''), src: 'gemini', bocker, msg: '' });
  } catch (e) { Object.assign(r, { loading: false, msg: e.message }); }
  renderAuthor(r);
}
async function enrich(r) {
  // Libris ger titlar, år och ofta serie. Gemini fyller bara i det som saknas (typ, kort om boken, serie).
  if (!state.geminiKey) return;
  try {
    const res = await gemini(`Du är en kunnig bibliotekarie. Här är ${r.namn}s böcker enligt Libris (svenska nationalkatalogen):\n${r.bocker.map(b => `- ${b.titel}${b.ar ? ' (' + b.ar + ')' : ''}${b.serie ? ' [serie enligt Libris: ' + b.serie + ']' : ''}`).join('\n')}\n\nGe för varje titel: seriens namn (utan delnummer) och delnummer om den ingår i en serie, typ av bok, och max 15 ord om boken. Lämna fälten tomma för böcker du inte känner till, hitta inte på. Skriv också 2-3 meningar om författaren och hur hen skriver. Svara på svenska, ENDAST med JSON: {"beskrivning":"","bocker":[{"titel":"exakt som ovan","serie":"","del":"","sort":"roman|novellsamling|diktsamling|barnbok|fackbok|annat","om":""}]}`);
    if (res?.beskrivning) r.beskrivning = String(res.beskrivning);
    mergeInfo(r.bocker, res?.bocker);
  } catch (e) { r.extraMsg = e.code === 'no_key' ? '' : 'Kunde inte komplettera med Gemini: ' + e.message; }
  if (r.el.isConnected) renderAuthor(r);
}
function authorShell(r) {
  return `<header class="bar"><span class="bar-side"><button class="back" data-back aria-label="Tillbaka">${icon('back')}</button></span><div class="bar-title">${esc(r.namn)}</div><span class="bar-side right"><button class="icon-btn" data-fav aria-label="Favoritförfattare">${icon('heart')}</button></span></header><div class="a-hero"></div><div class="a-body"></div>`;
}
function renderAuthor(r) {
  const el = r.el; if (!el?.isConnected) return;
  const fav = state.authors.some(a => norm(a) === norm(r.namn));
  const favBtn = el.querySelector('[data-fav]'); favBtn.classList.toggle('on', fav); favBtn.setAttribute('aria-pressed', fav);
  el.querySelector('.bar-title').textContent = r.namn;
  const released = r.bocker.filter(b => !b.kommande);
  const yrs = r.bocker.map(b => parseInt(b.ar)).filter(Boolean);
  const fanBooks = [...released].sort((a, b) => (parseInt(b.ar) || 0) - (parseInt(a.ar) || 0)).slice(0, 3);
  const front = fanBooks[0];
  const order = fanBooks.length === 3 ? [fanBooks[1], fanBooks[2], fanBooks[0]] : fanBooks.length === 2 ? [fanBooks[1], null, fanBooks[0]] : fanBooks;
  const fan = r.loading || !fanBooks.length ? `<div class="fan">${mono(r.namn)}</div>`
    : `<div class="fan">${order.map(b => b ? coverHtml(b.titel, b.forfattare) : '<span class="cv" style="visibility:hidden"></span>').join('')}</div>`;
  el.querySelector('.a-hero').innerHTML = `<div class="ahero">${front ? ambHtml(front.titel, front.forfattare) : ''}${fan}
    <h1>${esc(r.namn)}</h1>
    <div class="ameta">${r.loading ? 'Hämtar böcker från Libris…' : r.bocker.length ? `${plural(r.bocker.length, 'bok', 'böcker')}${yrs.length ? ` · ${Math.min(...yrs)}–${Math.max(...yrs)}` : ''}` : ''}</div>
    ${r.beskrivning ? `<p class="adesc${r.descOpen ? '' : ' clamp'}" data-adesc>${esc(r.beskrivning)}</p>` : ''}
    <div class="actions"><button class="btn sm${fav ? ' on' : ''}" data-fav>${icon('heart')}${fav ? 'Favorit' : 'Lägg till favorit'}</button>${r.bocker.length ? `<button class="btn sm" data-likeauthor>${icon('spark')}Liknande tips</button>` : ''}</div></div>`;
  const body = el.querySelector('.a-body');
  if (r.loading || !r.bocker.length) {
    body.innerHTML = r.loading ? `<div class="skel" style="height:70px"></div><div class="skel" style="height:70px;opacity:.6"></div><div class="skel" style="height:70px;opacity:.3"></div>` : `<p class="status pad${r.msg && /misslyck|svarar inte|Gemini:/.test(r.msg) ? ' err' : ''}">${esc(r.msg || '')}</p>`;
    lazy(); return;
  }
  const kom = r.bocker.map((b, i) => ({ b, i })).filter(x => x.b.kommande);
  const hasSerie = r.bocker.some(b => b.serie);
  if (!hasSerie) r.view = 'ar';
  body.innerHTML = kom.map(({ b, i }) => `<button class="kommande-card" data-bok="${i}">${ambHtml(b.titel, b.forfattare)}${coverHtml(b.titel, b.forfattare)}<div><span class="badge">Kommande${b.ar ? ' · ' + esc(b.ar) : ''}</span><b>${esc(b.titel)}</b><small>${esc([b.serie ? b.serie + (b.serie_del ? ' del ' + b.serie_del : '') : '', b.forlag].filter(Boolean).join(' · '))}</small></div></button>`).join('')
    + (hasSerie ? `<div class="seg" style="--si:${r.view === 'serie' ? 1 : 0}" role="group" aria-label="Visa böckerna"><button data-view="ar" aria-pressed="${r.view !== 'serie'}">Utgivning</button><button data-view="serie" aria-pressed="${r.view === 'serie'}">Serier</button></div>` : '')
    + (r.bocker.length > 6 ? `<label class="filter">${icon('filter')}<input data-afq type="search" placeholder="Filtrera titel eller serie" value="${esc(r.filter)}" aria-label="Filtrera böcker"><span data-acount></span></label>` : '')
    + (r.extraMsg ? `<p class="status pad">${esc(r.extraMsg)}</p>` : '')
    + `<div data-alist></div><p class="fine pad">${r.src === 'libris' ? 'Titlar, år och serier kommer från Libris (Kungliga biblioteket).' + (state.geminiKey ? ' Typ och korta beskrivningar kompletteras av Gemini.' : '') : 'Libris hittade inget, så listan kommer från Gemini. Enstaka titlar kan saknas eller ha fel år.'}</p>`;
  renderAuthorList(r);
}
function renderAuthorList(r) {
  const el = r.el, q = norm(r.filter.trim());
  const rows = r.bocker.map((b, i) => ({ b, i })).filter(({ b }) => !q || norm(b.titel + ' ' + b.serie + ' ' + b.om + ' ' + b.ar).includes(q));
  const cnt = el.querySelector('[data-acount]'); if (cnt) cnt.textContent = q ? `${rows.length} av ${r.bocker.length}` : '';
  const box = el.querySelector('[data-alist]'); if (!box) return;
  if (!rows.length) { box.innerHTML = '<p class="status pad">Inga titlar matchar.</p>'; return; }
  if (r.view === 'serie') {
    const groups = new Map();
    rows.forEach(x => { const k = x.b.serie ? skey(x.b.serie) : ''; if (!groups.has(k)) groups.set(k, { namn: k ? x.b.serie : 'Fristående böcker', rows: [] }); groups.get(k).rows.push(x); });
    const yr = x => parseInt(x.b.ar) || 9999;
    const list = [...groups.entries()].sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || yr(a[1].rows[0]) - yr(b[1].rows[0]));
    box.innerHTML = list.map(([k, g]) => {
      g.rows.sort((a, b) => (a.b.serie_del || 99) - (b.b.serie_del || 99) || yr(a) - yr(b));
      return `<section class="series"><div class="series-head"><h3>${esc(g.namn)}</h3><span>${plural(g.rows.length, 'bok', 'böcker')}</span></div><div class="hscroll">${g.rows.map((x, n) => `<button class="hitem" data-bok="${x.i}"><span class="cvw">${coverHtml(x.b.titel, x.b.forfattare)}${x.b.kommande ? '<span class="badge">Kommande</span>' : ''}</span>${k ? `<span class="del">Del ${x.b.serie_del || n + 1}</span>` : ''}<b>${esc(x.b.titel)}</b><small>${esc(x.b.ar)}${inShelf(x.b.titel) ? ' · på hyllan' : ''}</small></button>`).join('')}</div></section>`;
    }).join('');
  } else {
    box.innerHTML = `<ol class="tl">${rows.map(({ b, i }) => {
      const meta = [b.sort, b.serie ? b.serie + (b.serie_del ? ' del ' + b.serie_del : '') : '', b.med ? 'med ' + b.med : ''].filter(Boolean);
      return `<li><span class="yr${b.kommande ? ' k' : ''}">${esc(b.ar || '–')}</span><button data-bok="${i}" aria-label="Visa ${esc(b.titel)}">${coverHtml(b.titel, b.forfattare)}</button><button data-bok="${i}" style="text-align:left"><b>${esc(b.titel)}</b>${meta.length || b.kommande ? `<div class="meta">${b.kommande ? '<span class="badge">Kommande</span> ' : ''}${meta.map(esc).join(' · ')}</div>` : ''}${b.om ? `<div class="om">${esc(b.om)}</div>` : ''}</button><span class="acts">${markBtn(b.titel, `data-addbook="${i}"`)}</span></li>`;
    }).join('')}</ol>`;
  }
  lazy();
}
document.getElementById('stack').addEventListener('input', e => {
  if (!e.target.matches('[data-afq]')) return;
  const r = pageCtx.get(e.target.closest('.page')); if (!r) return;
  r.filter = e.target.value; renderAuthorList(r);
});

/* ---------- bokdetaljer (ark underifrån) ---------- */
let curBook = null, bokSeq = 0, bookSheet = null;
const drow = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
function drawBook(status) {
  const info = curBook; if (!info || !bookSheet?.isConnected) return;
  const img = safeImg(info.omslag_stor) || bigCover(info.omslag_url) || knownCover(info.titel, info.forfattare);
  const desc = info.beskrivning || info.gemini || info.om || '';
  const descSrc = info.beskrivning ? 'Beskrivning från ' + (info.beskrivning_kalla || 'Libris') : info.gemini ? 'Beskrivning från Gemini (fanns inte i Libris eller Google Books)' : '';
  const on = inShelf(info.titel), shelfBook = state.books.find(b => norm(b.title) === norm(info.titel));
  const pills = [info.ar ? `<span class="pill">${icon('cal')}${esc(info.ar)}${info.kommande ? ' · kommande' : ''}</span>` : '', info.sidor ? `<span class="pill">${esc(info.sidor)} sidor</span>` : '', info.serie ? `<span class="pill">${esc(info.serie)}${info.serie_del ? ' · del ' + esc(info.serie_del) : ''}</span>` : '', info.betyg ? `<span class="pill gold">${icon('star')}${esc(info.betyg)}${info.antal_betyg ? ` <span style="opacity:.7">(${esc(info.antal_betyg)})</span>` : ''}</span>` : ''].filter(Boolean).join('');
  const body = bookSheet.querySelector('.sheet-body'), st = body.scrollTop;
  body.innerHTML = `<div class="bhero">${ambHtml(info.titel, info.forfattare, img)}${coverHtml(info.titel, info.forfattare, '', img)}
    <h2 id="bokH">${esc(info.titel)}</h2>${info.undertitel ? `<div class="under">${esc(info.undertitel)}</div>` : ''}
    ${info.forfattare ? `<div class="by"><button class="alink" data-author="${esc(info.forfattare)}">${esc(info.forfattare)}</button></div>` : ''}
    ${pills ? `<div class="pills">${pills}</div>` : ''}
    <div class="bactions"><button class="btn ${on ? 'ok' : 'pri'}" data-dadd>${icon(on ? 'markok' : 'markadd')}${on ? 'På hyllan' : 'Lägg på hyllan'}</button><button class="btn" data-dlike>${icon('spark')}Liknande</button></div></div>
    ${status ? `<div class="bsec"><span class="loading-line"><span class="dots"><i></i><i></i><i></i></span>${esc(status)}</span></div>` : ''}
    ${desc ? `<div class="bsec"><h4>Om boken</h4><p class="desc${info._open || desc.length < 420 ? '' : ' clamp'}">${esc(desc)}</p>${desc.length >= 420 && !info._open ? '<button class="readmore" data-readmore>Läs mer</button>' : ''}${descSrc ? `<div class="src">${esc(descSrc)}</div>` : ''}</div>` : ''}
    ${shelfBook ? `<div class="bsec"><h4>Vad du gillade</h4><textarea class="note-box" data-why="${esc(shelfBook.id)}" placeholder="Skriv några ord, t.ex. ”korta kapitel, kylig stämning”. Det gör tipsen bättre.">${esc(shelfBook.why || '')}</textarea></div>` : ''}
    <div class="bsec"><h4>Detaljer</h4><dl class="dl">${drow('Författare', info.forfattare)}${drow('Förlag', info.forlag)}${drow('Utgiven', info.ar)}${drow('Sidor', info.sidor)}${drow('Serie', info.serie ? info.serie + (info.serie_del ? ', del ' + info.serie_del : '') : '')}${drow('Typ', info.sort)}${drow('Genre', (Array.isArray(info.kategorier) ? info.kategorier : []).join(', '))}${drow('Medförfattare', info.med)}${drow('ISBN', (info.isbn || []).slice(0, 2).join(', '))}</dl></div>
    <div class="bsec"><div class="links">${info.forfattare ? `<a href="#" data-author="${esc(info.forfattare)}">${icon('books')}Alla böcker av ${esc(info.forfattare)}</a>` : ''}${safeUrl(info.libris) ? `<a href="${esc(info.libris)}" target="_blank" rel="noopener">${icon('ext')}Libris</a>` : ''}${safeUrl(info.google) ? `<a href="${esc(info.google)}" target="_blank" rel="noopener">${icon('ext')}Google Books</a>` : ''}</div></div>
    ${on ? `<div class="bsec"><button class="btn danger wide" data-dremove>${icon('trash')}Ta bort från hyllan</button></div>` : ''}`;
  body.scrollTop = st;
  lazy();
}
async function openBook(b) {
  const seq = ++bokSeq;
  curBook = { ...b }; const info = curBook;
  if (bookSheet?.isConnected && topSheet()?.el === bookSheet) bookSheet.querySelector('.sheet-body').scrollTop = 0;
  else { closeTopSheet(); bookSheet = openSheet('', 'book'); }
  drawBook('Hämtar information…');
  try {
    const inp = { titel: String(info.titel || ''), forfattare: String(info.forfattare || ''), bilddata: false };
    if (info.id) inp.id = String(info.id);
    if ((info.isbn || []).length) inp.isbn = info.isbn.slice(0, 5).map(String);
    const p = await libris('bok_detaljer', inp);
    if (p && typeof p === 'object') {
      // Google Books går först: dess uppgifter ersätter det vi hade från listan
      for (const k of ['undertitel', 'forlag', 'sidor', 'beskrivning', 'beskrivning_kalla', 'betyg', 'antal_betyg', 'libris', 'google', 'omslag_url', 'omslag_stor']) if (p[k]) info[k] = String(p[k]);
      if (p.ar) info.ar = String(p.ar);
      if (Array.isArray(p.kategorier)) info.kategorier = p.kategorier.map(String);
      if (p.serie && !info.serie) { info.serie = String(p.serie); info.serie_del = Number(p.serie_del) || null; }
      if (Array.isArray(p.isbn) && p.isbn.length) info.isbn = p.isbn;
      if (p.omslag_url) { const k = ckey(info.titel, info.forfattare); state.covers = state.covers || {}; if (!state.covers[k]) { state.covers[k] = p.omslag_url; applyCover(k, p.omslag_url); } }
    }
  } catch (e) { }
  if (seq !== bokSeq) return;
  if (info.beskrivning || !state.geminiKey) { drawBook(''); return; }
  drawBook('Frågar Gemini om boken…');
  try {
    const res = await gemini(`Beskriv boken "${String(info.titel).replace(/"/g, "'")}" av ${info.forfattare || 'okänd författare'}${info.ar ? ' (' + info.ar + ')' : ''}. Skriv 3-5 meningar på svenska om vad boken handlar om (utan att avslöja slutet) och hur den är skriven. Om du inte känner till boken, säg det kort och hitta inte på. Svara ENDAST med JSON: {"beskrivning":""}`);
    if (seq === bokSeq) info.gemini = String(res?.beskrivning || '');
  } catch (e) { }
  if (seq === bokSeq) drawBook('');
}
document.getElementById('sheets').addEventListener('input', e => {
  const w = e.target.closest('[data-why]'); if (!w) return;
  const b = state.books.find(x => x.id === w.dataset.why); if (b) { b.why = w.value; save(); renderShelf(); }
});

/* ---------- profil ---------- */
function displayName() {
  const local = String(user?.email || '').split('@')[0].split(/[._\-+0-9]/)[0];
  return local ? local[0].toUpperCase() + local.slice(1) : 'Läsare';
}
function renderProfile() {
  const p = $('profile');
  if (!p.dataset.built) {
    p.dataset.built = '1';
    p.innerHTML = `<div class="hero pad"><p class="eyebrow">Konto och smak</p><h1 class="lt">Profil</h1></div>
      <div class="me"><span class="mono" id="meMono"></span><h2 id="meName"></h2><p id="meMail"></p><span class="sync" id="saveStatus">Allt är sparat</span><div class="stats" id="meStats"></div></div>
      <div class="group group-pad"><h3>Favoritförfattare</h3><p class="hint">Tipsen utgår från dem, och du ser när de har nya böcker på gång.</p>
        <form class="addrow" id="authorForm"><input class="input" id="aIn" placeholder="Lägg till en författare" autocomplete="off" enterkeyhint="done"><button class="btn pri" aria-label="Lägg till">${icon('plus')}</button></form>
        <div class="chips" id="authors"></div></div>
      <div class="group group-pad"><h3>Skrivstil du tycker om</h3><p class="hint">Beskriv med egna ord hur du vill att en bok ska vara skriven.</p>
        <textarea class="style-box" id="style" placeholder="t.ex. avskalad prosa, starka miljöer, långsamt tempo, lite mörk humor. Inget för utdraget."></textarea></div>
      <div class="group">
        <button class="row" data-keysheet><span class="ri">${icon('key')}</span><span>Gemini-nyckel</span><small id="keyState"></small>${icon('chev', 'ic chev')}</button>
        <button class="row" data-news><span class="ri">${icon('news')}</span><span>Vad är nytt</span><small>${WEB_VERSION}</small>${icon('chev', 'ic chev')}</button>
        <button class="row" data-pw><span class="ri">${icon('lock')}</span><span>Byt lösenord</span>${icon('chev', 'ic chev')}</button>
        <button class="row danger" data-logout><span class="ri">${icon('out')}</span><span>Logga ut</span></button>
      </div>
      <p class="ver"><b>Boktipset</b> · version ${WEB_VERSION}</p>`;
    $('authorForm').addEventListener('submit', e => {
      e.preventDefault(); const a = $('aIn').value.trim();
      if (a && !state.authors.some(x => norm(x) === norm(a))) { state.authors.push(a); render(); save(); loadUpcoming(); tap(); }
      $('aIn').value = '';
    });
    $('style').addEventListener('input', e => { state.style = e.target.value; save(); });
  }
  $('meMono').textContent = displayName()[0];
  $('meName').textContent = displayName();
  $('meMail').textContent = user?.email || '';
  const liked = Object.values(state.feedback).filter(f => f.v === 'gillar').length;
  $('meStats').innerHTML = `<div class="stat"><b>${state.books.length}</b><span>på hyllan</span></div><div class="stat"><b>${state.authors.length}</b><span>favoriter</span></div><div class="stat"><b>${liked}</b><span>gillade tips</span></div>`;
  $('authors').innerHTML = state.authors.length ? state.authors.map((a, i) => `<span class="chip"><button data-author="${esc(a)}" style="display:flex;align-items:center;gap:8px">${mono(a)}${esc(a)}</button><button class="x" aria-label="Ta bort ${esc(a)}" data-ra="${i}">${icon('x')}</button></span>`).join('') : '';
  if (document.activeElement !== $('style')) $('style').value = state.style || '';
  $('keyState').textContent = state.geminiKey ? 'Inlagd' : 'Saknas';
  $('keyState').style.color = state.geminiKey ? 'var(--ok)' : 'var(--bad)';
}
$('profile').addEventListener('click', async e => {
  const ra = e.target.closest('[data-ra]');
  if (ra) { const a = state.authors[+ra.dataset.ra]; state.authors.splice(+ra.dataset.ra, 1); render(); save(); loadUpcoming(); toast(`${a} borttagen`, 'Ångra', () => { state.authors.splice(+ra.dataset.ra, 0, a); render(); save(); loadUpcoming(); }); return; }
  if (e.target.closest('[data-keysheet]')) { tap(); openKeySheet(); return; }
  if (e.target.closest('[data-news]')) { tap(); openSheet(`<div class="sheet-pad cl"><h2>Vad är nytt</h2><p class="sub">Boktipset ${WEB_VERSION}</p>${CHANGELOG.map(c => `<h3>${esc(c.t)}<small>${esc(c.v)} · ${esc(c.d)}</small></h3><ul>${c.p.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}</div>`); return; }
  if (e.target.closest('[data-pw]')) { tap(); openPasswordSheet(); return; }
  if (e.target.closest('[data-logout]')) { await sb.auth.signOut(); }
});
function openKeySheet() {
  const sh = openSheet(`<div class="sheet-pad"><h2>Gemini-nyckel</h2><p class="sub">Nyckeln ger dig boktipsen via Googles gratisnivå. Samma nyckel som i Skivbacken fungerar.</p>
    <label class="field"><span>API-nyckel</span><input id="gKey" autocomplete="off" spellcheck="false" placeholder="AIza…" value="${esc(state.geminiKey || '')}"></label>
    <button class="btn pri wide" data-ksave>Spara nyckel</button>
    <p class="fine">Ny nyckel skapar du gratis på <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>. Den sparas på ditt konto.</p></div>`);
  sh.querySelector('[data-ksave]').addEventListener('click', () => {
    state.geminiKey = sh.querySelector('#gKey').value.trim(); save(); renderProfile();
    toast(state.geminiKey ? 'Nyckeln är sparad' : 'Nyckeln är borttagen'); closeTopSheet();
  });
}
function openPasswordSheet() {
  const sh = openSheet(`<div class="sheet-pad"><h2>Välj nytt lösenord</h2><p class="sub">Lösenordet gäller även i PT-kingen.</p>
    <label class="field"><span>Nytt lösenord</span><input id="newPw" type="password" autocomplete="new-password"></label>
    <button class="btn pri wide" data-newpw>Spara lösenord</button><p class="status" id="pwMsg"></p></div>`);
  sh.querySelector('[data-newpw]').addEventListener('click', async () => {
    const pw = sh.querySelector('#newPw').value, m = sh.querySelector('#pwMsg');
    if (pw.length < 6) { m.textContent = 'Minst 6 tecken.'; return; }
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) { m.className = 'status err'; m.textContent = error.message; } else { toast('Lösenordet är bytt'); closeTopSheet(); }
  });
}

/* ---------- gemensam klickhantering ---------- */
document.addEventListener('click', e => {
  const t = e.target, q = s => t.closest(s);
  let el;
  if (q('[data-back]')) { tap(); handleBack(); return; }
  if (q('[data-sclose]')) { handleBack(); return; }
  if ((el = q('[data-author]')) && el.dataset.author) { e.preventDefault(); tap(); showAuthor(el.dataset.author); return; }
  if ((el = q('[data-goto]'))) { showTab(el.dataset.goto); return; }
  if (q('[data-addopen]')) { tap(); openAddSheet(); return; }
  if ((el = q('[data-shelf]'))) { const b = state.books.find(x => x.id === el.dataset.shelf); if (b) { tap(); openBook({ titel: b.title, forfattare: b.author }); } return; }
  if ((el = q('[data-tipbok]'))) { const r = state.tips[+el.dataset.tipbok]; if (r) { tap(); openBook({ titel: r.titel, forfattare: r.forfattare, ar: r.ar, om: r.varfor }); } return; }
  if ((el = q('[data-fb]'))) {
    const r = state.tips[+el.dataset.fb], key = (r.titel + '|' + r.forfattare).toLowerCase(), v = el.dataset.v; tap();
    if (state.feedback[key]?.v === v) delete state.feedback[key]; else state.feedback[key] = { t: r.titel, a: r.forfattare, v };
    if (v === 'last' && state.feedback[key]) addToShelf(r.titel, r.forfattare, true) && toast('Lagd på hyllan som läst');
    render(); save(); return;
  }
  // sökresultat
  if ((el = q('[data-resadd]'))) { const b = lastRes?.bocker?.[+el.dataset.resadd]; if (b) inShelf(b.titel) ? removeFromShelf(b.titel) : addToShelf(b.titel, b.forfattare); refreshMarks(); return; }
  if ((el = q('[data-res]'))) { const b = lastRes?.bocker?.[+el.dataset.res]; if (b) { tap(); openBook(b); } return; }
  // lägg till-arket
  if ((el = q('[data-addhit]'))) { const h = addHits[+el.dataset.addhit]; if (h) inShelf(h.titel) ? removeFromShelf(h.titel) : addToShelf(h.titel, h.forfattare); refreshMarks(); return; }
  if (q('[data-manual]')) { const f = $('manualForm'); if (f) { f.hidden = !f.hidden; q('[data-manual]').hidden = true; f.querySelector('input').focus(); } return; }
  // författarsida
  const page = q('.page'), r = page && pageCtx.get(page);
  if (r) {
    if (q('[data-fav]')) {
      tap(); const i = state.authors.findIndex(a => norm(a) === norm(r.namn));
      if (i >= 0) { state.authors.splice(i, 1); toast('Borttagen från favoriter'); } else { state.authors.push(r.namn); toast('Tillagd som favoritförfattare'); }
      render(); save(); renderAuthor(r); loadUpcoming(); return;
    }
    if (q('[data-adesc]')) { r.descOpen = !r.descOpen; renderAuthor(r); return; }
    if ((el = q('[data-view]'))) { tap(); r.view = el.dataset.view; renderAuthor(r); return; }
    if (q('[data-likeauthor]')) { getTips('författaren ' + r.namn); return; }
    if ((el = q('[data-addbook]'))) { const b = r.bocker[+el.dataset.addbook]; inShelf(b.titel) ? removeFromShelf(b.titel) : addToShelf(b.titel, b.forfattare); refreshMarks(); return; }
    if ((el = q('[data-bok]'))) { const b = r.bocker[+el.dataset.bok]; if (b) { tap(); openBook(b); } return; }
  }
  // bokarket
  if (curBook && q('.sheet.book')) {
    const info = curBook;
    if (q('[data-readmore]')) { info._open = true; drawBook(''); return; }
    if (q('[data-dadd]')) { inShelf(info.titel) ? removeFromShelf(info.titel) : addToShelf(info.titel, info.forfattare); drawBook(''); refreshMarks(); return; }
    if (q('[data-dremove]')) { removeFromShelf(info.titel); drawBook(''); return; }
    if (q('[data-dlike]')) { getTips(`boken ${info.titel}${info.forfattare ? ' av ' + info.forfattare : ''}`); return; }
  }
});

function render() {
  renderTips(); renderShelf(); renderUpcoming();
  if ($('profile').dataset.built) renderProfile();
  if (curTab === 'sok') renderSearchHome();
  if (lastRes?.typ === 'sok') renderResults();
  lazy();
}

/* ---------- inloggning ---------- */
const CLASSICS = [['Kallocain', 'Karin Boye'], ['Doktor Glas', 'Hjalmar Söderberg'], ['Röda rummet', 'August Strindberg'], ['Utvandrarna', 'Vilhelm Moberg'], ['Gösta Berlings saga', 'Selma Lagerlöf'], ['Hemsöborna', 'August Strindberg'], ['Aniara', 'Harry Martinson'], ['Pippi Långstrump', 'Astrid Lindgren']];
function renderLoginStage() {
  const spots = [[6, 9, -12, 92], [36, 3, 4, 108], [70, 11, 13, 90], [-4, 34, 8, 84], [24, 30, -5, 118], [58, 33, -10, 100], [86, 36, 9, 80], [44, 56, 6, 74]];
  $('loginStage').innerHTML = CLASSICS.map(([t, a], i) => { const [x, y, r, w] = spots[i]; return `<span class="cv" style="--x:${x}%;--y:${y}%;--r:${r}deg;--w:${w}px;--d:${4 + (i % 3)}s;animation-delay:${-i * .7}s,${i * .08}s">${phHtml(t, a)}</span>`; }).join('');
}
let resetMode = false;
$('lReset').addEventListener('click', () => {
  resetMode = !resetMode;
  $('pwRow').hidden = resetMode;
  $('lBtn').textContent = resetMode ? 'Skicka länk' : 'Logga in';
  $('lReset').textContent = resetMode ? 'Tillbaka' : 'Glömt lösenordet?';
  $('lMsg').textContent = '';
});
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('lEmail').value.trim(), password = $('lPw').value;
  $('lBtn').disabled = true; $('lMsg').className = 'status'; $('lMsg').textContent = '';
  try {
    if (resetMode) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) throw error;
      $('lMsg').textContent = 'Om kontot finns har vi skickat en länk för att välja nytt lösenord.';
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) { $('lMsg').className = 'status err'; $('lMsg').textContent = err.message === 'Invalid login credentials' ? 'Fel e-post eller lösenord.' : (err.message || 'Något gick fel.'); }
  $('lBtn').disabled = false;
});

function showApp(u) {
  const changed = u?.id !== user?.id;
  user = u;
  $('loginView').hidden = !!u; $('appView').hidden = !u;
  if (!u) { closeAll(); state = EMPTY(); lastRes = null; $('resBox').innerHTML = ''; $('profile').innerHTML = ''; delete $('profile').dataset.built; renderLoginStage(); return; }
  if (changed) { renderGenres(); loadProfile(); showTab(ls.get('bt-tab', 'tips')); }
}
sb.auth.onAuthStateChange((event, session) => {
  showApp(session?.user || null);
  if (event === 'PASSWORD_RECOVERY') setTimeout(openPasswordSheet, 300);
});
sb.auth.getSession().then(({ data }) => showApp(data.session?.user || null));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
