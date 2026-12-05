#!/usr/bin/env bash
# ============================================================================
# Praxisdienst bereitstellen (k3s) – wiederholbar. Seit 05.12.2026 auf zwei Servern:
#
#   deploy/strato-dev.sh prod    # Produktion auf mdr-web:    Namespace praxis,      Port 3300, Tailscale :10000
#   deploy/strato-dev.sh test    # Testumgebung auf mdr-intern: Namespace praxis-test, Port 3301, Tailscale :10001
#
# ssh-Ziel: mdr-web bzw. dev-server (ssh-Name von mdr-intern); anderer Server: PRAXIS_HOST=<ssh-Name> deploy/strato-dev.sh …
#
# Beide nutzen das echte Postfach praxis@lilli-nebel.de; die Testumgebung mit harten Schranken
# (src/umgebung.ts, requirements N28): erfundene Patienten, Mails nur an TEST_ADRESSEN usw.
#
# 1. Arbeitskopie (ohne .env, .data, node_modules) zum Server, Bild dort bauen (k3s nutzt Docker)
# 2. Namespace, Secrets (aus .env; DB-Passwort einmalig erzeugt; Microsoft-Anmeldung nur beim
#    ersten Mal aus .data/token-cache.json), Datenbank, Dienst
# 3. tailscale serve des Servers: http://<server>.<tailnet>.ts.net:10000 → 127.0.0.1:3300
#
# Bauphase: Zugang über das bestehende Tailnet des Servers, nur für ERLAUBTE_NUTZER.
# Später auf den eigenen Praxis-Tailnet umhängen (requirements N27).
# ============================================================================
set -euo pipefail

ZIEL_UMGEBUNG="${1:-}"
case "$ZIEL_UMGEBUNG" in
  prod) NS=praxis;      PORT=3300; SERVE_PORT=10000; BUCHUNG_PORT=3310; BUCHUNG_SERVE=10002; UMGEBUNG="";   SERVER=mdr-web ;;
  test) NS=praxis-test; PORT=3301; SERVE_PORT=10001; BUCHUNG_PORT=3311; BUCHUNG_SERVE=10003; UMGEBUNG=test; SERVER=dev-server ;;
  *) echo "Aufruf: deploy/strato-dev.sh prod|test"; exit 1 ;;
esac
HOST="${PRAXIS_HOST:-$SERVER}"
HIER="$(cd "$(dirname "$0")/.." && pwd)"
ZIEL="praxis/PhysioPraxisManager"
FASSUNG="$(node -p "require('$HIER/package.json').version")-$(git -C "$HIER" rev-parse --short HEAD)$(git -C "$HIER" diff --quiet && git -C "$HIER" diff --cached --quiet || echo "-arbeit")"
BILD="physio-praxis-manager:$FASSUNG"

cd "$HIER"
[ -f .env ] || { echo "✗ .env fehlt"; exit 1; }
[ -s .data/token-cache.json ] || { echo "✗ .data/token-cache.json fehlt – erst npm run login"; exit 1; }
ERLAUBT="${ERLAUBTE_NUTZER:-$(grep -E '^ERLAUBTE_NUTZER=' .env | cut -d= -f2-)}"
[ -n "$ERLAUBT" ] || { echo "✗ ERLAUBTE_NUTZER leer – in .env eintragen (Tailnet-Konto, z. B. name@icloud.com)"; exit 1; }
TESTADR="$(grep -E '^TEST_ADRESSEN=' .env | cut -d= -f2- || true)"
[ "$ZIEL_UMGEBUNG" != test ] || [ -n "$TESTADR" ] || { echo "✗ TEST_ADRESSEN leer – die Testumgebung braucht sie"; exit 1; }
# Manifeste für diese Umgebung
manifest() { sed -e "s|__NS__|$NS|g" -e "s|__PORT__|$PORT|g" -e "s|__BUCHUNG_PORT__|$BUCHUNG_PORT|g" "deploy/k8s/$1"; }

echo "→ Dateien nach $HOST:$ZIEL"
ssh "$HOST" "mkdir -p '$ZIEL'"
git ls-files --cached --others --exclude-standard -z \
  | grep -zv -E '^(konzept/|deploy/|test/)' \
  | rsync -az --delete-after --from0 --files-from=- ./ "$HOST:$ZIEL/"

echo "→ Bild $BILD bauen"
# k3s läuft auf dem Server mit Docker als Laufzeit (--docker): gebaute Bilder sind sofort verfügbar
ssh "$HOST" "cd '$ZIEL' && docker build -q -t '$BILD' . >/dev/null"

