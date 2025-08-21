#!/usr/bin/env bash
set -e
DUR=30

while [[ "$#" -gt 0 ]]; do
  case $1 in
    --duration) DUR="$2"; shift;;
  esac
  shift || true
done

echo "Starting benchmark for ${DUR}s (server mode)"
curl -s "http://localhost:3000/bench/start?duration=${DUR}" > /dev/null || true
echo "⏳ Wait ${DUR}s then check metrics.json in project root."
