#!/usr/bin/env bash
# Parola rămâne doar pe editor (editor.html și /api/), iar jocul se deschide fără parolă (cerut de autor).
# Atinge doar fișierul nostru din nginx; celelalte site-uri nu sunt atinse. Se poate rula de mai multe ori.
# Rulare (ca root, în Web console), după „Actualizează jocul”:
#   bash /srv/fangs-vn/app/tools/vps/parola_doar_editor.sh
set -euo pipefail

DOMENIU="visual-novel.fangs-and-honor.com"
SITE="/etc/nginx/sites-available/$DOMENIU"
COPIE="/root/$DOMENIU.inainte-de-parola-doar-editor"

opreste() { printf '\n\033[1;31mOPRIT: %s\033[0m\n' "$*"; exit 1; }
gata() { printf '\033[1;32m    %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] || opreste "Rulează scriptul ca root."
[ -f "$SITE" ] || opreste "Nu găsesc $SITE."
# Dacă nginx are deja o problemă, nu schimbăm nimic: altfel n-am ști cine a stricat-o
nginx -t >/dev/null 2>&1 || opreste "nginx -t dă deja eroare, înainte de orice schimbare. Nu ating nimic."

if grep -q "location = /editor.html" "$SITE"; then
  gata "Parola e deja doar pe editor. Nu mai e nimic de făcut."
  exit 0
fi

cp -p "$SITE" "$COPIE"

# Certbot a scris și el în fișier (HTTPS), deci nu-l rescriem: scoatem parola din „location /” și punem
# înaintea lui două locații cu parolă, cu aceleași setări de proxy ca el
python3 - "$SITE" <<'PY'
import re, sys
cale = sys.argv[1]
linii = open(cale, encoding='utf-8').read().split('\n')
iesire, i, schimbat = [], 0, 0
while i < len(linii):
    m = re.match(r'^(\s*)location / \{\s*$', linii[i])
    if not m:
        iesire.append(linii[i]); i += 1; continue
    ind = m.group(1)
    j, corp = i + 1, []
    while not re.match(r'^\s*\}\s*$', linii[j]):
        corp.append(linii[j]); j += 1
    parola = [l for l in corp if re.match(r'^\s*auth_basic(_user_file)?\s', l) and 'auth_basic off' not in l]
    rest = [l for l in corp if l not in parola]
    if not parola:
        sys.exit('În „location /” nu e nicio parolă; nu știu ce fișier de parole folosește.')
    for antet in ('location = /editor.html {', 'location ^~ /api/ {'):
        iesire += [ind + antet] + parola + rest + [ind + '}', '']
    # Jocul e public acum, dar nu-l vrem în motoarele de căutare (ales de Claude)
    iesire += [linii[i], ind + '    add_header X-Robots-Tag "noindex, nofollow" always;'] + rest + [linii[j]]
    i, schimbat = j + 1, schimbat + 1
if not schimbat:
    sys.exit('Nu găsesc „location /” în fișier.')
open(cale, 'w', encoding='utf-8').write('\n'.join(iesire))
PY

if ! nginx -t >/dev/null 2>&1; then
  cp -p "$COPIE" "$SITE"
  nginx -t || true
  opreste "Configurația nouă nu trece nginx -t. Am pus la loc fișierul vechi, totul merge ca înainte."
fi
systemctl reload nginx
sleep 1

cod() { curl -sk -o /dev/null -w '%{http_code}' --resolve "$DOMENIU:443:127.0.0.1" "https://$DOMENIU$1" || true; }
JOC=$(cod /); EDITOR=$(cod /editor.html); API=$(cod /api/stare)
echo "    Jocul: $JOC (trebuie 200), editorul: $EDITOR (trebuie 401), API: $API (trebuie 401)"
if [ "$JOC" = 200 ] && [ "$EDITOR" = 401 ] && [ "$API" = 401 ]; then
  gata "Gata: jocul e fără parolă, editorul cere parola."
else
  echo "Ceva nu arată cum trebuie. Copia fișierului vechi: $COPIE"
  echo "Ca să revii la cum era: cp -p $COPIE $SITE && nginx -t && systemctl reload nginx"
fi
