#!/usr/bin/env python3

import json
import logging
import os
from contextlib import contextmanager
from typing import Optional, Dict, Any

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from psycopg2 import pool
from psycopg2.extras import RealDictCursor

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="GeoJSON Vector Tile Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_CONFIG = {
    "host": os.getenv("DB_HOST", "localhost"),
    "port": os.getenv("DB_PORT", "5432"),
    "database": os.getenv("DB_NAME", "gis"),
    "user": os.getenv("DB_USER", "postgres"),
    "password": os.getenv("DB_PASSWORD"),
}

MIN_CONNECTIONS = int(os.getenv("DB_POOL_MIN", "2"))
MAX_CONNECTIONS = int(os.getenv("DB_POOL_MAX", "10"))

CONNECTION_POOL = None


def init_connection_pool():
    global CONNECTION_POOL
    CONNECTION_POOL = pool.ThreadedConnectionPool(
        MIN_CONNECTIONS, MAX_CONNECTIONS, **DB_CONFIG
    )
    logger.info(
        "Connection pool created: min=%s, max=%s", MIN_CONNECTIONS, MAX_CONNECTIONS
    )


def close_connection_pool():
    global CONNECTION_POOL
    if CONNECTION_POOL:
        CONNECTION_POOL.closeall()


@contextmanager
def get_db_connection():
    conn = CONNECTION_POOL.getconn()
    try:
        yield conn
    except Exception:
        if conn:
            conn.rollback()
        raise
    finally:
        if conn:
            CONNECTION_POOL.putconn(conn)


class FeatureUpdate(BaseModel):
    id: int
    geometry: Dict[str, Any]
    properties: Optional[Dict[str, Any]] = None


class FeatureCreate(BaseModel):
    geometry: Dict[str, Any]
    properties: Optional[Dict[str, Any]] = None


@app.on_event("startup")
async def startup_event():
    init_connection_pool()


@app.on_event("shutdown")
async def shutdown_event():
    close_connection_pool()


@app.get("/")
async def root():
    return {
        "message": "GeoJSON Vector Tile Server",
        "endpoints": {
            "tiles": "/tiles/{z}/{x}/{y}.pbf",
            "features": "/features/{id}",
            "create": "POST /features",
            "update": "PUT /features/{id}",
            "delete": "DELETE /features/{id}",
            "health": "GET /health",
        },
    }


@app.get("/health")
async def health_check():
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1, version()")
                result = cur.fetchone()
                return {
                    "status": "healthy",
                    "database": "connected",
                    "postgres_version": result[1] if result else "unknown",
                }
    except Exception as e:
        logger.error("Health check failed: %s", e)
        return {"status": "unhealthy", "database": "disconnected", "error": str(e)}


@app.get("/tiles/{z}/{x}/{y}.pbf")
async def get_tile(z: int, x: int, y: int):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            query = """
                SELECT ST_AsMVT(tile, 'features', 4096, 'geom', 'id')
                FROM (
                    SELECT
                        id,
                        properties,
                        ST_AsMVTGeom(
                            geom,
                            ST_TileEnvelope(%s, %s, %s),
                            4096,
                            256,
                            true
                        ) AS geom
                    FROM features
                    WHERE geom && ST_TileEnvelope(%s, %s, %s)
                ) AS tile
                WHERE geom IS NOT NULL
            """
            cur.execute(query, (z, x, y, z, x, y))
            tile_data = cur.fetchone()[0]

            if tile_data is None:
                return Response(content=b"", media_type="application/x-protobuf")

            return Response(
                content=bytes(tile_data),
                media_type="application/x-protobuf",
                headers={
                    "Content-Type": "application/x-protobuf",
                    "Access-Control-Allow-Origin": "*",
                },
            )


@app.get("/features/{feature_id}")
async def get_feature(feature_id: int):
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT 
                    id,
                    ST_AsGeoJSON(ST_Transform(geom, 4326))::json as geometry,
                    properties
                FROM features
                WHERE id = %s
            """,
                (feature_id,),
            )

            result = cur.fetchone()
            if result is None:
                raise HTTPException(status_code=404, detail="Feature not found")

            return {
                "type": "Feature",
                "id": result["id"],
                "geometry": result["geometry"],
                "properties": result["properties"],
            }


@app.post("/features")
async def create_feature(feature: FeatureCreate):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            geom_geojson = json.dumps(feature.geometry)
            properties_json = json.dumps(feature.properties or {})

            cur.execute(
                """
                INSERT INTO features (geom, properties)
                VALUES (ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326), 3857), %s)
                RETURNING id
            """,
                (geom_geojson, properties_json),
            )

            feature_id = cur.fetchone()[0]
            conn.commit()
            return {"id": feature_id, "message": "Feature created successfully"}


@app.put("/features/{feature_id}")
async def update_feature(feature_id: int, feature: FeatureUpdate):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM features WHERE id = %s", (feature_id,))
            if cur.fetchone() is None:
                raise HTTPException(status_code=404, detail="Feature not found")

            geom_geojson = json.dumps(feature.geometry)

            if feature.properties is not None:
                properties_json = json.dumps(feature.properties)
                cur.execute(
                    """
                    UPDATE features
                    SET geom = ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326), 3857),
                        properties = %s,
                        updated_at = NOW()
                    WHERE id = %s
                """,
                    (geom_geojson, properties_json, feature_id),
                )
            else:
                cur.execute(
                    """
                    UPDATE features
                    SET geom = ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326), 3857),
                        updated_at = NOW()
                    WHERE id = %s
                """,
                    (geom_geojson, feature_id),
                )

            conn.commit()
            return {"message": "Feature updated successfully"}


@app.delete("/features/{feature_id}")
async def delete_feature(feature_id: int):
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM features WHERE id = %s RETURNING id", (feature_id,)
            )
            result = cur.fetchone()
            conn.commit()

            if result is None:
                raise HTTPException(status_code=404, detail="Feature not found")

            return {"message": "Feature deleted successfully"}


@app.get("/bbox")
async def get_features_in_bbox(
    minx: float, miny: float, maxx: float, maxy: float, limit: int = 1000
):
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT 
                    id,
                    ST_AsGeoJSON(geom)::json as geometry,
                    properties
                FROM features
                WHERE geom && ST_MakeEnvelope(%s, %s, %s, %s, 4326)
                LIMIT %s
            """,
                (minx, miny, maxx, maxy, limit),
            )

            features = [
                {
                    "type": "Feature",
                    "id": row["id"],
                    "geometry": row["geometry"],
                    "properties": row["properties"],
                }
                for row in cur.fetchall()
            ]
            return {"type": "FeatureCollection", "features": features}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
