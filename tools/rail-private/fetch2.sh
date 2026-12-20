#!/bin/bash
cd "$(dirname "$0")"
for R in "kanto:34.85,138.75,36.95,140.95" "kansai:33.40,134.40,35.80,136.95"; do n=${R%%:*}; b=${R#*:}
  Q="[out:json][timeout:300];way[\"railway\"~\"^(rail|subway|light_rail|monorail|narrow_gauge|tram)$\"][\"name\"][!\"service\"]($b);out tags geom;node[\"railway\"~\"^(station|halt|tram_stop)$\"]($b);out;"
  w=20
  for i in 1 2 3 4 5 6 7; do
    curl -s -m 330 -A "tabimap-build/1.0" --data-urlencode "data=$Q" https://overpass-api.de/api/interpreter -o $n-ways.json
    if head -c 20 $n-ways.json | grep -q '{'; then echo "$n ok $(wc -c <$n-ways.json)"; continue 2; fi
    sleep $w; w=$((w*2))
  done
  echo "$n FAILED"
done
