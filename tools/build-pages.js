#!/usr/bin/env node
/* ──────────────────────────────────────────────────────────────────────────
   Casa Pedro – Unterseiten bauen
   Läuft im Deploy-Workflow NACH tools/render-menu.js.

   Aus der einen index.html (Vorlage mit allen Seiten) werden echte Seiten
   mit eigener URL, damit Google sie einzeln findet:

     /               Startseite (Hero, Geschichte, Rezensionen, Kontakt)
     /speisekarte/   Speisekarte
     /catering/      Catering & Events
     /kontakt/       Kontakt & Öffnungszeiten
     /impressum/     Impressum   (noindex)
     /datenschutz/   Datenschutz (noindex)

   Außerdem:
     - Öffnungszeiten aus content.json fest ins HTML schreiben
     - Restaurant-Daten (JSON-LD) auf der Startseite
     - Versionsnummern (?v=...) an CSS, JS und Bilder, damit sie lange
       gecacht werden dürfen (siehe .htaccess)

   ACHTUNG: Überschreibt index.html und style.css. Läuft nur im Deploy-Workflow
   (GITHUB_ACTIONS) oder lokal in einer Kopie mit --erlaubt.

   Aufruf:  node tools/build-pages.js [verzeichnis] [--erlaubt]
   ────────────────────────────────────────────────────────────────────────── */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(2);
const root = path.resolve(args.find(a => !a.startsWith('--')) || process.cwd());

// Schutz: Das Skript überschreibt index.html und style.css. Lokal im Repo
// ausgeführt und committet, würde danach jeder Deploy abbrechen.
// Lokal nur in einer Kopie und mit --erlaubt starten.
if (!process.env.GITHUB_ACTIONS && !args.includes('--erlaubt')) {
  console.error('Nur für den Deploy-Workflow. Lokal: Repo kopieren und in der Kopie\n' +
    '  node tools/render-menu.js && node tools/build-pages.js --erlaubt\nausführen.');
  process.exit(1);
}
const SITE = 'https://casa-pedro.de';
const BUILT = '<!--BUILT by tools/build-pages.js-->';

