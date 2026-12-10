// Boktipset – app.js (ES-modul, inget byggsteg)
import CONFIG from './config.js';

const WEB_VERSION = '1.4.0';
// Ändringslogg (nyast överst). Uppdatera vid varje ändring som märks för användaren.
const CHANGELOG = [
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
    'Tipsen kommer från Gemini (gratis). Lägg in din Gemini-nyckel under ⋯.',
    'Omslag och beskrivningar hämtas från Libris och Google Books.'
  ] }
];

const sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
const LIBRIS_URL = CONFIG.SUPABASE_URL + '/functions/v1/boktipset-libris';

/* ---------- hjälpare ---------- */
const PAL = ['#8c1c13', '#1f3fbf', '#c98a0b', '#0f7c74', '#1d1f24', '#5b2a86', '#b4462b', '#2e6b3a'];
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const col = s => PAL[hash(s) % PAL.length];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const safeUrl = u => typeof u === 'string' && /^https:\/\//.test(u) ? u : '';
const safeImg = u => safeUrl(u) || (typeof u === 'string' && /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : '');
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

function save() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(lsKey(), JSON.stringify(state)); } catch (e) { }
  if (!user || !loaded) return;
  $('saveStatus').textContent = 'Sparar…';
  saveTimer = setTimeout(async () => {
    const { error } = await sb.from('bt_profiles').upsert({ user_id: user.id, data: state, updated_at: new Date().toISOString() });
    $('saveStatus').textContent = error ? 'Kunde inte spara just nu (sparat i telefonen)' : 'Sparat';
  }, 500);
}

