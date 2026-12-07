/**
 * Schaltflächen im Erscheinungsbild der Praxis (W134): rund, Brombeer, Rahmen und Symbol in Gold.
 *
 * Jede Schaltfläche (`class="knopf …"`) trägt ein Symbol. Wer im Seitentext selbst eines setzt, behält es; allen anderen
 * gibt `knoepfeMitSymbol()` – aufgerufen vom Seitenrahmen (`seite()` in layout.ts) – eines nach ihrer Beschriftung.
 * So bekommt dieselbe Tätigkeit überall dasselbe Symbol (Speichern = Diskette, Löschen = Papierkorb, …), und ein neuer
 * Knopf kann keines vergessen. Die Zuordnung steht nur hier.
 */
import { symbol, type Symbol } from './symbole.ts';

/** Von oben nach unten, der erste Treffer gilt: erst die Tätigkeit (was der Knopf tut), dann der Gegenstand */
const REGELN: [RegExp, Symbol][] = [
  [/^zurück (in|auf)\b|wiederherstell|wieder (öffnen|aktiv)/, 'rueckgaengig'],
  [/^zurück\b/, 'zurueck'],
  [/bearbeiten/, 'stift'],
  [/speicher/, 'speichern'],
  [/lösch|entfern|verwerfen|leeren/, 'papierkorb'],
  [/abbrech|(^|\s)schließen|absag|abgesagt|ablehn|widerruf|storno|nicht mehr aktiv|lösen|^nein\b|ausblenden/, 'kreuz'],
  [/such/, 'lupe'],
  [/kopier/, 'kopieren'],
  [/neu (rechnen|laden)|umstellen/, 'neuladen'],
  [/archiv/, 'archiv'],
  [/whatsapp/, 'whatsapp'],
  [/outlook|mail|entwurf|entwürfe/, 'email'],
  [/senden/, 'senden'],
  [/pdf|csv/, 'herunterladen'],
  [/muster|standard/, 'stern'],
  [/später/, 'uhr'],
  [/horizontal/, 'spalten'],
  [/vertikal/, 'zeilen'],
  [/anlegen|hinzufügen|erfassen|neue fassung/, 'plus'],
  [/\b(heute|tag|woche|monat)\b|termin|feiertag|schließtag|brückentag|zeiten/, 'kalender'],
  [/lexware|bezahlt|preis/, 'euro'],
  [/rechnung/, 'rechnung'],
  [/akte|protokoll/, 'protokoll'],
  [/rezept|zweitschrift|regelzeit|gkv/, 'rezept'],
  [/dublette/, 'dublette'],
  [/patient|kunde/, 'patient'],
  [/anzeigen|ansehen|öffnen|zeigen/, 'auge'],
  [/verschieben|weiter/, 'weiter'],
];

/** Knöpfe, die nur aus einem Zeichen bestehen: das Zeichen wird zum Symbol (die Beschriftung für Vorleser steht im aria-label) */
const ZEICHEN: Record<string, Symbol> = { '‹': 'frueher', '›': 'spaeter', '−': 'minus', '-': 'minus', '+': 'plus', '✎': 'stift', '×': 'kreuz' };

const klartext = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ').replace(/\s+/g, ' ').trim();

/** Symbol zu einer Beschriftung; ohne Treffer der Haken (Knopf: „tu es“) bzw. der Pfeil (Link: „geh dorthin“) */
export function knopfSymbol(beschriftung: string, link = false): Symbol {
  const t = beschriftung.toLowerCase();
  return REGELN.find(([muster]) => muster.test(t))?.[1] ?? (link ? 'weiter' : 'haken');
}

const KNOPF = /<(button|a|summary|span)\b([^>]*\bclass="(?:[^"]*\s)?knopf(?:\s[^"]*)?"[^>]*)>([\s\S]*?)<\/\1>/g;

/** Setzt jedem Knopf ohne eigenes Symbol eines voran – in der Größe des Knopfs (klein 16, sonst 18) */
export function knoepfeMitSymbol(html: string): string {
  return html.replace(KNOPF, (ganz, tag: string, attribute: string, innen: string) => {
    if (innen.includes('<svg')) return ganz;
    const groesse = /\bclass="[^"]*\bklein\b/.test(attribute) ? 16 : 18;
    const text = klartext(innen);
    const auf = `<${tag}${attribute}>`;
    // Nur ein Zeichen (‹ › − ✎): das Symbol ersetzt es, der Knopf wird kreisrund
    if (ZEICHEN[text]) return `<${tag}${attribute.replace(/\bclass="/, 'class="nur-symbol ')}>${symbol(ZEICHEN[text], { groesse })}</${tag}>`;
    // Blättern: „‹ zurück“ / „weiter ›“ – der Winkel wird zum Symbol, links bzw. rechts vom Wort
    if (text.startsWith('‹')) return `${auf}${symbol('frueher', { groesse })}${innen.replace('‹', '')}</${tag}>`;
    if (text.endsWith('›')) return `${auf}${innen.replace(/›(?![\s\S]*›)/, '')}${symbol('spaeter', { groesse })}</${tag}>`;
    return `${auf}${symbol(knopfSymbol(text, tag === 'a'), { groesse })} ${innen}</${tag}>`;
  });
}