echo "→ $ZIEL_UMGEBUNG: Namespace $NS und Secrets"
manifest namespace.yaml | ssh "$HOST" kubectl apply -f - >/dev/null
# Gemeinsamer Schlüssel Manager ↔ Buchungsdienst (W96): einmalig je Namespace, kommt in praxis-env und in den Buchungs-Pod
ssh "$HOST" "kubectl -n $NS get secret praxis-buchung >/dev/null 2>&1 || kubectl -n $NS create secret generic praxis-buchung --from-literal=BUCHUNG_SCHLUESSEL=\$(openssl rand -hex 24) >/dev/null"
# Werte für den Dienst – nur was er braucht, nicht die ganze .env
# Adresse im Tailnet – für Links aus Kalendereinträgen in die Praxis-Assistenz
NAME="$(ssh "$HOST" "tailscale status --json" | python3 -c 'import sys,json; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
ENV_INHALT="$({
  grep -E '^(GRAPH_TENANT_ID|GRAPH_CLIENT_ID|GRAPH_KONTO)=' .env
  echo "PRAXIS_URL=http://$NAME:$SERVE_PORT"
  echo "ERLAUBTE_NUTZER=$ERLAUBT"
  echo "PRAXIS_UMGEBUNG=$UMGEBUNG"
  echo "TEST_ADRESSEN=$TESTADR"
  # Buchungsseite (W96): eigener Dienst im selben Namespace; öffentliche Adresse vorerst die Tailnet-Adresse (A27: Funnel)
  echo "BUCHUNG_URL=http://127.0.0.1:$BUCHUNG_PORT"
  echo "BUCHUNG_OEFFENTLICHE_URL=${BUCHUNG_OEFFENTLICHE_URL:-http://$NAME:$BUCHUNG_SERVE}"
  echo "BUCHUNG_SCHLUESSEL=$(ssh "$HOST" "kubectl -n $NS get secret praxis-buchung -o jsonpath='{.data.BUCHUNG_SCHLUESSEL}' 2>/dev/null | base64 -d")"
  # Praxisname/Telefon (W89), WhatsApp (W90) und Testnummern (Schranke 8) – nur, wenn in .env gesetzt
  grep -E '^(PRAXIS_NAME|PRAXIS_TELEFON|TEST_TELEFONE|WHATSAPP_TOKEN|WHATSAPP_TELEFON_ID|WHATSAPP_APP_SECRET|WHATSAPP_VERIFY_TOKEN|ANFRAGEN_TAKT_MIN)=.+' .env || true
  # Lexware nur in der Produktion – die Testumgebung schreibt keine Rechnungen
  [ "$ZIEL_UMGEBUNG" = prod ] && grep -E '^LEXWARE_API_KEY=.+' .env || true
  # Testumgebung: erfundene Lexware-Kunden unter Patienten › „Aus Lexware“ (W99) statt echter
  [ "$ZIEL_UMGEBUNG" = test ] && echo "LEXWARE_ATTRAPPE=1" || true
})"
printf '%s\n' "$ENV_INHALT" | ssh "$HOST" "kubectl -n $NS create secret generic praxis-env --from-env-file=/dev/stdin --dry-run=client -o yaml | kubectl apply -f - >/dev/null"
# Prüfsumme der Umgebung am Pod: ändert sich nur das Secret (z. B. ERLAUBTE_NUTZER), startet der Dienst trotzdem neu
ENV_PRUEFSUMME="$(printf '%s' "$ENV_INHALT" | shasum -a 256 | cut -c1-16)"
ssh "$HOST" "kubectl -n $NS get secret praxis-db >/dev/null 2>&1 || kubectl -n $NS create secret generic praxis-db --from-literal=passwort=\$(openssl rand -hex 24) >/dev/null"
# Hauptschlüssel des Patienten-Tresors: einmalig je Umgebung, danach nie mehr neu erzeugen (§4b).
# Notfallkopie: ssh $HOST kubectl -n $NS get secret praxis-tresor -o jsonpath='{.data.PRAXIS_TRESOR_SCHLUESSEL}' | base64 -d
if ! ssh "$HOST" "kubectl -n $NS get secret praxis-tresor >/dev/null 2>&1"; then
  echo "→ Tresor-Schlüssel für $NS neu erzeugt – Notfallkopie sichern (siehe deploy/strato-dev.sh)"
  node src/cli/tresor-schluessel.ts | ssh "$HOST" "kubectl -n $NS create secret generic praxis-tresor --from-env-file=/dev/stdin >/dev/null"
fi
if ! ssh "$HOST" "kubectl -n $NS get secret praxis-anmeldung >/dev/null 2>&1"; then
  ssh "$HOST" "kubectl -n $NS create secret generic praxis-anmeldung --from-file=token-cache.json=/dev/stdin >/dev/null" < .data/token-cache.json
  echo "  Microsoft-Anmeldung übernommen"
fi

echo "→ Datenbank und Dienst"
manifest postgres.yaml | ssh "$HOST" kubectl apply -f - >/dev/null
manifest praxis.yaml | sed "s|image: BILD|image: $BILD|" | ssh "$HOST" kubectl apply -f - >/dev/null
ssh "$HOST" "kubectl -n $NS patch deployment praxis-dienst -p '{\"spec\":{\"template\":{\"metadata\":{\"annotations\":{\"praxis/env-pruefsumme\":\"$ENV_PRUEFSUMME\"}}}}}' >/dev/null"
manifest preisquellen.yaml | sed "s|image: BILD|image: $BILD|" | ssh "$HOST" kubectl apply -f - >/dev/null
manifest buchung.yaml | sed "s|image: BILD|image: $BILD|" | ssh "$HOST" kubectl apply -f - >/dev/null
ssh "$HOST" "kubectl -n $NS rollout status statefulset/praxis-db --timeout=180s && kubectl -n $NS rollout status deployment/praxis-dienst --timeout=180s && kubectl -n $NS rollout status deployment/buchung-dienst --timeout=120s"

echo "→ tailscale serve :$SERVE_PORT → 127.0.0.1:$PORT"
ssh "$HOST" "tailscale serve --bg --http=$SERVE_PORT http://127.0.0.1:$PORT >/dev/null"
# Buchungsseite im Tailnet (öffentlich erst mit `tailscale funnel`, A27 – nur nach Freigabe)
ssh "$HOST" "tailscale serve --bg --http=$BUCHUNG_SERVE http://127.0.0.1:$BUCHUNG_PORT >/dev/null"
echo "✓ $ZIEL_UMGEBUNG – Praxisdienst $FASSUNG: http://$NAME:$SERVE_PORT/  (nur für: $ERLAUBT) · Buchungsseite: http://$NAME:$BUCHUNG_SERVE/"