async function loadProfile() {
  loaded = false;
  let local = null;
  try { local = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { }
  state = Object.assign(EMPTY(), local || {});
  render();
  const { data, error } = await sb.from('bt_profiles').select('data').eq('user_id', user.id).maybeSingle();
  if (error) { $('saveStatus').textContent = 'Kunde inte läsa från servern, visar det som finns i telefonen'; loaded = true; return; }
  const r = Object.assign(EMPTY(), data?.data || {});
  if (local) {
    // Slå ihop: servern är grunden, lägg till sådant som bara finns lokalt (t.ex. ändrat utan nät)
    const titles = new Set(r.books.map(b => norm(b.title)));
    r.books.push(...local.books.filter(b => !titles.has(norm(b.title))));
    r.authors = [...new Set([...r.authors, ...(local.authors || [])])];
    r.feedback = Object.assign({}, local.feedback, r.feedback);
    if (!r.geminiKey && local.geminiKey) r.geminiKey = local.geminiKey;
  }
  for (const k of Object.keys(r.covers || {})) if (!r.covers[k]) delete r.covers[k]; // försök igen med omslag som saknades
  state = r; loaded = true; render();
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

/* ---------- omslag (Google Books via Libris-funktionen, sparas i profilen) ---------- */
const ckey = (t, a) => norm(t) + '|' + norm(a);
function coverHtml(t, a) {
  const k = ckey(t, a), u = safeUrl(state.covers?.[k]);
  if (!(k in (state.covers || {}))) queueCover(t, a);
  return `<span class="cv" data-ck="${esc(k)}">${u ? `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(u)}">` : phHtml(t, a)}</span>`;
}
const phHtml = (t, a) => `<span class="ph" style="background-color:${col(t + a)}"><b>${esc(t)}</b><i>${esc(String(a || '').split(' ').slice(-1)[0])}</i></span>`;
const cq = [], cpending = new Set(); let cactive = 0;
function queueCover(t, a) {
  const k = ckey(t, a); if (cpending.has(k)) return;
  cpending.add(k); cq.push({ t, a, k }); pumpCovers();
}
function pumpCovers() {
  while (cactive < 2 && cq.length) {
    const { t, a, k } = cq.shift(); cactive++;
    libris('bok_detaljer', { titel: String(t), forfattare: String(a || ''), bilddata: false })
      .then(p => safeUrl(p?.omslag_url) || '').catch(() => null)
      .then(u => {
        cactive--;
        if (u !== null) {
          state.covers = state.covers || {}; state.covers[k] = u;
          if (u) document.querySelectorAll(`.cv[data-ck="${CSS.escape(k)}"]`).forEach(el => {
            const img = document.createElement('img');
            Object.assign(img, { alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', src: u });
            img.onload = () => el.replaceChildren(img);
          });
          clearTimeout(coverSave); coverSave = setTimeout(save, 3000);
        }
        pumpCovers();
      });
  }
}
let coverSave = null;

/* ---------- flikar ---------- */
const TABS = { tips: 'Tips', hylla: 'Hyllan', sok: 'Sök', profil: 'Profil' };
function showTab(name) {
  if (!TABS[name]) name = 'tips';
  for (const k of Object.keys(TABS)) $('view-' + k).hidden = k !== name;
  document.querySelectorAll('.tabbar [data-tab]').forEach(b => { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('viewTitle').textContent = TABS[name];
  if (name === 'profil') renderSettings();
  try { localStorage.setItem('bt-tab', name); } catch (e) { }
  window.scrollTo(0, 0);
}
// Android-appens bakåtknapp: stäng öppen ruta, annars tillbaka till Tips. Returnerar true om något hanterades.
window.__back = () => {
  for (const id of ['bokDlg', 'menuDlg']) { const d = $(id); if (d && d.open) { d.close(); return true; } }
  const cur = localStorage.getItem('bt-tab') || 'tips';
  if (!$('appView') || $('appView').hidden) return false;
  if (cur !== 'tips') { showTab('tips'); return true; }
  return false;
};
document.querySelector('.tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

/* ---------- hylla och smak ---------- */
function renderShelf() {
  const items = state.books.map(b => {
    const h = 170 + hash(b.title) % 40, w = 34 + Math.min(26, b.title.length * 1.2);
    return `<button class="spine${b.id === lastNew ? ' new' : ''}" data-shelf="${esc(b.id)}" title="${esc(b.title)}${b.author ? ' av ' + esc(b.author) : ''}" style="height:${h}px;width:${w}px;background:${col(b.title + b.author)}">${esc(b.title.length > 28 ? b.title.slice(0, 27) + '…' : b.title)}${b.author ? `<small>${esc(b.author.split(' ').slice(-1)[0])}</small>` : ''}</button>`;
  });
  const ghosts = Math.max(0, 8 - state.books.length);
  for (let i = 0; i < ghosts; i++) {
    items.push(`<div class="spine ghost${i === ghosts - 1 ? ' lean' : ''}" style="height:${150 + ((i * 37) % 50)}px;width:${36 + (i * 7) % 18}px">${i === 0 && !state.books.length ? 'Din första bok' : ''}</div>`);
  }
  $('spines').innerHTML = items.join('');
  const n = state.books.length;
  $('count').textContent = n ? `${n} ${n === 1 ? 'bok' : 'böcker'} på hyllan` : 'Hyllan är tom än så länge';
}
function renderTaste() {
  $('books').innerHTML = [...state.books].reverse().map(b => `<li>${coverHtml(b.title, b.author)}<div><button class="stitle" data-shelf="${esc(b.id)}"><b>${esc(b.title)}</b></button>${b.author ? `<div class="meta"><button class="alink" data-author="${esc(b.author)}">${esc(b.author)}</button></div>` : ''}${b.why ? `<em>${esc(b.why)}</em>` : ''}</div><button class="x" aria-label="Ta bort ${esc(b.title)}" data-rm="${esc(b.id)}">×</button></li>`).join('');
  $('authors').innerHTML = state.authors.map((a, i) => `<span class="chip"><button class="alink" data-author="${esc(a)}">${esc(a)}</button><button class="x" aria-label="Ta bort ${esc(a)}" data-ra="${i}">×</button></span>`).join('');
  if (document.activeElement !== $('style')) $('style').value = state.style || '';
}
const FB = [['gillar', 'Låter bra'], ['last', 'Redan läst'], ['nej', 'Inte för mig']];
function renderTips() {
  const t = $('tips');
  if (!state.tips.length) {
    t.innerHTML = `<div class="empty">${state.books.length || state.authors.length || state.style ? 'Klart att köra. Tryck på <b>Ge mig tips</b> så analyseras din smak och du får förslag.' : 'Lägg till några böcker du gillat, en favoritförfattare eller beskriv stilen du gillar. Sen trycker du på <b>Ge mig tips</b>.'}</div>`;
    return;
  }
  t.innerHTML = (state.analysis ? `<p class="analysis">${esc(state.analysis)}</p>` : '') + state.tips.map((r, i) => {
    const key = (r.titel + '|' + r.forfattare).toLowerCase(), f = state.feedback[key]?.v;
    return `<article class="tip">${coverHtml(r.titel, r.forfattare)}<div><h3><button class="stitle" data-tipbok="${i}">${esc(r.titel)}</button></h3><div class="by"><button class="alink" data-author="${esc(r.forfattare)}">${esc(r.forfattare)}</button>${r.ar ? ' · ' + esc(r.ar) : ''}</div><p>${esc(r.varfor)}</p>${r.stil ? `<div class="style">Stil: ${esc(r.stil)}</div>` : ''}<div class="fb">${FB.map(([v, l]) => `<button data-fb="${i}" data-v="${v}" class="${f === v ? 'on' : ''}">${l}</button>`).join('')}</div></div></article>`;
  }).join('');
}
function render() { renderShelf(); renderTaste(); renderTips(); }
const inShelf = t => state.books.some(b => norm(b.title) === norm(t));
function addToShelf(title, author) {
  if (inShelf(title)) return;
  const nb = { id: newId(), title: String(title), author: String(author || ''), why: '' };
  state.books.push(nb); lastNew = nb.id; render(); save();
}

$('bookForm').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('bTitle').value.trim(); if (!title) return;
  const b = { id: newId(), title, author: $('bAuthor').value.trim(), why: $('bWhy').value.trim() };
  state.books.push(b); lastNew = b.id;
  e.target.reset(); $('bTitle').focus(); render(); save();
});
$('authorForm').addEventListener('submit', e => {
  e.preventDefault(); const a = $('aIn').value.trim();
  if (a && !state.authors.includes(a)) { state.authors.push(a); render(); save(); }
  $('aIn').value = '';
});
$('style').addEventListener('input', e => { state.style = e.target.value; save(); });
document.addEventListener('click', e => {
  if (e.target.closest('dialog')) return;
  const au = e.target.closest('[data-author]');
  if (au && au.dataset.author) { showAuthor(au.dataset.author); return; }
  const sh = e.target.closest('[data-shelf]');
  if (sh) { const b = state.books.find(x => x.id === sh.dataset.shelf); if (b) openBook({ titel: b.title, forfattare: b.author }); return; }
  const tb = e.target.closest('[data-tipbok]');
  if (tb) { const r = state.tips[+tb.dataset.tipbok]; if (r) openBook({ titel: r.titel, forfattare: r.forfattare, ar: r.ar, om: r.varfor }); return; }
  const rm = e.target.closest('[data-rm]'), ra = e.target.closest('[data-ra]'), fb = e.target.closest('[data-fb]');
  if (rm) { state.books = state.books.filter(b => b.id !== rm.dataset.rm); render(); save(); }
  if (ra) { state.authors.splice(+ra.dataset.ra, 1); render(); save(); }
  if (fb) {
    const r = state.tips[+fb.dataset.fb], key = (r.titel + '|' + r.forfattare).toLowerCase(), v = fb.dataset.v;
    if (state.feedback[key]?.v === v) delete state.feedback[key]; else state.feedback[key] = { t: r.titel, a: r.forfattare, v };
    if (v === 'last' && state.feedback[key]) addToShelf(r.titel, r.forfattare);
    render(); save();
  }
});

/* ---------- sökresultat och författarsida ---------- */
let lastRes = null, afilter = '', aview = 'ar';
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

function openResults(html) {
  showTab('sok'); $('resBox').innerHTML = html;
}
function remember(q) { state.recent = [q, ...(state.recent || []).filter(x => norm(x) !== norm(q))].slice(0, 8); save(); }

async function showAuthor(namn) {
  namn = String(namn || '').trim(); if (!namn) return;
  hideSugg(); remember(namn); $('q').value = namn;
  openResults(`<p class="status">Hämtar alla böcker av ${esc(namn)} från Libris…</p>`);
  let lb = null, err = '';
  try { lb = await libris('forfattare_bibliografi', { namn }); } catch (e) { err = e.message; }
  afilter = '';
  if (lb && lb.bocker?.length) {
    lastRes = { typ: 'forfattare', namn, rubrik: namn, beskrivning: '', src: 'libris', bocker: lb.bocker.map(b => fromLibris(b, namn)) };
    renderResults(); enrich(lastRes);
    return;
  }
  // Sista utväg: Gemini
  if (!state.geminiKey) { openResults(`<div class="reshead"><h2>${esc(namn)}</h2><button class="x" data-close="1" aria-label="Stäng">×</button></div><p class="status">${err ? 'Libris svarar inte just nu.' : 'Libris hittade inga böcker av ' + esc(namn) + '. Kontrollera stavningen.'}</p>`); return; }
  openResults(`<p class="status">Libris hittade inget. Frågar Gemini…</p>`);
  try {
    const res = await gemini(`Du är en kunnig bibliotekarie. Personen vill se alla böcker av författaren "${namn.replace(/"/g, "'")}" (stavfel kan förekomma). Lista författarskapet: verkliga, utgivna böcker i utgivningsordning, äldst först, upp till 80 titlar, utan omtryck och samlingsvolymer. Hitta aldrig på böcker. Känner du inte igen författaren, säg det i beskrivningen och lämna listan tom. Ge svenska titlar när boken finns på svenska. Svara på svenska, ENDAST med JSON: {"namn":"fullständigt namn","beskrivning":"2-3 meningar om författaren","bocker":[{"titel":"","ar":"","sort":"","serie":"","del":"","om":"max 15 ord"}]}`);
    const n = String(res?.namn || namn);
    const bocker = (Array.isArray(res?.bocker) ? res.bocker : []).filter(b => b && b.titel).map(b => ({ titel: String(b.titel), forfattare: n, ar: String(b.ar || ''), sort: String(b.sort || ''), serie: String(b.serie || ''), serie_del: parseInt(b.del) || null, om: String(b.om || '') })).sort((a, b) => (parseInt(a.ar) || 9999) - (parseInt(b.ar) || 9999));
    lastRes = { typ: 'forfattare', namn: n, rubrik: n, beskrivning: String(res?.beskrivning || ''), src: 'gemini', bocker };
    renderResults();
  } catch (e) { openResults(`<p class="status err">${esc(e.message)}</p>`); }
}

async function enrich(r) {
  // Libris ger titlar, år och ofta serie. Gemini fyller bara i det som saknas (typ, kort om boken, serie).
  if (!state.geminiKey) return;
  try {
    const res = await gemini(`Du är en kunnig bibliotekarie. Här är ${r.namn}s böcker enligt Libris (svenska nationalkatalogen):\n${r.bocker.map(b => `- ${b.titel}${b.ar ? ' (' + b.ar + ')' : ''}${b.serie ? ' [serie enligt Libris: ' + b.serie + ']' : ''}`).join('\n')}\n\nGe för varje titel: seriens namn (utan delnummer) och delnummer om den ingår i en serie, typ av bok, och max 15 ord om boken. Lämna fälten tomma för böcker du inte känner till, hitta inte på. Skriv också 2-3 meningar om författaren och hur hen skriver. Svara på svenska, ENDAST med JSON: {"beskrivning":"","bocker":[{"titel":"exakt som ovan","serie":"","del":"","sort":"roman|novellsamling|diktsamling|barnbok|fackbok|annat","om":""}]}`);
    if (lastRes !== r) return;
    if (res?.beskrivning) r.beskrivning = String(res.beskrivning);
    mergeInfo(r.bocker, res?.bocker);
  } catch (e) { r.extraMsg = e.code === 'no_key' ? '' : 'Kunde inte komplettera med Gemini: ' + e.message; }
  if (lastRes === r) renderResults();
}

async function runSearch(q) {
  q = String(q || '').trim(); if (!q) return;
  hideSugg(); remember(q);
  openResults('<p class="status">Söker i Libris…</p>');
  $('qBtn').disabled = true;
  try {
    const res = await libris('sok_bok', { fraga: q });
    const hits = (res?.traffar || []).map(h => ({ titel: String(h.titel || ''), forfattare: personName(h.forfattare), ar: String(h.ar || ''), id: h.id || null, isbn: h.isbn ? [String(h.isbn)] : [] })).filter(h => h.titel);
    // Är sökningen ett författarnamn? Då går vi direkt till författarsidan.
    const toks = norm(q).split(/\s+/).filter(Boolean);
    const cnt = new Map();
    hits.forEach(h => { if (h.forfattare && toks.every(t => norm(h.forfattare).includes(t))) cnt.set(h.forfattare, (cnt.get(h.forfattare) || 0) + 1); });
    const authors = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    if (authors.length && toks.length >= 2 && cnt.get(authors[0]) >= 2) { $('qBtn').disabled = false; showAuthor(authors[0]); return; }
    const seen = new Set();
    const list = hits.filter(h => { const k = norm(h.titel) + '|' + norm(h.forfattare); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 30);
    lastRes = { typ: 'sok', rubrik: q, beskrivning: list.length ? '' : 'Libris hittade inga böcker. Prova med författarens namn eller en annan stavning.', authors: authors.slice(0, 3), bocker: list };
    renderResults();
  } catch (e) { openResults(`<p class="status err">Sökningen misslyckades: ${esc(e.message)}</p>`); }
  finally { $('qBtn').disabled = false; }
}

function renderAuthorList() {
  const r = lastRes, q = norm(afilter.trim());
  const rows = r.bocker.map((b, i) => ({ b, i })).filter(({ b }) => !q || norm(b.titel + ' ' + b.serie + ' ' + b.om + ' ' + b.ar).includes(q));
  const ol = $('alist'); if (!ol) return;
  $('acount').textContent = q ? `${rows.length} av ${r.bocker.length} böcker` : `${r.bocker.length} ${r.bocker.length === 1 ? 'bok' : 'böcker'}`;
  if (aview === 'serie' && rows.length) {
    const groups = new Map();
    rows.forEach(x => { const k = x.b.serie ? skey(x.b.serie) : ''; if (!groups.has(k)) groups.set(k, { namn: k ? x.b.serie : 'Fristående böcker', rows: [] }); groups.get(k).rows.push(x); });
    const yr = x => parseInt(x.b.ar) || 9999;
    const list = [...groups.entries()].sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || yr(a[1].rows[0]) - yr(b[1].rows[0]));
    ol.innerHTML = list.map(([k, g]) => {
      g.rows.sort((a, b) => (a.b.serie_del || 99) - (b.b.serie_del || 99) || yr(a) - yr(b));
      return `<li class="sghead"><h3 class="sgroup">${esc(g.namn)} <span>· ${g.rows.length} ${g.rows.length === 1 ? 'bok' : 'böcker'}</span></h3></li>` + g.rows.map((x, n) => aRow(x, k ? (x.b.serie_del || n + 1) : 0)).join('');
    }).join('');
    return;
  }
  ol.innerHTML = rows.length ? rows.map(x => aRow(x, 0)).join('') : '<li><span></span><div class="meta">Inga titlar matchar.</div></li>';
}
function aRow({ b, i }, del) {
  const meta = (del ? [b.kommande ? 'Kommande' : '', `Del ${del}`, b.sort, b.med ? 'med ' + b.med : ''] : [b.kommande ? 'Kommande' : '', b.sort, b.serie ? b.serie + (b.serie_del ? ' del ' + b.serie_del : '') : '', b.med ? 'med ' + b.med : '']).filter(Boolean);
  return `<li><span class="yr">${esc(b.ar)}</span><div><button class="stitle" data-bok="${i}"><b>${esc(b.titel)}</b></button>${meta.length ? `<div class="meta">${meta.map(esc).join(' · ')}</div>` : ''}${b.om ? `<div>${esc(b.om)}</div>` : ''}</div><div class="acts"><button data-addbook="${i}" class="${inShelf(b.titel) ? 'done' : ''}">${inShelf(b.titel) ? 'På hyllan ✓' : 'Lägg på hyllan'}</button><button data-like="${i}">Liknande</button></div></li>`;
}
function renderResults() {
  const box = $('resBox'), r = lastRes; if (!r) return;
  if ($('view-sok').hidden) showTab('sok');
  const head = `<div class="reshead"><div><h2>${esc(r.rubrik)}</h2>${r.beskrivning ? `<p>${esc(r.beskrivning)}</p>` : ''}</div><div class="actions" style="margin:0">${r.typ === 'forfattare' ? `<button data-addauth="1">${state.authors.includes(r.namn) ? 'Favoritförfattare ✓' : 'Lägg till som favorit'}</button><button data-like="-1">Tips som liknar</button>` : ''}${(r.authors || []).map(a => `<button class="pri" data-author="${esc(a)}">Alla böcker av ${esc(a)}</button>`).join('')}<button class="x" aria-label="Stäng sökresultat" data-close="1">×</button></div></div>`;
  if (r.typ === 'forfattare') {
    const fe = document.activeElement && document.activeElement.id === 'afq';
    box.innerHTML = head + (r.bocker.length ? `<div class="afilter"><input id="afq" type="search" aria-label="Filtrera böcker" placeholder="Filtrera, t.ex. titel eller serie" value="${esc(afilter)}">${r.bocker.some(b => b.serie) ? `<div class="vtoggle" role="group" aria-label="Visa böckerna"><button data-view="ar" aria-pressed="${aview !== 'serie'}">Utgivningsordning</button><button data-view="serie" aria-pressed="${aview === 'serie'}">Per serie</button></div>` : ''}<span class="count" id="acount"></span></div><div class="status">${esc(r.extraMsg || '')}</div><ol class="alist" id="alist"></ol>` : '') + `<p class="note">${r.src === 'libris' ? 'Titlar, år och serier kommer från Libris (Kungliga biblioteket), i utgivningsordning.' + (state.geminiKey ? ' Typ och korta beskrivningar kompletteras av Gemini.' : '') : 'Libris hittade inget, så listan kommer från Gemini. Enstaka titlar kan saknas eller ha fel år.'}</p>`;
    renderAuthorList();
    if (fe) { const i = $('afq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    return;
  }
  box.innerHTML = head + `<ol class="alist">${r.bocker.map((b, i) => `<li><span class="yr">${esc(b.ar)}</span><div><button class="stitle" data-bok="${i}"><b>${esc(b.titel)}</b></button>${b.forfattare ? `<div class="meta"><button class="alink" data-author="${esc(b.forfattare)}">${esc(b.forfattare)}</button></div>` : ''}</div><div class="acts"><button data-addbook="${i}" class="${inShelf(b.titel) ? 'done' : ''}">${inShelf(b.titel) ? 'På hyllan ✓' : 'Lägg på hyllan'}</button><button data-like="${i}">Liknande</button></div></li>`).join('')}</ol><p class="note">Träffar från Libris (Kungliga biblioteket).</p>`;
}
$('resBox').addEventListener('input', e => { if (e.target.id === 'afq') { afilter = e.target.value; renderAuthorList(); } });
$('resBox').addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { $('resBox').innerHTML = ''; lastRes = null; $('q').value = ''; return; }
  const r = lastRes; if (!r) return;
  const vw = e.target.closest('[data-view]'); if (vw) { aview = vw.dataset.view; renderResults(); return; }
  const bk = e.target.closest('[data-bok]'); if (bk) { const b = r.bocker[+bk.dataset.bok]; if (b) openBook(b); return; }
  if (e.target.closest('[data-addauth]') && !state.authors.includes(r.namn)) { state.authors.push(r.namn); render(); save(); renderResults(); return; }
  const ab = e.target.closest('[data-addbook]');
  if (ab) { const b = r.bocker[+ab.dataset.addbook]; addToShelf(b.titel, b.forfattare); ab.classList.add('done'); ab.textContent = 'På hyllan ✓'; return; }
  const lk = e.target.closest('[data-like]');
  if (lk) { const i = +lk.dataset.like; getTips(i < 0 ? 'författaren ' + r.namn : `boken ${r.bocker[i].titel}${r.bocker[i].forfattare ? ' av ' + r.bocker[i].forfattare : ''}`); }
});

/* ---------- bokdetaljer ---------- */
let curBook = null, bokSeq = 0;
const drow = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
function drawBook(status) {
  const info = curBook; if (!info) return;
  const img = safeImg(info.omslag_stor) || safeImg(info.omslag_url);
  const cov = img ? `<img class="cover" alt="Omslag: ${esc(info.titel)}" src="${esc(img)}" referrerpolicy="no-referrer">` : '';
  const desc = info.beskrivning ? `<p class="desc">${esc(info.beskrivning)}</p><p class="note" style="margin-top:0">Beskrivning från ${esc(info.beskrivning_kalla || 'Libris')}.</p>`
    : info.gemini ? `<p class="desc">${esc(info.gemini)}</p><p class="note" style="margin-top:0">Beskrivning från Gemini (hittades inte i Libris eller Google Books).</p>`
    : info.om ? `<p class="desc">${esc(info.om)}</p>` : '';
  $('bokBody').innerHTML = `<div class="reshead"><div class="bhead">${cov}<div><h2 id="bokH">${esc(info.titel)}</h2>${info.undertitel ? `<div class="by">${esc(info.undertitel)}</div>` : ''}<div class="by">${esc(info.forfattare || '')}${info.ar ? ' · ' + esc(info.ar) : ''}${info.kommande ? ' · kommande' : ''}</div></div></div><button class="x" data-dclose="1" aria-label="Stäng">×</button></div><dl>${drow('Serie', info.serie ? info.serie + (info.serie_del ? ', del ' + info.serie_del : '') : '')}${drow('Förlag', info.forlag)}${drow('Sidor', info.sidor)}${drow('Typ', info.sort)}${drow('Genre', (Array.isArray(info.kategorier) ? info.kategorier : []).join(', '))}${drow('Betyg', info.betyg ? `${info.betyg} av 5${info.antal_betyg ? ' (' + info.antal_betyg + ' betyg på Google Books)' : ''}` : '')}${drow('Medförfattare', info.med)}${drow('ISBN', (info.isbn || []).slice(0, 3).join(', '))}</dl>${desc}${status ? `<p class="status">${esc(status)}</p>` : ''}<div class="actions"><button data-dadd="1" class="${inShelf(info.titel) ? 'done' : ''}">${inShelf(info.titel) ? 'På hyllan ✓' : 'Lägg på hyllan'}</button><button data-dlike="1">Liknande böcker</button>${info.forfattare ? `<button data-dauthor="1">Alla böcker av ${esc(info.forfattare)}</button>` : ''}${safeUrl(info.libris) ? `<a href="${esc(info.libris)}" target="_blank" rel="noopener">Visa i Libris</a>` : ''}${safeUrl(info.google) ? `<a href="${esc(info.google)}" target="_blank" rel="noopener">Google Books</a>` : ''}</div>`;
}
async function openBook(b) {
  const seq = ++bokSeq, d = $('bokDlg');
  curBook = { ...b }; const info = curBook;
  drawBook('Hämtar information från Google Books…');
  if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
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
      if (p.omslag_url) { state.covers = state.covers || {}; state.covers[ckey(info.titel, info.forfattare)] = p.omslag_url; }
    }
  } catch (e) { }
  if (seq !== bokSeq) return;
  if (info.beskrivning || !state.geminiKey) { drawBook(''); return; }
  drawBook('Ingen beskrivning i Libris eller Google Books. Frågar Gemini…');
  try {
    const res = await gemini(`Beskriv boken "${String(info.titel).replace(/"/g, "'")}" av ${info.forfattare || 'okänd författare'}${info.ar ? ' (' + info.ar + ')' : ''}. Skriv 3-5 meningar på svenska om vad boken handlar om (utan att avslöja slutet) och hur den är skriven. Om du inte känner till boken, säg det kort och hitta inte på. Svara ENDAST med JSON: {"beskrivning":""}`);
    if (seq === bokSeq) info.gemini = String(res?.beskrivning || '');
  } catch (e) { }
  if (seq === bokSeq) drawBook('');
}
$('bokDlg').addEventListener('click', e => {
  const d = $('bokDlg'), info = curBook;
  if (e.target === d || e.target.closest('[data-dclose]')) { d.close(); return; }
  if (!info) return;
  if (e.target.closest('[data-dadd]')) { addToShelf(info.titel, info.forfattare); if (lastRes) renderResults(); drawBook(''); return; }
  if (e.target.closest('[data-dlike]')) { d.close(); getTips(`boken ${info.titel}${info.forfattare ? ' av ' + info.forfattare : ''}`); return; }
  if (e.target.closest('[data-dauthor]')) { d.close(); showAuthor(info.forfattare); }
});

/* ---------- tips ---------- */
async function getTips(focus = '') {
  const st = $('tipStatus'); st.className = 'status';
  showTab('tips');
  if (!focus && !state.books.length && !state.authors.length && !state.style.trim()) { st.textContent = 'Lägg till minst en bok, en författare eller en stilbeskrivning först.'; return; }
  const fbList = Object.values(state.feedback);
  const prompt = `Du är en kunnig, beläst bokhandlare. Ge bokrekommendationer på svenska.

Böcker personen gillat (titel, författare, varför):
${state.books.map(b => `- ${b.title}${b.author ? ' av ' + b.author : ''}${b.why ? ' (gillade: ' + b.why + ')' : ''}`).join('\n') || '- (inga)'}

Favoritförfattare: ${state.authors.join(', ') || '(inga)'}
Önskad skrivstil: ${state.style.trim() || '(ej angiven)'}
Avgränsning: ${$('genre').value || 'ingen'}${focus ? `\nVIKTIGT: den här gången ska förslagen främst likna ${focus} (i stil och känsla), men utan att föreslå böcker av samma författare mer än en gång.` : ''}
Tidigare förslag som personen gillade: ${fbList.filter(f => f.v === 'gillar').map(f => f.t + ' av ' + f.a).join('; ') || 'inga'}
Tidigare förslag som personen INTE ville ha: ${fbList.filter(f => f.v === 'nej').map(f => f.t + ' av ' + f.a).join('; ') || 'inga'}
Redan lästa: ${fbList.filter(f => f.v === 'last').map(f => f.t).join('; ') || 'inga'}

Gör så här: analysera först vad som förenar smaken, särskilt HUR böckerna är skrivna (prosa, berättarperspektiv, tempo, ton, struktur), inte bara tema. Föreslå sedan 10 verkliga, utgivna böcker som personen inte redan nämnt eller avfärdat. Max tre av favoritförfattarna själva; blanda gärna kända och mindre kända. Hitta inte på böcker. Om boken finns på svenska, ge den svenska titeln.

Svara ENDAST med JSON: {"analys":"2-3 meningar om personens smak och stil","forslag":[{"titel":"","forfattare":"","ar":"utgivningsår","varfor":"1-2 meningar som kopplar till personens böcker","stil":"kort om hur boken är skriven"}]}`;
  $('go').disabled = true; st.textContent = focus ? `Letar böcker som liknar ${focus}…` : 'Läser din hylla…';
  try {
    const res = await gemini(prompt);
    if (!res || !Array.isArray(res.forslag)) throw new Error('Oväntat svar från Gemini');
    state.tips = res.forslag.filter(r => r && r.titel).slice(0, 12).map(r => ({ titel: String(r.titel), forfattare: String(r.forfattare || ''), ar: String(r.ar || ''), varfor: String(r.varfor || ''), stil: String(r.stil || '') }));
    state.analysis = String(res.analys || '');
    st.textContent = ''; render(); save();
  } catch (e) {
    st.className = 'status err'; st.textContent = e.message || 'Något gick fel';
  } finally { $('go').disabled = false; }
}
$('go').addEventListener('click', () => getTips());

/* ---------- sökförslag (lokalt + Libris) ---------- */
let sIdx = -1, sItems = [], sTimer = null, sSeq = 0, sLoading = false, remote = [], remoteQ = '';
const SK = { forfattare: 'Författare', bok: 'Bok', senaste: 'Senaste sökning' };
function hideSugg() { clearTimeout(sTimer); sSeq++; sLoading = false; $('sugg').hidden = true; $('q').setAttribute('aria-expanded', 'false'); sIdx = -1; }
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
  if (!sItems.length && !sLoading) { $('sugg').hidden = true; return; }
  ul.innerHTML = sItems.map((s, i) => `<li role="option" id="sg${i}" data-sg="${i}" aria-selected="${i === sIdx}"><span><b>${esc(s.namn)}</b>${s.typ === 'bok' && s.forfattare ? ` <span class="s">av ${esc(s.forfattare)}</span>` : ''}</span><span class="k">${SK[s.typ] || ''}</span></li>`).join('') + (sLoading ? '<li class="load" aria-hidden="true">Letar i Libris…</li>' : '');
  ul.hidden = false; $('q').setAttribute('aria-expanded', 'true');
  if (sIdx >= 0) $('q').setAttribute('aria-activedescendant', 'sg' + sIdx); else $('q').removeAttribute('aria-activedescendant');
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
  if (!s) return; hideSugg();
  if (s.typ === 'forfattare') showAuthor(s.namn);
  else if (s.typ === 'bok') { $('q').value = s.namn; openBook({ titel: s.namn, forfattare: s.forfattare }); }
  else runSearch(s.namn);
}
$('q').addEventListener('input', e => {
  const q = e.target.value.trim(); clearTimeout(sTimer); sIdx = -1;
  if (q.length < 2) { hideSugg(); return; }
  sSeq++; sLoading = false; showSugg(q);
  if (q.length >= 3) sTimer = setTimeout(() => fetchRemote(q), 450);
});
$('q').addEventListener('keydown', e => {
  const open = !$('sugg').hidden && sItems.length;
  if (e.key === 'ArrowDown' && open) { e.preventDefault(); sIdx = (sIdx + 1) % sItems.length; showSugg($('q').value.trim()); }
  else if (e.key === 'ArrowUp' && open) { e.preventDefault(); sIdx = sIdx <= 0 ? sItems.length - 1 : sIdx - 1; showSugg($('q').value.trim()); }
  else if (e.key === 'Enter' && open && sIdx >= 0) { e.preventDefault(); pickSugg(sItems[sIdx]); }
  else if (e.key === 'Escape') hideSugg();
});
$('q').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('q')) hideSugg(); }, 150));
$('sugg').addEventListener('mousedown', e => { const li = e.target.closest('[data-sg]'); if (li) { e.preventDefault(); pickSugg(sItems[+li.dataset.sg]); } });
$('searchForm').addEventListener('submit', e => { e.preventDefault(); hideSugg(); runSearch($('q').value); });