function fehler(msg) {
  console.error('FEHLER: ' + msg + ' Abbruch.');
  process.exit(1);
}
function warnung(msg) {
  console.warn('WARNUNG: ' + msg);
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const indexPfad = path.join(root, 'index.html');
const cssPfad = path.join(root, 'style.css');
let html = fs.readFileSync(indexPfad, 'utf8');
const content = JSON.parse(fs.readFileSync(path.join(root, 'content.json'), 'utf8'));

if (html.includes(BUILT)) fehler('index.html wurde schon gebaut (Vorlage fehlt).');
if (!html.includes('<!--PAGE:home-START-->')) fehler('Seiten-Marker fehlen in index.html.');

/* ── 1. Seiten-Definitionen ──────────────────────────────────────────────── */

const SEITEN = [
  {
    id: 'home', pfad: '',
    // Titel und Beschreibung der Startseite stehen in der Vorlage selbst
  },
  {
    id: 'speisekarte', pfad: 'speisekarte/',
    titel: 'Speisekarte – Casa Pedro, Spanisches Restaurant Solingen',
    beschreibung: 'Die Speisekarte von Casa Pedro in Solingen-Gräfrath: Tapas, Salate, Fisch- und Fleischgerichte, Spezialitäten des Hauses, Desserts und spanische Weine. Mit Allergenkennzeichnung.',
  },
  {
    id: 'catering', pfad: 'catering/',
    titel: 'Catering & Events – Casa Pedro Solingen',
    beschreibung: 'Spanisches Catering von Casa Pedro für 10 bis 200+ Personen: Fingerfood, Buffets und Live-Paella aus der XXL-Pfanne. Dazu La Casita und Feiern im Restaurant in Solingen-Gräfrath.',
  },
  {
    id: 'kontakt', pfad: 'kontakt/',
    titel: 'Kontakt & Öffnungszeiten – Casa Pedro Solingen',
    beschreibung: 'Casa Pedro, In der Freiheit 42, 42653 Solingen-Gräfrath. Öffnungszeiten und Kontakt. Tischreservierung telefonisch unter 0212 590023.',
  },
  {
    id: 'impressum', pfad: 'impressum/', noindex: true,
    titel: 'Impressum – Casa Pedro Solingen',
    beschreibung: 'Impressum von Casa Pedro, Spanisches Restaurant in Solingen-Gräfrath.',
  },
  {
    id: 'datenschutz', pfad: 'datenschutz/', noindex: true,
    titel: 'Datenschutzerklärung – Casa Pedro Solingen',
    beschreibung: 'Datenschutzerklärung der Website von Casa Pedro, Spanisches Restaurant in Solingen-Gräfrath.',
  },
];

/* ── 2. Öffnungszeiten fest ins HTML ─────────────────────────────────────
   Gleiches Format wie renderOeffnungszeiten() in main.js, damit beim Laden
   nichts springt. main.js aktualisiert weiterhin im Browser.             */

const oez = content.oeffnungszeiten || {};
const zeilen = Array.isArray(oez.zeilen) ? oez.zeilen.filter(z => z && z.tage && z.uhrzeit) : [];

function ersetzeOptional(quelle, regex, ersatz, name, erwartet) {
  const treffer = (quelle.match(new RegExp(regex.source, 'g')) || []).length;
  if (treffer !== erwartet) {
    warnung(`${name}: ${treffer} statt ${erwartet} Treffer, bleibt unverändert (main.js füllt es im Browser).`);
    return quelle;
  }
  return quelle.replace(new RegExp(regex.source, 'g'), ersatz);
}

if (zeilen.length) {
  const rows = zeilen.map(z =>
    '\n            <div class="oez-row">' +
    '<span class="oez-day">' + esc(z.tage) + '</span>' +
    '<span class="oez-time">' + esc(z.uhrzeit) + '</span>' +
    '</div>').join('') + '\n          ';
  html = ersetzeOptional(html,
    /<div id="oez-rows">[\s\S]*?<\/div>(\s*<p class="oez-note" id="oez-hinweis">)/,
    (m, danach) => '<div id="oez-rows">' + rows + '</div>' + danach,
    'Öffnungszeiten-Block', 1);

  const inline = zeilen.map(z => esc(z.tage) + ' <strong>' + esc(z.uhrzeit) + '</strong>').join(' · ');
  html = ersetzeOptional(html, /<span id="topbar-oez">[\s\S]*?<\/span>/,
    () => '<span id="topbar-oez">🕐 ' + inline + '</span>', 'Topbar-Öffnungszeiten', 1);

  const tabelle = zeilen.map(z => '<tr><td>' + esc(z.tage) + '</td><td>' + esc(z.uhrzeit) + '</td></tr>').join('');
  html = ersetzeOptional(html,
    /(<table id="legal-oez-[a-z]+" class="legal-oez-table">)[\s\S]*?(<\/table>)/,
    (_, a, b) => a + tabelle + b, 'Öffnungszeiten-Tabellen', 2);
}
if (oez.hinweis) {
  html = ersetzeOptional(html, /<p class="oez-note" id="oez-hinweis">[^<]*<\/p>/,
    () => '<p class="oez-note" id="oez-hinweis">' + esc(oez.hinweis) + '</p>', 'Öffnungszeiten-Hinweis', 1);
}

/* ── 3. Versionsnummern für langes Caching ───────────────────────────────── */

const hashCache = {};
function version(relPfad) {
  const datei = path.join(root, relPfad);
  if (!fs.existsSync(datei)) {
    warnung(`${relPfad} referenziert, existiert aber nicht.`);
    return null;
  }
  if (!hashCache[relPfad]) {
    hashCache[relPfad] = crypto.createHash('md5').update(fs.readFileSync(datei)).digest('hex').slice(0, 10);
  }
  return hashCache[relPfad];
}

// Bilder in style.css (url('images/...') ist relativ zur CSS-Datei)
let css = fs.readFileSync(cssPfad, 'utf8');
css = css.replace(/url\((['"]?)(images\/[^'")?#]+)\1\)/g, (m, q, rel) => {
  const v = version(rel);
  return v ? `url(${q}${rel}?v=${v}${q})` : m;
});
fs.writeFileSync(cssPfad, css, 'utf8');

// srcset: jede Bild-URL einzeln versionieren
html = html.replace(/srcset="([^"]*)"/g, (m, liste) => 'srcset="' + liste.replace(/\/(images\/[^\s?,"]+)/g, (u, rel) => {
  const v = version(rel);
  return v ? `/${rel}?v=${v}` : u;
}) + '"');

