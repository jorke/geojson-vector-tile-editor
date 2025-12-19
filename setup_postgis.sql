-- Create PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- Create table for features
CREATE TABLE IF NOT EXISTS features (
    id SERIAL PRIMARY KEY,
    geom GEOMETRY(Geometry, 3857),
    properties JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create spatial index
CREATE INDEX IF NOT EXISTS features_geom_idx ON features USING GIST (geom);

-- Create index on properties for faster queries
CREATE INDEX IF NOT EXISTS features_properties_idx ON features USING GIN (properties);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update updated_at
DROP TRIGGER IF EXISTS update_features_updated_at ON features;
CREATE TRIGGER update_features_updated_at
    BEFORE UPDATE ON features
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Function to generate vector tiles
CREATE OR REPLACE FUNCTION get_tile(z integer, x integer, y integer)
RETURNS bytea AS $$
DECLARE
    result bytea;
BEGIN
    SELECT ST_AsMVT(tile, 'features', 4096, 'geom', 'id')
    INTO result
    FROM (
        SELECT
            id,
            properties,
            ST_AsMVTGeom(
                geom,
                ST_TileEnvelope(z, x, y),
                4096,
                256,
                true
            ) AS geom
        FROM features
        WHERE geom && ST_TileEnvelope(z, x, y)
    ) AS tile
    WHERE geom IS NOT NULL;

    RETURN result;
END;
$$ LANGUAGE plpgsql STABLE PARALLEL SAFE;
