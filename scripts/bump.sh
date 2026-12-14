#!/usr/bin/env bash
# Setzt eine neue App-Version (Zeitstempel) in js/version.js und als Cache-Name in sw.js.
# Neuer Cache-Name = Browser installieren den Service Worker neu und laden alle Dateien frisch.
# Wird von tests/run.sh automatisch aufgerufen, sobald App-Dateien gegenüber dem letzten Commit geändert sind.
set -euo pipefail
cd "$(dirname "$0")/.."
V=$(TZ=Europe/Berlin date +%Y%m%d%H%M)
perl -pi -e "s/VERSION = '\d+'/VERSION = '$V'/" js/version.js
perl -pi -e "s/'lembas-\d+'/'lembas-$V'/" sw.js
echo "Version: $V"