// Bilder, Icons, CSS und JS in der HTML-Vorlage (absolute Pfade ab /)
html = html.replace(/(src|href)="\/((?:images\/[^"?#]+)|style\.css|main\.js|menu-render\.js|icon-192\.png|apple-touch-icon\.png)"/g,
  (m, attr, rel) => {
    const v = version(rel);
    return v ? `${attr}="/${rel}?v=${v}"` : m;
  });

/* ── 4. Restaurant-Daten (JSON-LD) ───────────────────────────────────────── */

const TAGE = {
  mo: 'Monday', montag: 'Monday',
  di: 'Tuesday', dienstag: 'Tuesday',
  mi: 'Wednesday', mittwoch: 'Wednesday',
  do: 'Thursday', donnerstag: 'Thursday',
  fr: 'Friday', freitag: 'Friday',
  sa: 'Saturday', samstag: 'Saturday',
  so: 'Sunday', sonntag: 'Sunday',
};
const REIHE = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function tag(s) {
  return TAGE[s.trim().toLowerCase().replace(/\./g, '')] || null;
}
function tageAus(text) {
  const ergebnis = [];
  for (const teil of text.split(/,|\bund\b|&|\+/)) {
    if (!teil.trim()) continue;
    const bereich = teil.split(/\s*(?:-|–|—|\bbis\b)\s*/);
    if (bereich.length === 1) {
      const t = tag(bereich[0]);
      if (!t) return null;
      ergebnis.push(t);
    } else if (bereich.length === 2) {
      const a = REIHE.indexOf(tag(bereich[0]));
      const b = REIHE.indexOf(tag(bereich[1]));
      if (a < 0 || b < 0 || b < a) return null;
      ergebnis.push(...REIHE.slice(a, b + 1));
    } else {
      return null;
    }
  }
  return ergebnis.length ? ergebnis : null;
}
// Alle Zeitspannen einer Zeile, z. B. "12:00 – 14:30 & 17:00 – 22:00" -> 2 Spannen.
// Steht außer den Spannen noch Text mit Ziffern drin, lieber gar nichts ausgeben.
function zeitenAus(text) {
  const t = String(text);
  const re = /(\d{1,2})[:.](\d{2})\s*(?:-|–|—|bis)\s*(\d{1,2})[:.](\d{2})/g;
  const zwei = n => String(n).padStart(2, '0');
  const spannen = [...t.matchAll(re)].map(m => ({ opens: zwei(m[1]) + ':' + m[2], closes: zwei(m[3]) + ':' + m[4] }));
  if (!spannen.length || /\d/.test(t.replace(re, ''))) return null;
  return spannen;
}

function oeffnungszeitenSchema() {
  const spec = [];
  for (const z of zeilen) {
    if (/geschlossen|ruhetag/i.test(z.uhrzeit)) continue;
    const tage = tageAus(z.tage);
    const zeiten = zeitenAus(z.uhrzeit);
    if (!tage || !zeiten) {
      warnung(`Öffnungszeit "${z.tage}: ${z.uhrzeit}" nicht lesbar, JSON-LD ohne Öffnungszeiten.`);
      return null;
    }
    for (const z of zeiten) {
      spec.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: tage, opens: z.opens, closes: z.closes });
    }
  }
  return spec.length ? spec : null;
}

