#!/bin/sh
# Renders the printed lettering of a model to transparent pictures. Usage: models/render_print.sh blue-silver
set -e
cd "$(dirname "$0")/$1/print"
for v in front:1960,1400 right:560,1400 left:560,1400 top:1960,560 back:1960,1400 door:1920,352; do
  grep -q "id=\"${v%%:*}\"" print.html || continue
  "${CHROME:-google-chrome}" --headless --no-sandbox --allow-file-access-from-files --default-background-color=00000000 \
    --virtual-time-budget=2000 --window-size="${v#*:}" --screenshot="$PWD/${v%%:*}.png" "file://$PWD/print.html#${v%%:*}" >/dev/null 2>&1
done
