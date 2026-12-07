/** Rückwege (W135): Pfadzeile mit „Zurück“ und Fehlerseite im Rahmen mit Hauptmenü */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { praxisDienst } from '../src/server.ts';
import { fehlerSeite, pfadzeile } from '../src/web/layout.ts';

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
  assert.match(html, /<a class="knopf primaer" href="\/patienten\?suche=x" data-abbrechen data-hilfe="seite\.zurueck">Zurück<\/a><a class="knopf" href="\/" data-hilfe="menue\.cockpit">Zum Cockpit<\/a>/);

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