const beschreibungHome = (html.match(/<meta name="description" content="([^"]*)">/) || [])[1] || '';
const restaurant = {
  '@context': 'https://schema.org',
  '@type': 'Restaurant',
  name: 'Casa Pedro',
  url: SITE + '/',
  logo: SITE + '/images/logo.png',
  image: SITE + '/images/hero.jpg',
  description: beschreibungHome.replace(/&amp;/g, '&'),
  telephone: '+49 212 590023',
  email: 'restaurant@casa-pedro.de',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'In der Freiheit 42',
    postalCode: '42653',
    addressLocality: 'Solingen',
    addressCountry: 'DE',
  },
  servesCuisine: ['Spanisch', 'Tapas'],
  hasMenu: SITE + '/speisekarte/',
  acceptsReservations: true,
  foundingDate: '1999',
  sameAs: [
    'https://www.instagram.com/restaurantcasapedro/',
    'https://www.facebook.com/p/Casa-Pedro-100054356809630/',
  ],
};
const spec = oeffnungszeitenSchema();
if (spec) restaurant.openingHoursSpecification = spec;
const jsonLd = '<script type="application/ld+json">\n' +
  JSON.stringify(restaurant, null, 2).replace(/</g, '\\u003c') + '\n  </script>';

/* ── 5. Seiten zusammenbauen ─────────────────────────────────────────────── */

function block(quelle, marker) {
  const start = `<!--${marker}-START-->`;
  const ende = `<!--${marker}-END-->`;
  const i = quelle.indexOf(start);
  const j = quelle.indexOf(ende);
  if (i === -1 || j === -1 || j < i || quelle.indexOf(start, i + 1) !== -1) {
    fehler(`Marker ${marker} fehlt oder ist doppelt.`);
  }
  return { i, j: j + ende.length, inhalt: quelle.slice(i + start.length, j) };
}
function entferne(quelle, marker) {
  const b = block(quelle, marker);
  return quelle.slice(0, b.i) + quelle.slice(b.j);
}
function ersetzeKopf(quelle, regex, wert, name) {
  const treffer = (quelle.match(new RegExp(regex.source, 'g')) || []).length;
  if (treffer !== 1) fehler(`Kopfzeile ${name}: ${treffer} Treffer statt 1.`);
  return quelle.replace(regex, (m, a, b) => a + wert + b);
}

const vorlage = html;
const kontaktSection = block(vorlage, 'KONTAKT').inhalt;
const SEITEN_IDS = ['home', 'speisekarte', 'catering', 'impressum', 'datenschutz'];

