/** Schaltflächen im Erscheinungsbild der Praxis (W134), Fehlerseite im Rahmen (W135) */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { praxisDienst } from '../src/server.ts';
import { knoepfeMitSymbol, knopfSymbol } from '../src/web/knoepfe.ts';
import { fehlerSeite, pfadzeile, seite } from '../src/web/layout.ts';
import { symbol } from '../src/web/symbole.ts';

const SVG = '<svg [^>]*>.*?</svg>';
const sym = (name: Parameters<typeof symbol>[0], groesse = 18) => symbol(name, { groesse });

test('Zuordnung: dieselbe Tätigkeit trägt überall dasselbe Symbol – erst die Tätigkeit, dann der Gegenstand', () => {
  const erwartet: [string, ReturnType<typeof knopfSymbol>][] = [
    ['Speichern', 'speichern'], ['Öffnungszeiten speichern', 'speichern'], ['Als Muster speichern', 'speichern'], ['Abbrechen', 'kreuz'], ['Löschen', 'papierkorb'], ['entfernen', 'papierkorb'],
    ['Suchen', 'lupe'], ['Archivieren', 'archiv'], ['Wiederherstellen', 'rueckgaengig'], ['Zurück in den Entwurf', 'rueckgaengig'], ['Zurück', 'zurueck'], ['Storno', 'kreuz'],
    ['Rezept anlegen', 'plus'], ['Kontakt hinzufügen', 'plus'], ['Bearbeiten', 'stift'], ['Heute', 'kalender'], ['Woche', 'kalender'], ['Schließtage eintragen', 'kalender'], ['Serie abschließen', 'haken'],
    ['OK – später in Outlook', 'email'], ['Senden', 'senden'], ['Als Standard', 'stern'], ['Nein, Muster lassen', 'kreuz'], ['Horizontal', 'spalten'], ['Vertikal', 'zeilen'], ['Alle Patienten', 'patient'],
    ['Vorschläge neu rechnen', 'neuladen'], ['Als neue Preisliste kopieren', 'kopieren'], ['Erledigt', 'haken'],
  ];
  for (const [text, s] of erwartet) assert.equal(knopfSymbol(text), s, text);
  assert.equal(knopfSymbol('Irgendwohin', true), 'weiter', 'Link ohne Treffer: Pfeil');
  assert.equal(knopfSymbol('Irgendwas'), 'haken', 'Knopf ohne Treffer: Haken');
});

test('knoepfeMitSymbol: setzt das Symbol voran, lässt eigene Symbole stehen, macht aus Zeichen Symbole, rührt nichts anderes an', () => {
  assert.equal(knoepfeMitSymbol('<button class="knopf primaer" data-hilfe="x">Speichern</button>'), `<button class="knopf primaer" data-hilfe="x">${sym('speichern')} Speichern</button>`);
  assert.equal(knoepfeMitSymbol('<a class="knopf klein" href="/x">Abbrechen</a>'), `<a class="knopf klein" href="/x">${sym('kreuz', 16)} Abbrechen</a>`, 'kleiner Knopf, kleines Symbol');
  const eigen = `<button class="knopf">${sym('euro')} Bezahlt</button>`;
  assert.equal(knoepfeMitSymbol(eigen), eigen, 'wer selbst ein Symbol setzt, behält es');
  assert.equal(knoepfeMitSymbol('<a class="knopf klein" href="/w" aria-label="Woche zurück">‹</a>'), `<a class="nur-symbol knopf klein" href="/w" aria-label="Woche zurück">${sym('frueher', 16)}</a>`, 'ein Zeichen wird zum Symbol, der Knopf kreisrund');
  assert.equal(knoepfeMitSymbol('<button class="knopf klein warnend">−</button>'), `<button class="nur-symbol knopf klein warnend">${sym('minus', 16)}</button>`);
  assert.equal(knoepfeMitSymbol('<a class="knopf klein" href="/a">‹ zurück</a>'), `<a class="knopf klein" href="/a">${sym('frueher', 16)} zurück</a>`, 'Blättern: Winkel links');
  assert.equal(knoepfeMitSymbol('<a class="knopf klein" href="/b">weiter ›</a>'), `<a class="knopf klein" href="/b">weiter ${sym('spaeter', 16)}</a>`, 'Blättern: Winkel rechts');
  assert.match(knoepfeMitSymbol('<summary class="knopf klein" data-hilfe="k">Kontakt hinzufügen</summary>'), new RegExp(`^<summary class="knopf klein" data-hilfe="k">${SVG} Kontakt hinzufügen</summary>$`));
  assert.match(knoepfeMitSymbol('<span class="knopf aus" aria-disabled="true" title="Keine Nummer">WhatsApp</span>'), new RegExp(`title="Keine Nummer">${SVG} WhatsApp</span>`), 'auch der abgeschaltete Knopf');
  const fremd = '<div class="knopfreihe"><a class="pat-kontakt" href="tel:1">030</a><p class="hint">Speichern</p></div>';
  assert.equal(knoepfeMitSymbol(fremd), fremd, 'Knopfreihe, Kontakt-Link und Text bleiben, wie sie sind');
});