/* ---------- profil: nyckel, ändringslogg, utloggning ---------- */
function renderSettings() {
  $('settings').innerHTML = `<h2>Inställningar</h2>
  <p class="hint" style="margin-top:4px">Inloggad som ${esc(user?.email || '')}</p>
  <label for="gKey">Gemini API-nyckel (gratis, ger boktipsen)</label>
  <input id="gKey" autocomplete="off" spellcheck="false" placeholder="AIza…" value="${esc(state.geminiKey || '')}">
  <p class="hint" style="margin-top:6px">Samma nyckel som i Skivbacken fungerar. Ny nyckel skapar du på <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>. Den sparas på ditt konto.</p>
  <div class="actions"><button class="pri" data-msave="1">Spara nyckel</button><button data-logout="1">Logga ut</button></div>
  <div class="status" id="setMsg"></div>
  <details class="cl" style="margin-top:20px"><summary style="cursor:pointer;font-weight:600">Vad är nytt</summary>${CHANGELOG.map(c => `<h3>${esc(c.v)} · ${esc(c.d)} · ${esc(c.t)}</h3><ul>${c.p.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}</details>
  <p class="note">Boktipset ${WEB_VERSION}</p>`;
}
$('settings').addEventListener('click', async e => {
  if (e.target.closest('[data-msave]')) { state.geminiKey = $('gKey').value.trim(); save(); $('setMsg').textContent = state.geminiKey ? 'Nyckeln är sparad.' : 'Nyckeln är borttagen.'; return; }
  if (e.target.closest('[data-logout]')) { await sb.auth.signOut(); }
});
function openPasswordDialog() {
  $('menuBody').innerHTML = `<div class="reshead"><h2>Välj nytt lösenord</h2><button class="x" data-mclose="1" aria-label="Stäng">×</button></div><input id="newPw" type="password" autocomplete="new-password" style="margin-top:12px"><div class="actions"><button class="pri" data-newpw="1">Spara lösenord</button></div><div class="status" id="pwMsg"></div>`;
  const d = $('menuDlg'); if (!d.open) d.showModal();
}
$('menuDlg').addEventListener('click', async e => {
  const d = $('menuDlg');
  if (e.target === d || e.target.closest('[data-mclose]')) { d.close(); return; }
  if (e.target.closest('[data-newpw]')) {
    const pw = $('newPw').value;
    if (pw.length < 6) { $('pwMsg').textContent = 'Minst 6 tecken.'; return; }
    const { error } = await sb.auth.updateUser({ password: pw });
    $('pwMsg').textContent = error ? error.message : 'Lösenordet är bytt. Det gäller även i PT-kingen.';
  }
});

/* ---------- inloggning ---------- */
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
  if (u && changed) loadProfile();
  if (!u) { state = EMPTY(); lastRes = null; $('resBox').innerHTML = ''; }
  if (u && changed) { let t = 'tips'; try { t = localStorage.getItem('bt-tab') || 'tips'; } catch (e) { } showTab(t); }
}
sb.auth.onAuthStateChange((event, session) => {
  showApp(session?.user || null);
  if (event === 'PASSWORD_RECOVERY') openPasswordDialog();
});
sb.auth.getSession().then(({ data }) => showApp(data.session?.user || null));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