function baue(seite) {
  let s = vorlage;

  // Seiteninhalt: nur der eigene Block bleibt
  if (seite.id === 'kontakt') {
    const home = block(s, 'PAGE:home');
    const kontakt = '\n  <div id="page-kontakt" class="page">\n' +
      kontaktSection.replace(
        '<h2 class="section-title" id="kontakt-title">Kontakt &amp; Öffnungszeiten</h2>',
        '<h1 class="section-title" id="kontakt-title">Kontakt &amp; Öffnungszeiten</h1>')
        // Unter der h1 eine Ebene höher, sonst springt die Gliederung h1 -> h3
        .replace(/<h3>([^<]*)<\/h3>/g, '<h2>$1</h2>') +
      '\n  </div>\n';
    if (!kontakt.includes('<h1 class="section-title" id="kontakt-title">')) fehler('Kontakt-Überschrift nicht gefunden.');
    s = s.slice(0, home.i) + kontakt + s.slice(home.j);
    for (const id of SEITEN_IDS) if (id !== 'home') s = entferne(s, 'PAGE:' + id);
  } else {
    for (const id of SEITEN_IDS) {
      if (id === seite.id) {
        const b = block(s, 'PAGE:' + id);
        s = s.slice(0, b.i) + b.inhalt + s.slice(b.j);
      } else {
        s = entferne(s, 'PAGE:' + id);
      }
    }
  }
  if (seite.id === 'home') {
    const b = block(s, 'KONTAKT');
    s = s.slice(0, b.i) + b.inhalt + s.slice(b.j);
  }

  // Seitenblock wird zum <main>-Element (Barrierefreiheit: genau ein main)
  const auf = s.match(/<div id="page-[a-z]+" class="page">/g) || [];
  if (auf.length !== 1) fehler(`Seite ${seite.id}: Seitenblock nicht eindeutig.`);
  const start = s.indexOf(auf[0]);
  const fuss = s.indexOf('<!-- ── FOOTER');
  const zu = s.lastIndexOf('</div>', fuss);
  if (fuss === -1 || zu < start) fehler(`Seite ${seite.id}: Ende des Seitenblocks nicht gefunden.`);
  s = s.slice(0, start) + auf[0].replace('<div', '<main') + s.slice(start + auf[0].length, zu) + '</main>' + s.slice(zu + 6);

  // Speisekarten-Sprungmenü und Renderer nur auf der Speisekarte
  if (seite.id === 'speisekarte') {
    const b = block(s, 'SUBNAV-FIXED');
    s = s.slice(0, b.i) + b.inhalt + s.slice(b.j);
  } else {
    s = entferne(s, 'SUBNAV-FIXED');
    s = s.replace(/\s*<script src="\/menu-render\.js[^"]*"><\/script>/, '');
  }

  // Aktive Seite in der Navigation markieren
  if (seite.pfad) {
    s = s.replace(`<a href="/${seite.pfad}"`, `<a href="/${seite.pfad}" aria-current="page"`);
  }

  // Kopf
  const url = SITE + '/' + seite.pfad;
  s = ersetzeKopf(s, /(<link rel="canonical" href=")[^"]*(">)/, url, 'canonical');
  s = ersetzeKopf(s, /(<meta property="og:url"\s+content=")[^"]*(">)/, url, 'og:url');
  if (seite.titel) {
    const t = esc(seite.titel);
    const d = esc(seite.beschreibung);
    s = ersetzeKopf(s, /(<title>)[^<]*(<\/title>)/, t, 'title');
    s = ersetzeKopf(s, /(<meta name="description" content=")[^"]*(">)/, d, 'description');
    s = ersetzeKopf(s, /(<meta property="og:title"\s+content=")[^"]*(">)/, t, 'og:title');
    s = ersetzeKopf(s, /(<meta property="og:description"\s+content=")[^"]*(">)/, d, 'og:description');
    s = ersetzeKopf(s, /(<meta name="twitter:title"\s+content=")[^"]*(">)/, t, 'twitter:title');
    s = ersetzeKopf(s, /(<meta name="twitter:description"\s+content=")[^"]*(">)/, d, 'twitter:description');
  }
  if (seite.noindex) {
    s = ersetzeKopf(s, /(<meta name="robots" content=")[^"]*(">)/, 'noindex, follow', 'robots');
  }

  let extra = '';
  if (seite.id === 'home') {
    const hero = (css.match(/url\((['"]?)(images\/hero\.jpg[^'")]*)\1\)/) || [])[2];
    // Nur Desktop: dort ist das Hero-Bild das LCP-Element. Auf dem Handy ist
    // es der Untertitel, da würde der Preload nur Bandbreite wegnehmen.
    if (hero) extra += `<link rel="preload" as="image" href="/${hero}" media="(min-width: 901px)" fetchpriority="high">\n  `;
    extra += jsonLd;
  }
  if (!s.includes('<!--HEAD-EXTRA-->')) fehler('Marker HEAD-EXTRA fehlt.');
  s = s.replace('<!--HEAD-EXTRA-->', extra);

  // Prüfungen
  const pages = (s.match(/class="page"/g) || []).length;
  const mains = (s.match(/<main[\s>]/g) || []).length;
  if (mains !== 1) fehler(`Seite ${seite.id}: ${mains} main-Elemente statt 1.`);
  if (pages !== 1) fehler(`Seite ${seite.id}: ${pages} Seitenblöcke statt 1.`);
  if (/<!--(PAGE:|KONTAKT-|SUBNAV-FIXED-)/.test(s)) fehler(`Seite ${seite.id}: Marker übrig.`);
  if (/javascript:void|goTo\(/.test(s)) fehler(`Seite ${seite.id}: alter JavaScript-Link übrig.`);

  return s.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n' + BUILT);
}

for (const seite of SEITEN) {
  const ausgabe = baue(seite);
  const ziel = path.join(root, seite.pfad, 'index.html');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  fs.writeFileSync(ziel, ausgabe, 'utf8');
  console.log(`Seite gebaut: /${seite.pfad}`);
}
console.log(`JSON-LD: ${spec ? spec.length + ' Öffnungszeiten-Einträge' : 'ohne Öffnungszeiten'}.`);
