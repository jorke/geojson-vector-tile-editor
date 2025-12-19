#!/usr/bin/env python3
"""
Load GeoJSON files into PostGIS
Usage: python load_geojson.py input.geojson
"""

import sys
import json
import psycopg2
from psycopg2.extras import execute_batch

# Database connection settings
DB_CONFIG = {
    "dbname": "gis",
    "user": "postgres",
    "password": "postgres",
    "host": "localhost",
    "port": 5432,
}


def load_geojson(filepath):
    """Load GeoJSON file into PostGIS"""

    # Read GeoJSON file
    with open(filepath, "r") as f:
        geojson = json.load(f)

    # Connect to database
    conn = psycopg2.connect(**DB_CONFIG)
    cur = conn.cursor()

    features = geojson.get("features", [])
    print(f"Loading {len(features)} features...")

    # Prepare batch insert with SRID 3857 conversion
    insert_query = """
        INSERT INTO features (geom, properties)
        VALUES (ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326), 3857), %s)
    """

    batch_data = []
    for feature in features:
        geom_json = json.dumps(feature["geometry"])
        properties = json.dumps(feature.get("properties", {}))
        batch_data.append((geom_json, properties))

    # Batch insert for performance
    execute_batch(cur, insert_query, batch_data, page_size=1000)

    conn.commit()
    print(f"Successfully loaded {len(features)} features")

    cur.close()
    conn.close()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python load_geojson.py input.geojson")
        sys.exit(1)

    load_geojson(sys.argv[1])
