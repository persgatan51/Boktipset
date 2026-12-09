// Boktipset Libris MCP-connector (stateless Streamable HTTP, JSON-svar)
const LIBRIS = "https://libris.kb.se/xsearch";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS,DELETE",
};

type Rec = Record<string, unknown>;
const arr = (v: unknown): string[] =>
  v == null ? [] : (Array.isArray(v) ? v : [v]).map((x) => String(x));

async function librisAll(query: string, max = 1000): Promise<Rec[]> {
  const out: Rec[] = [];
  let start = 1;
  while (start <= max) {
    const u = `${LIBRIS}?query=${encodeURIComponent(query)}&format=json&format_level=full&n=200&start=${start}`;
    const r = await fetch(u, { headers: { "User-Agent": "Boktipset/1.0" } });
    if (!r.ok) throw new Error(`Libris svarade ${r.status}`);
    const j = await r.json();
    const x = j.xsearch ?? {};
    const list: Rec[] = x.list ?? [];
    out.push(...list);
    const total = Number(x.records ?? 0);
    if (list.length === 0 || start + list.length > total) break;
    start += list.length;
  }
  return out;
}

const norm = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/^signerad\s+/, "").replace(/\s*[:\/·(\[].*$/, "")
    .replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const cleanTitle = (s: string) =>
  s.replace(/^SIGNERAD\s+/i, "").replace(/\s*·\s*Del \d+$/i, "")
    .replace(/\s*:\s*(thriller|roman|kriminalroman|spänningsroman|deckare)\s*$/i, "")
    .replace(/\s*\/.*$/, "").trim();
const surnameKey = (namn: string) => {
  const parts = namn.trim().split(/\s+/);
  const last = parts[parts.length - 1];
  const first = parts.slice(0, -1).join(" ");
  return { last: last.toLowerCase(), first: first.toLowerCase() };
};

function isAuthor(rec: Rec, namn: string): boolean {
  const { last, first } = surnameKey(namn);
  const creators = arr(rec.creator).map((c) => c.toLowerCase());
  return creators.some((c) => c.includes(last) && (!first || c.includes(first.split(" ")[0])));
}

const TYPRANK: Record<string, number> = { "book": 0, "text": 1, "E-book": 2, "sound recording": 5, "software, multimedia": 6 };

function bibliografi(recs: Rec[], namn: string, inklOversattningar = false) {
  const nu = new Date().getFullYear();
  const { last } = surnameKey(namn);
  const verk = new Map<string, any>();
  let bortfiltrerade = 0;
  for (const r of recs) {
    if (!isAuthor(r, namn)) { bortfiltrerade++; continue; }
    const lang = arr(r.language)[0] ?? "";
    if (!inklOversattningar && lang && lang !== "swe") continue;
    const t = arr(r.title)[0] ?? "";
    if (!t) continue;
    const key = norm(t);
    const yr = parseInt(arr(r.date)[0] ?? "", 10);
    const ar = Number.isFinite(yr) ? yr : null;
    const typ = arr(r.type)[0] ?? "";
    let v = verk.get(key);
    if (!v) {
      v = { titel: cleanTitle(t), ar, utgavor: 0, format: new Set(), isbn: [], sprak: new Set(), med: new Set(), cands: [] };
      verk.set(key, v);
    }
    v.utgavor++;
    for (const c of arr(r.creator)) if (!c.toLowerCase().includes(last)) v.med.add(c.replace(/,\s*\d{4}-?\d*\s*$/, ""));
    if (typ) v.format.add(typ);
    const rk = (TYPRANK[typ] ?? 50) + (/btj|storstil|pocket|bokklubb|månadens/i.test(arr(r.publisher).join(" ")) ? 3 : 0) + (/^signerad/i.test(t) ? 2 : 0);
    const rid = String(r.identifier ?? "").split("/").pop();
    if (rid) v.cands.push({ id: rid, rk, ar: ar ?? 9999 });
    if (lang) v.sprak.add(lang);
    if (ar != null && (v.ar == null || ar < v.ar)) v.ar = ar;
    for (const i of arr(r.isbn)) {
      const isbn = i.replace(/[^0-9Xx]/g, "");
      if ((isbn.length === 13 || isbn.length === 10) && !v.isbn.includes(isbn)) v.isbn.push(isbn);
    }
    if (cleanTitle(t).length < v.titel.length) v.titel = cleanTitle(t);
  }
  const lista = [...verk.values()].map((v) => {
    const ids = v.cands.sort((a: any, b: any) => a.rk - b.rk || a.ar - b.ar).slice(0, 3).map((c: any) => c.id);
    return {
      titel: v.titel,
      ar: v.ar,
      kommande: v.ar != null && v.ar > nu,
      format: [...v.format],
      sprak: [...v.sprak],
      medforfattare: [...v.med],
      utgavor: v.utgavor,
      isbn: v.isbn.slice(0, 8),
      id: ids[0] ?? null,
      ids,
    };
  }).sort((a, b) => (a.ar ?? 9999) - (b.ar ?? 9999) || a.titel.localeCompare(b.titel, "sv"));
  return { forfattare: namn, antal: lista.length, kalla: "Libris (Kungliga biblioteket), CC0", bortfiltrerade_andra_upphov: bortfiltrerade, bocker: lista };
}

async function forfattare(namn: string, inkl = false, serier = true) {
  const recs = await librisAll(`forf:(${namn})`);
  const res = bibliografi(recs, namn, inkl);
  const q = [...res.bocker];
  const work = async () => {
    while (q.length) {
      const b: any = q.shift();
      if (serier) {
        for (const id of (b?.ids ?? [])) {
          try {
            const d = await librisPost(id);
            if (!b.sidor && d.sidor) b.sidor = d.sidor;
            if (!b.forlag && d.forlag) b.forlag = d.forlag;
            if (d.serie) { b.serie = d.serie; b.serie_del = d.serie_del; break; }
          } catch (_) { /* hoppa över */ }
        }
      }
      delete b.ids;
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return res;
}

const first = (v: unknown): any => Array.isArray(v) ? v[0] : v;
const label = (v: unknown): string => {
  const x = first(v);
  if (x == null) return "";
  if (typeof x === "string") return x;
  return String(first(x.label ?? x.mainTitle ?? x.prefLabel ?? "") ?? "");
};

function parseSerie(raw: string): { serie: string; del: number | null } {
  let s = raw.replace(/\s+/g, " ").trim().replace(/[.;,]\s*$/, "");
  let del: number | null = null;
  const m = s.match(/^(.*?)\s*[;,:]?\s*(?:del|bok|nr|vol\.?|#)?\s*(\d{1,3})\s*$/i);
  if (m && m[1]) { s = m[1].trim(); del = parseInt(m[2], 10); }
  return { serie: s, del };
}

const stripHtml = (h: string) => h.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*<p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

async function googleBooks(isbns: string[], titel?: string, forf?: string) {
  const key = Deno.env.get("GOOGLE_BOOKS_KEY");
  if (!key) return null;
  const qs = [...new Set(isbns)].slice(0, 6).map((i) => `isbn:${i}`);
  if (titel) qs.push(`intitle:"${titel}"${forf ? ` inauthor:"${forf}"` : ""}`);
  const out: any = { beskrivning: null, sidor: null, kategorier: [], betyg: null, antal_betyg: null, omslag_url: null, google: null };
  const tn = titel ? norm(titel) : "";
  for (const q of qs) {
    try {
      const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=10&key=${key}`);
      if (!r.ok) continue;
      const j = await r.json();
      for (const x of (j.items ?? [])) {
        const it = x.volumeInfo ?? {};
        if (q.startsWith("intitle") && tn && norm(String(it.title ?? "")) !== tn) continue;
        if (!out.beskrivning && it.description) out.beskrivning = stripHtml(String(it.description));
        if (!out.sidor && it.pageCount) out.sidor = it.pageCount;
        if (!out.kategorier.length && Array.isArray(it.categories)) out.kategorier = it.categories;
        if (out.betyg == null && it.averageRating) { out.betyg = it.averageRating; out.antal_betyg = it.ratingsCount ?? null; }
        const img = String(it.imageLinks?.thumbnail ?? it.imageLinks?.smallThumbnail ?? "").replace(/^http:/, "https:").replace(/&edge=curl/, "");
        if (!out.omslag_url && img) out.omslag_url = img;
        if (!out.google && typeof it.infoLink === "string") out.google = it.infoLink.replace(/^http:/, "https:");
      }
    } catch (_) { /* nästa */ }
    if (out.beskrivning && out.omslag_url) break;
  }
  return out.google ? out : null;
}

async function dataUrl(u: string): Promise<string | null> {
  try {
    const ir = await fetch(u);
    if (!ir.ok) return null;
    const ct = ir.headers.get("content-type") ?? "image/jpeg";
    if (!ct.startsWith("image/")) return null;
    const buf = new Uint8Array(await ir.arrayBuffer());
    if (buf.length > 600000 || buf.length < 1500) return null;
    let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return `data:${ct.split(";")[0]};base64,${btoa(bin)}`;
  } catch (_) { return null; }
}

async function bokDetaljer(a: any) {
  const id = String(a.id ?? "");
  const out: any = id ? await librisPost(id) : { titel: a.titel ?? null, isbn: [] };
  const isbns = [...(out.isbn ?? []), ...(Array.isArray(a.isbn) ? a.isbn.map(String) : [])];
  const g = await googleBooks(isbns, a.titel || out.titel, a.forfattare);
  out.kallor = ["Libris"];
  out.beskrivning_kalla = out.beskrivning ? "Libris" : null;
  if (g) {
    out.kallor.push("Google Books");
    if (!out.beskrivning && g.beskrivning) { out.beskrivning = g.beskrivning; out.beskrivning_kalla = "Google Books"; }
    if (!out.sidor && g.sidor) out.sidor = g.sidor;
    out.kategorier = g.kategorier;
    out.betyg = g.betyg; out.antal_betyg = g.antal_betyg;
    out.google = g.google;
    if (g.omslag_url) { out.omslag_url = g.omslag_url; out.omslag = await dataUrl(g.omslag_url); }
  }
  out.google_aktiv = !!Deno.env.get("GOOGLE_BOOKS_KEY");
  return out;
}

async function librisPost(id: string) {
  if (!/^[a-z0-9]+$/i.test(id)) throw new Error("Ogiltigt id");
  const r = await fetch(/^\d+$/.test(id) ? `https://libris.kb.se/resource/bib/${id}` : `https://libris.kb.se/${id}`, { headers: { "Accept": "application/ld+json", "User-Agent": "Boktipset/1.0" } });
  if (!r.ok) throw new Error(`Libris svarade ${r.status}`);
  const j = await r.json();
  const it = (j["@graph"] ?? []).find((e: any) => String(e["@id"] ?? "").endsWith("#it")) ?? {};
  const sm = first(it.seriesMembership);
  const serieRaw = sm ? String(first(sm.seriesStatement) ?? label(first(sm.inSeries)?.instanceOf?.hasTitle) ?? "") : "";
  const ps = serieRaw && !/storstil|btj|pocket|ljudbok|e-bok|bokklubb|månadens|lättläst/i.test(serieRaw) ? parseSerie(serieRaw) : null;
  const pub = first(it.publication) ?? {};
  const forlag = label(pub.agent) || "";
  const sidM = label(it.extent).match(/(\d+)\s*s/);
  const summary = arr((it.summary ?? []).map((x: any) => label(x))).filter(Boolean).join("\n\n").replace(/\s*\[[^\]]{2,40}\]\s*$/, "").trim();
  return {
    id,
    titel: label(it.hasTitle).replace(/^SIGNERAD\s+/i, ""),
    undertitel: String(first(it.hasTitle)?.subtitle ?? "") || null,
    ansvar: String(first(it.responsibilityStatement) ?? "") || null,
    forlag: forlag || null,
    ort: label(pub.place) || null,
    ar: pub.year ?? null,
    sidor: sidM ? parseInt(sidM[1], 10) : null,
    omfang: label(it.extent) || null,
    upplaga: String(first(it.editionStatement) ?? "") || null,
    serie: ps?.serie || null,
    serie_del: ps?.del ?? null,
    beskrivning: summary || null,
    isbn: arr((it.identifiedBy ?? []).filter((x: any) => x["@type"] === "ISBN").map((x: any) => x.value)),
    libris: String(it["@id"] ?? `https://libris.kb.se/${id}`).replace(/#it$/, ""),
    omslag_url: null as string | null,
  } as any;
}

async function sokBok(fraga: string) {
  const recs = await librisAll(fraga, 200);
  const seen = new Map<string, Rec>();
  for (const r of recs) {
    const t = arr(r.title)[0] ?? ""; if (!t) continue;
    const key = norm(t) + "|" + (arr(r.creator)[0] ?? "").toLowerCase();
    if (!seen.has(key)) seen.set(key, { titel: cleanTitle(t), forfattare: arr(r.creator)[0] ?? null, ar: arr(r.date)[0] ?? null, sprak: arr(r.language)[0] ?? null, isbn: arr(r.isbn)[0] ?? null, id: String(r.identifier ?? "").split("/").pop() || null });
  }
  return { fraga, traffar: [...seen.values()].slice(0, 40) };
}

const TOOLS = [
  {
    name: "forfattare_bibliografi",
    description: "Hämtar en författares fullständiga bibliografi från Libris (svenska nationalkatalogen), med en rad per verk: utgivningsår, serie, förlag, sidantal, kommande titlar, ISBN och Libris-id. Ange namnet som 'Förnamn Efternamn'.",
    inputSchema: { type: "object", properties: { namn: { type: "string", description: "Författarens namn, t.ex. 'Pascal Engman'" }, inkludera_oversattningar: { type: "boolean", description: "Ta med utgåvor på andra språk än svenska (standard false)" } }, required: ["namn"] },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "bok_detaljer",
    description: "Hämtar detaljer om en bok från Libris och Google Books: förlag, år, sidantal, serie, beskrivning, genre, betyg, ISBN och omslagsbild. Ange id från forfattare_bibliografi eller sok_bok.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "Libris-id, t.ex. 'h24nbbkgfnhlsp61'" }, isbn: { type: "array", items: { type: "string" }, description: "Kända ISBN för verket (valfritt)" }, titel: { type: "string", description: "Titel, om id saknas" }, forfattare: { type: "string", description: "Författare (valfritt)" } } },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "sok_bok",
    description: "Fritextsök efter böcker i Libris (titel, författare, ämne). Returnerar upp till 40 unika träffar.",
    inputSchema: { type: "object", properties: { fraga: { type: "string", description: "Sökord, t.ex. 'Klanen Engman'" } }, required: ["fraga"] },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

async function rpc(msg: any): Promise<any | null> {
  const { id, method, params } = msg ?? {};
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const err = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (id === undefined || id === null) return null;
  switch (method) {
    case "initialize":
      return ok({ protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "boktipset-libris", version: "1.5.0" } });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: TOOLS });
    case "tools/call": {
      const a = params?.arguments ?? {};
      try {
        let data: unknown;
        if (params?.name === "forfattare_bibliografi") data = await forfattare(String(a.namn ?? ""), !!a.inkludera_oversattningar);
        else if (params?.name === "bok_detaljer") data = await bokDetaljer(a);
        else if (params?.name === "sok_bok") data = await sokBok(String(a.fraga ?? ""));
        else return err(-32602, `Okänt verktyg: ${params?.name}`);
        return ok({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data });
      } catch (e) {
        return ok({ content: [{ type: "text", text: `Fel: ${(e as Error).message}` }], isError: true });
      }
    }
    default: return err(-32601, `Metod saknas: ${method}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  if (req.method === "GET") {
    const namn = url.searchParams.get("namn");
    if (namn) return Response.json(await forfattare(namn), { headers: CORS });
    const pid = url.searchParams.get("id");
    if (pid || url.searchParams.get("titel")) {
      const d = await bokDetaljer({ id: pid ?? "", isbn: url.searchParams.getAll("isbn"), titel: url.searchParams.get("titel") ?? undefined, forfattare: url.searchParams.get("forfattare") ?? undefined });
      d.omslag_bytes = d.omslag ? d.omslag.length : 0; delete d.omslag;
      return Response.json(d, { headers: CORS });
    }
    if (url.pathname.includes("/.well-known/")) return new Response("Not Found", { status: 404, headers: CORS });
    return new Response("Method Not Allowed", { status: 405, headers: CORS });
  }
  if (req.method === "DELETE") return new Response(null, { status: 405, headers: CORS });
  let body: any;
  try { body = await req.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: CORS }); }
  const batch = Array.isArray(body);
  const res = (await Promise.all((batch ? body : [body]).map(rpc))).filter((x) => x);
  if (res.length === 0) return new Response(null, { status: 202, headers: CORS });
  return Response.json(batch ? res : res[0], { headers: CORS });
});
