# Boktipset – anteckningar för Claude

- Ägare: Fredrik (persgatan51). Svara och skriv på svenska. Fredrik är ofta på mobilen: steg hen själv måste göra ska vara få och mobilvänliga.
- **Inga pull requests.** Committa och pusha direkt till `main` när ändringen är klar och kontrollerad (GitHub Pages publicerar då inom någon minut).
- **Uppdatera `CHANGELOG` och `WEB_VERSION` överst i `app.js` vid varje ändring som användaren märker** (visas under ⋯ → Vad är nytt). Höj `CACHE` i `sw.js` och lägg nya filer i `SHELL`.
- **Inga betaltjänster.** Fredrik vill inte betala för AI eller API:er (som i hens andra appar).

## Arkitektur (samma upplägg som PT-kingen)
- Statisk PWA utan byggsteg: `index.html` (markup + SVG-ikoner), `app.css` (all stil), `app.js` (ES-modul), `config.js` (publika Supabase-värden), `sw.js` (app-skal i cache, nät först med 3,5 s tidsgräns), `manifest.webmanifest`, `icons/`. supabase-js ligger lokalt i `vendor/`.
- Hosting: GitHub Pages från `main` (rot), https://persgatan51.github.io/Boktipset/ – samma som Nytt att se. (Vercel användes först, boktipset.vercel.app, men Fredrik vill ha allt på GitHub.)
- Android-app: tunt WebView-skal i `android/` (Kotlin) som visar Pages-sidan. GitHub Actions (`.github/workflows/android.yml`) bygger APK vid ändringar under `android/` och lägger den på releasen `app` (boktipset.apk). Bakåtknappen anropar `window.__back()` i app.js. Marginaler för systemfälten läggs på en `FrameLayout` runt WebView (WebView ignorerar egen padding).
- Backend: Supabase-projekt `qgwhualdscphhwvfwvbd` (samma som PT-kingen, så samma konto/inloggning med e-post + lösenord). Schema i `supabase/migrations/`.
- Data: `public.bt_profiles` (en rad per användare, `data` jsonb med `books`, `authors`, `style`, `tips`, `analysis`, `feedback`, `recent`, `geminiKey`). RLS: bara egen rad. Speglas i localStorage (`bt-state-<uid>`).

## Bokdata: API först, AI sist
- Edge function `boktipset-libris` (verify_jwt=false, publik läsdata) i `supabase/functions/boktipset-libris/`. Det är en MCP-server (JSON-RPC `tools/call`) med verktygen `forfattare_bibliografi`, `sok_bok`, `bok_detaljer`. Appen anropar den med POST. Den används också som custom connector "Boktipset Libris" i claude.ai.
  - `bok_detaljer`: **Google Books går först** (Fredriks önskemål: bättre beskrivningar och omslag). Den väljer bästa utgåvan bland ISBN-, titel+författare- och fritextträffar. Libris XL fyller luckor och ger serie (letar själv upp Libris-id om det saknas). `omslag_url` (liten) och `omslag_stor` (`fife=w600-h900`). Appen skickar `bilddata:false`; utan den bäddas omslaget in som data-URL (för gamla artifacten). Edge-secret `GOOGLE_BOOKS_KEY`.
  - `forfattare_bibliografi` och `sok_bok` använder Libris (Xsearch + XL).
- Design (v2, "Nattläsning"): varmt mörkt tema, Fraunces + Inter, guldaccent. Appkänsla: varje flik är en egen scrollyta med stor rubrik som krymper, svävande flikrad, författarsidor glider in från höger (`pushPage`), bokdetaljer/formulär är ark underifrån (`openSheet`, dra ner för att stänga). Bakåt (Android-knapp, `popstate`) går via `handleBack()` och en historikpost (`syncGuard`). Omslag hämtas när de syns (IntersectionObserver) och cachas i `state.covers`; omslagsglöd = suddig kopia av omslaget (`ambHtml`).
- Testa layout utan nät: Playwright med mockad Supabase/Libris (supabase.co och books.google.com är blockerade från molnmiljön).
- Gemini (gratisnivån) anropas direkt från appen med användarens nyckel (`state.geminiKey`, läggs in under ⋯). Används till boktipsen och bara som sista utväg för bokinfo: komplettera serie/typ/kort beskrivning på författarsidan, beskrivning när Libris och Google saknar, författarlista när Libris inte hittar något. Modellordning i `GEMINI_MODELS` (samma som Skivbacken/Zeno).
- Edge function `boktipset-ai` är en avstängd stub (svarar 410). Tabellen `bt_ai_access` används inte.

## Testa
- Sidan kräver inloggning. Libris-funktionen kan testas med `GET …/functions/v1/boktipset-libris?namn=Pascal%20Engman`.
