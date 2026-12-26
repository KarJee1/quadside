#!/usr/bin/env python3
"""Builds data/<campus>/streets.json from Overture Maps (roads © OpenStreetMap contributors, ODbL).

Usage: python3 scripts/build-map.py <campus id> [...]      needs: pip install pyarrow shapely
Reads the campus center from data/campuses.json. Works on any US campus, so adding one needs no manual map work.
"""
import json, math, os, re, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pafs
import shapely
from shapely.ops import linemerge

RELEASE = '2026-12-16.0'
KIND = {**dict.fromkeys(['motorway', 'trunk', 'primary'], 'major'), **dict.fromkeys(['secondary', 'tertiary'], 'art'),
        **dict.fromkeys(['residential', 'unclassified', 'living_street'], 'local')}
SHORT = {'Northwest': 'NW', 'Northeast': 'NE', 'Southwest': 'SW', 'Southeast': 'SE', 'North': 'N', 'South': 'S', 'East': 'E', 'West': 'W',
         'Street': 'St', 'Avenue': 'Ave', 'Road': 'Rd', 'Drive': 'Dr', 'Boulevard': 'Blvd', 'Lane': 'Ln', 'Court': 'Ct', 'Place': 'Pl',
         'Terrace': 'Ter', 'Parkway': 'Pkwy', 'Highway': 'Hwy', 'Circle': 'Cir', 'Trail': 'Trl'}
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


DIRECTIONS = {k for k, v in SHORT.items() if v in ('N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW')}


def short(name):
    """Shorten only the leading direction, the street type and a trailing direction: "West North Street" -> "W North St", "Circle Park Drive" -> "Circle Park Dr"."""
    w = name.split()
    if len(w) < 2:
        return name
    out, end = list(w), len(w) - 1
    if w[end] in DIRECTIONS and len(w) > 2:
        out[end] = SHORT[w[end]]
        end -= 1
    if w[end] in SHORT and w[end] not in DIRECTIONS:
        out[end] = SHORT[w[end]]
    if w[0] in DIRECTIONS and end > 1:
        out[0] = SHORT[w[0]]
    return ' '.join(out)


def filesystem():
    kw = dict(anonymous=True, region='us-west-2')
    if os.environ.get('HTTPS_PROXY'):
        kw['proxy_options'] = os.environ['HTTPS_PROXY']
        ca = os.environ.get('SSL_CERT_FILE') or os.path.expanduser('~/.ccr/ca-bundle.crt')
        if os.path.exists(ca):
            kw['tls_ca_file_path'] = ca
    return pafs.S3FileSystem(**kw)


def roads(c):
    lat, lng, r = c['center']['lat'], c['center']['lng'], c['radiusMiles'] + 1.5
    dy, dx = r / 69, r / 69 / math.cos(math.radians(lat))
    f = pc.field('bbox', 'xmin') < lng + dx
    f = f & (pc.field('bbox', 'xmax') > lng - dx) & (pc.field('bbox', 'ymin') < lat + dy) & (pc.field('bbox', 'ymax') > lat - dy)
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=transportation/type=segment/', filesystem=filesystem(), format='parquet')
    return d.to_table(columns=['geometry', 'subtype', 'class', 'names', 'road_flags'], filter=f).to_pylist()


def build(c):
    lat, lng = c['center']['lat'], c['center']['lng']
    groups = {}
    for s in roads(c):
        k = KIND.get(s['class']) if s['subtype'] == 'road' else None
        if not k or any('is_link' in (x['values'] or []) for x in s['road_flags'] or []):
            continue
        g = shapely.from_wkb(s['geometry'])
        p = g.centroid
        if k == 'local' and math.hypot((p.y - lat) * 69, (p.x - lng) * 69 * math.cos(math.radians(lat))) > 2.6:
            continue
        groups.setdefault((k, short((s['names'] or {}).get('primary') or '')), []).append(g)
    out = {'major': [], 'art': [], 'local': []}
    for (k, n), gs in sorted(groups.items()):
        m = linemerge(gs) if len(gs) > 1 else gs[0]
        lines = []
        for g in getattr(m, 'geoms', [m]):
            q = g.simplify(0.00012 if k == 'local' else 0.0002)
            if q.length > 0.0004:
                lines.append([[round(y, 5), round(x, 5)] for x, y in q.coords])
        if lines:
            out[k].append([n, lines])
    path = os.path.join(root, 'data', c['id'], 'streets.json')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(out, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(c['id'], {k: len(v) for k, v in out.items()}, os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    campuses = {c['id']: c for c in json.load(open(os.path.join(root, 'data', 'campuses.json')))}
    for cid in sys.argv[1:]:
        build(campuses[cid])
