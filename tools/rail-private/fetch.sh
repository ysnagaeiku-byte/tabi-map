#!/bin/bash
cd "$(dirname "$0")"
for R in "kanto:34.85,138.75,36.95,140.95" "kansai:33.40,134.40,35.80,136.50"; do n=${R%%:*}; b=${R#*:}
  Q="[out:json][timeout:300];rel[\"type\"=\"route\"][\"route\"~\"^(train|subway|light_rail|monorail|tram)$\"]($b)->.r;.r out body;node(r.r);out;way(r.r:\"platform\");out center tags;"
  w=20
  for i in 1 2 3 4 5 6 7; do
    for U in https://overpass-api.de/api/interpreter https://overpass.private.coffee/api/interpreter; do
      curl -s -m 330 -A "tabimap-build/1.0" --data-urlencode "data=$Q" $U -o $n-full.json
      if head -c 20 $n-full.json | grep -q '{'; then echo "$n ok $(wc -c <$n-full.json) $U"; continue 3; fi
    done
    sleep $w; w=$((w*2))
  done
  echo "$n FAILED"
done
