#!/bin/bash
cd "$(dirname "$0")"
python3 -m http.server 4174 >/tmp/glitch-a-bordo-demo.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null' EXIT
sleep 2
if command -v open >/dev/null 2>&1; then
  open "http://localhost:4174/?demo=1"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:4174/?demo=1"
else
  printf 'Abre http://localhost:4174/?demo=1 en tu navegador.\n'
fi
wait "$SERVER_PID"