test('Erscheinungsbild: rund, Brombeer, Rahmen und Symbol in Gold; gewählte Ansicht in Gold gefüllt; Überfahren ändert nur Farben', () => {
  const html = seite({ titel: 'x', aktiv: 'patienten', wer: 'w', fassung: '0', inhalt: '<a class="knopf klein gewaehlt" aria-current="true" href="/k">Woche</a>' });
  assert.match(html, /:root\{--brombeer:#722e61;--brombeer-tief:#4a1d3f;--gold:#b09460;--hellgold:#ebd89b;/, 'die Farben der Website');
  assert.match(html, /\.knopf\{[^}]*border-radius:999px;border:1\.5px solid var\(--gold\);background:var\(--brombeer\);color:var\(--knopf-text\)/);
  assert.match(html, /\.knopf \.sym\{color:var\(--hellgold\)/);
  assert.match(html, /\.knopf:hover\{background:var\(--brombeer-tief\);border-color:var\(--hellgold\)\}/, 'nur Farbwechsel (N38)');
  assert.match(html, /\.knopf\.gewaehlt,\.knopf\.gewaehlt:hover\{background:var\(--hellgold\);color:var\(--brombeer-tief\)/);
  assert.match(html, /nav a\{[^}]*background:var\(--brombeer\)[^}]*border:1\.5px solid var\(--gold\)/);
  assert.match(html, /nav a\[aria-current\]\{background:var\(--hellgold\)/);
  for (const k of ['.plus summary', '.plus-zeichen', '.kachel-stift', '.pat-kontakt', '.schnell-kreise .kreis', '.kal-aktionen a', '.hilfe-schliessen']) {
    const regel = new RegExp(`(?:^|[}\\n])${k.replace(/[.]/g, '\\.')}\\{([^}]*)\\}`).exec(html)?.[1] ?? '';
    assert.ok(regel.includes('background:var(--brombeer)') && regel.includes('solid var(--gold)'), `${k} im selben Bild: ${regel}`);
  }
  assert.match(html, new RegExp(`<a href="/patienten" data-hilfe="menue.patienten" aria-current="page">${SVG}Patienten</a>`));
  assert.match(html, new RegExp(`<a class="knopf klein gewaehlt" aria-current="true" href="/k">${SVG} Woche</a>`));
});

test('Pfadzeile: „Zurück“ zeigt auf die übergeordnete Seite, davor der Weg mit Links', () => {
  assert.equal(
    pfadzeile([{ href: '/', text: 'Cockpit' }, { href: '/anfragen', text: 'Termin<anfragen', hilfe: 'h.x' }], 'Anfrage 7'),
    '<p class="pfadzeile"><a class="knopf klein" href="/anfragen" data-hilfe="seite.zurueck" aria-label="Zurück zu Termin&lt;anfragen">Zurück</a><span class="pfad"><a href="/">Cockpit</a> › <a href="/anfragen" data-hilfe="h.x">Termin&lt;anfragen</a> › Anfrage 7</span></p>',
  );
});

test('Fehlerseite: im Rahmen mit Hauptmenü, „Zurück“ und „Zum Cockpit“ – nur wenn ein Browser eine Seite verlangt', async () => {
  const html = fehlerSeite(404, 'Diesen <Patienten> gibt es nicht', { wer: 'lilli@example.org', fassung: 't', zurueck: '/patienten?suche=x' });
  assert.match(html, /<nav aria-label="Hauptmenü">/);
  assert.doesNotMatch(html, /aria-current="page"/, 'kein Menüpunkt gewählt');
  assert.match(html, /<p class="meldung fehler" role="alert">.*Diesen &lt;Patienten&gt; gibt es nicht<\/p>/);
  assert.match(html, new RegExp(`<a class="knopf primaer" href="/patienten\\?suche=x" data-abbrechen data-hilfe="seite.zurueck">${SVG} Zurück</a><a class="knopf" href="/" data-hilfe="menue.cockpit">${SVG} Zum Cockpit</a>`));

  const dienst = praxisDienst({ erlaubt: ['lilli@example.org'], fassung: 't', angemeldet: async () => true, pruefen: async () => [] });
  await new Promise<void>((f) => dienst.listen(0, '127.0.0.1', f));
  const basis = `http://127.0.0.1:${(dienst.address() as AddressInfo).port}`;
  const wer = { 'Tailscale-User-Login': 'lilli@example.org' };
  try {
    // Browser (Accept: text/html): Seite mit Menü und Rückweg, der Status bleibt 404; „Zurück“ = woher man kam
    const seiteAntwort = await fetch(`${basis}/gibt-es-nicht`, { headers: { ...wer, Accept: 'text/html,application/xhtml+xml', Referer: `${basis}/patienten?suche=mu` } });
    assert.equal(seiteAntwort.status, 404);
    assert.match(seiteAntwort.headers.get('content-type') ?? '', /^text\/html/);
    const text = await seiteAntwort.text();
    assert.match(text, /<nav aria-label="Hauptmenü">[\s\S]*Nicht gefunden[\s\S]*<a class="knopf primaer" href="\/patienten\?suche=mu" data-abbrechen/);
    // Fremder oder fehlender Referer: zurück geht es ins Cockpit
    const fremd = await (await fetch(`${basis}/gibt-es-nicht`, { headers: { ...wer, Accept: 'text/html', Referer: 'https://boese.example/x' } })).text();
    assert.match(fremd, /<a class="knopf primaer" href="\/" data-abbrechen/);
    // Skripte, fetch und Tests bekommen weiter den nackten Text
    const roh = await fetch(`${basis}/gibt-es-nicht`, { headers: wer });
    assert.equal(roh.status, 404);
    assert.match(roh.headers.get('content-type') ?? '', /^text\/plain/);
    assert.equal(await roh.text(), 'Nicht gefunden');
    // Ohne Zugang bleibt es beim Text – kein Menü für Unbefugte
    const ohne = await fetch(`${basis}/gibt-es-nicht`, { headers: { Accept: 'text/html', 'Tailscale-User-Login': 'fremd@example.org' } });
    assert.equal(ohne.status, 403);
    assert.match(ohne.headers.get('content-type') ?? '', /^text\/plain/);
  } finally {
    dienst.close();
  }
});
