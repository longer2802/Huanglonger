"""
國道先知：從 OpenStreetMap 台灣圖資抽出國道、快速公路與匝道（離線預處理）。

輸入：Geofabrik taiwan-latest.osm.pbf（ODbL 授權）
輸出：freeway-ways.json.gz
  ways:      highway=motorway|motorway_link|trunk|trunk_link 的路段（保留節點編號，才能建立有向拓撲）
  junctions: highway=motorway_junction 交流道節點（名稱、里程編號）
"""
import gzip
import json
import sys

import osmium

KEEP = {"motorway", "motorway_link", "trunk", "trunk_link"}
TAGS = ["highway", "ref", "name", "name:en", "oneway", "junction", "destination", "destination:ref", "maxspeed", "lanes", "layer", "bridge", "tunnel", "access", "motor_vehicle", "toll"]


class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways = []
        self.junctions = {}

    def node(self, n):
        if n.tags.get("highway") == "motorway_junction":
            self.junctions[n.id] = {"name": n.tags.get("name"), "ref": n.tags.get("ref"), "lon": round(n.location.lon, 6), "lat": round(n.location.lat, 6)}

    def way(self, w):
        if w.tags.get("highway") not in KEEP:
            return
        try:
            coords = [[round(nd.location.lon, 6), round(nd.location.lat, 6)] for nd in w.nodes]
        except osmium.InvalidLocationError:
            return
        self.ways.append({"id": w.id, "tags": {k: w.tags.get(k) for k in TAGS if w.tags.get(k) is not None}, "nodes": [nd.ref for nd in w.nodes], "coords": coords})


h = H()
h.apply_file(sys.argv[1], locations=True)
used = {n for w in h.ways for n in w["nodes"]}
junctions = {k: v for k, v in h.junctions.items() if k in used}
with gzip.open(sys.argv[2], "wt", encoding="utf-8") as f:
    json.dump({"source": "OpenStreetMap contributors (ODbL) via Geofabrik", "ways": h.ways, "junctions": junctions}, f, ensure_ascii=False, separators=(",", ":"))
print(f"ways={len(h.ways)} junctions={len(junctions)}")
