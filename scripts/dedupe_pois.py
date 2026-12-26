#!/usr/bin/env python3
"""Dedupe POI ganda di web/data/pois.geojson (hasil tarikan OSM).

Dua titik digabung bila jarak <=30 m dan nama mirip (sama, satu memuat
yang lain, atau overlap token khas >=50%), atau koordinat persis sama
dan kategori sama. Record lebih kaya field yang dipertahankan, field
yang hilang diisi dari record yang dibuang. POI yang duplikat dengan
dataset kurasi (dataset.geojson) dibuang, kurasi menang.
Jalankan: python3 scripts/dedupe_pois.py [--dry-run]
"""
import json, math, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POIS = ROOT / "web/data/pois.geojson"
CURATED = ROOT / "web/data/dataset.geojson"
RADIUS_M = 30
GENERIC = {"apotek","klinik","rsud","rs","rumah","sakit","masjid","musholla","mushola",
 "sd","smp","sma","smk","smkn","sman","smpn","sdn","mi","mts","ma","tk","paud",
 "negeri","swasta","kantor","desa","kecamatan","kabupaten","rembang","toko","warung",
 "hotel","penginapan","pasar","bank","atm","spbu","pertamina","gereja","vihara","pura",
 "mushola","supermarket","minimarket","swalayan","makan","minum","al","an","ar","as","at","az","dan","di","ke","the","of"}

def tokens(name):
    return [t for t in re.split(r"[^a-z0-9]+", name.lower()) if t]

def distinctive(name):
    return {t for t in tokens(name) if t not in GENERIC and not t.isdigit()}

DIRECTION = {"timur","barat","utara","selatan","utama","samping"}
def similar(a, b, d=0):
    ta, tb = tokens(a), tokens(b)
    if (set(ta) & DIRECTION) != (set(tb) & DIRECTION):
        return False
    if ta == tb:
        # nama generik murni ("Toko", "Mushola") hanya digabung bila sangat dekat
        return bool(distinctive(a)) or d <= 15
    da, db = distinctive(a), distinctive(b)
    if not da or not db:
        return False
    if da <= db or db <= da:
        return True
    return len(da & db) / min(len(da), len(db)) >= 0.5 and len(da & db) >= 2

def dist_m(f1, f2):
    (x1, y1), (x2, y2) = f1["geometry"]["coordinates"], f2["geometry"]["coordinates"]
    return math.hypot((x1 - x2) * 111320 * math.cos(math.radians(y1)), (y1 - y2) * 110540)

def richness(f):
    p = f["properties"]
    return (sum(1 for v in p.values() if v), len(p.get("nama", "")))

def main():
    dry = "--dry-run" in sys.argv
    pois = json.loads(POIS.read_text())
    curated = json.loads(CURATED.read_text())["features"]
    feats = pois["features"]
    parent = list(range(len(feats)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    borderline = []
    for i in range(len(feats)):
        for j in range(i + 1, len(feats)):
            d = dist_m(feats[i], feats[j])
            if d > RADIUS_M:
                continue
            a, b = feats[i]["properties"], feats[j]["properties"]
            same_spot = d <= 2 and a.get("kategori") == b.get("kategori")
            if same_spot or similar(a["nama"], b["nama"], d):
                parent[find(j)] = find(i)
            elif distinctive(a["nama"]) & distinctive(b["nama"]):
                borderline.append((round(d), a["nama"], b["nama"]))
    groups = {}
    for i in range(len(feats)):
        groups.setdefault(find(i), []).append(i)
    kept, merged = [], []
    for idxs in groups.values():
        idxs.sort(key=lambda i: richness(feats[i]), reverse=True)
        win = feats[idxs[0]]
        for i in idxs[1:]:
            for k, v in feats[i]["properties"].items():
                win["properties"].setdefault(k, v)
            merged.append((win["properties"]["nama"], feats[i]["properties"]["nama"],
                           round(dist_m(win, feats[i]))))
        kept.append(win)
    dropped_curated, near_curated = [], []
    final = []
    for f in kept:
        hit = None
        for c in curated:
            d = dist_m(f, c)
            if d <= RADIUS_M and similar(f["properties"]["nama"], c["properties"]["nama"], d):
                hit = c; break
            if d <= 200 and similar(f["properties"]["nama"], c["properties"]["nama"], d):
                near_curated.append((round(d), f["properties"]["nama"], c["properties"]["nama"]))
        if hit:
            dropped_curated.append((hit["properties"]["nama"], f["properties"]["nama"]))
        else:
            final.append(f)
    print(f"sebelum {len(feats)} sesudah {len(final)} digabung {len(merged)} "
          f"duplikat-kurasi {len(dropped_curated)}")
    for k, dname, d in merged:
        print(f"  MERGE {d}m: simpan {k!r} buang {dname!r}")
    for k, dname in dropped_curated:
        print(f"  KURASI MENANG: simpan {k!r} buang POI {dname!r}")
    print("borderline (dekat, ada token sama, TIDAK digabung):")
    for d, a, b in sorted(borderline)[:30]:
        print(f"  {d}m: {a!r} vs {b!r}")
    print("mirip kurasi 30-200m (tidak dibuang):")
    for d, a, b in sorted(near_curated)[:20]:
        print(f"  {d}m: POI {a!r} vs kurasi {b!r}")
    if not dry:
        pois["features"] = final
        POIS.write_text(json.dumps(pois, ensure_ascii=False, separators=(",", ":")))
        print("ditulis ke", POIS)

if __name__ == "__main__":
    main()
