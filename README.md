# GeoJSON Vector Tile Editor with PostGIS

Complete solution for loading large GeoJSON datasets into PostGIS, serving them as vector tiles, and editing with snapping functionality.

## Features

- **Vector Tile Serving**: Efficient rendering of thousands to hundreds of thousands of features
- **PostGIS Backend**: Optimized spatial indexing and tile generation
- **Real-time Editing**: Immediate save-back to database on geometry modifications
- **Smart Snapping**: RBush spatial indexing for performant snapping on large datasets
- **OpenLayers Client**: Full-featured map editor with draw, modify, and delete tools

## Architecture

```
GeoJSON Files → PostGIS (with spatial index)
                    ↓
            FastAPI Server (Python)
            - Vector Tiles (MVT)
            - REST API for edits
                    ↓
            OpenLayers Client
            - Vector tile display
            - Editing with snapping
            - Immediate save-back
```

## Prerequisites

- PostgreSQL 13+ with PostGIS extension
- Python 3.8+
- Node.js (optional, for serving static files)

## Setup

### 1. Database Setup

Create a PostgreSQL database with PostGIS:

```bash
# Create database
createdb gis

# Connect and enable PostGIS
psql gis
```

In psql:
```sql
CREATE EXTENSION postgis;
\q
```

Run the setup script:
```bash
psql gis < setup_postgis.sql
```

This creates:
- `features` table with geometry column and JSONB properties
- Spatial indexes for efficient queries
- MVT tile generation function
- Update triggers

### 2. Python Environment

```bash
# Create virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### 3. Load GeoJSON Data

```bash
python load_geojson.py your_data.geojson \
    --host localhost \
    --database gis \
    --user postgres \
    --password your_password \
    --table features \
    --batch-size 1000
```

Options:
- `--clear`: Truncate table before loading
- `--batch-size`: Number of features to insert at once (default: 1000)

For very large files (100k+ features), increase batch size:
```bash
python load_geojson.py large_data.geojson \
    --password your_password \
    --batch-size 5000
```

### 4. Start the Server

```bash
# Set database credentials (optional, defaults to localhost)
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=gis
export DB_USER=postgres
export DB_PASSWORD=your_password

# Start FastAPI server
python server.py
```

Server runs on `http://localhost:8000`

### 5. Open the Client

Simply open `index.html` in a web browser, or serve it with a local server:

```bash
# Python
python -m http.server 8080

# Or with Node.js
npx serve .
```

Then open `http://localhost:8080`

## Usage

### Map Controls

- **Select/Edit**: Click to select features, drag vertices to modify
- **Draw Point/Line/Polygon**: Click to draw new features
- **Delete**: Select a feature and press `Delete` or `Backspace`
- **Snapping**: Toggle and adjust tolerance (0-30 pixels)

### Editing Workflow

1. Features are displayed as vector tiles (blue)
2. Click "Select/Edit" to modify existing features
3. Drag vertices to reshape - saves automatically
4. Or draw new features - saves automatically on completion
5. Vector tiles refresh to show changes

### Snapping

Snapping uses a viewport-based loading strategy:
- Loads up to 5000 features in current view for snapping
- Uses RBush spatial index for fast nearest-neighbor queries
- Adjustable tolerance (0-30 pixels)
- Snaps to both vertices and edges

## API Endpoints

### Tiles
- `GET /tiles/{z}/{x}/{y}.pbf` - Mapbox Vector Tile

### Features
- `GET /features/{id}` - Get single feature as GeoJSON
- `POST /features` - Create new feature
- `PUT /features/{id}` - Update feature geometry/properties
- `DELETE /features/{id}` - Delete feature
- `GET /bbox?minx=&miny=&maxx=&maxy=&limit=` - Get features in bounding box

### Example cURL Commands

```bash
# Get feature
curl http://localhost:8000/features/1

# Update feature geometry
curl -X PUT http://localhost:8000/features/1 \
  -H "Content-Type: application/json" \
  -d '{
    "id": 1,
    "geometry": {
      "type": "Point",
      "coordinates": [-122.4194, 37.7749]
    }
  }'

# Create feature
curl -X POST http://localhost:8000/features \
  -H "Content-Type: application/json" \
  -d '{
    "geometry": {
      "type": "Point",
      "coordinates": [-122.4194, 37.7749]
    },
    "properties": {
      "name": "San Francisco"
    }
  }'
```

## Performance Optimization

### For 10,000 - 50,000 features:
- Default settings work well
- Snap tolerance: 10px
- Viewport loading: 5000 features

### For 50,000 - 200,000 features:
- Reduce snap tolerance to 5px
- Consider increasing zoom level before loading
- Use geometry simplification (already enabled in tile function)

### For 200,000+ features:
- Use higher zoom levels for detailed editing
- Consider partitioning the `features` table by region:

```sql
CREATE TABLE features_partitioned (
    id SERIAL,
    geom GEOMETRY(Geometry, 4326),
    properties JSONB,
    region VARCHAR(50)
) PARTITION BY LIST (region);

CREATE TABLE features_north PARTITION OF features_partitioned FOR VALUES IN ('north');
CREATE TABLE features_south PARTITION OF features_partitioned FOR VALUES IN ('south');
```

### Monitoring Performance

```sql
-- Check index usage
SELECT 
    schemaname,
    tablename,
    indexname,
    idx_scan,
    idx_tup_read,
    idx_tup_fetch
FROM pg_stat_user_indexes
WHERE tablename = 'features';

-- Check table size
SELECT 
    pg_size_pretty(pg_total_relation_size('features')) as total_size,
    pg_size_pretty(pg_relation_size('features')) as table_size,
    pg_size_pretty(pg_total_relation_size('features') - pg_relation_size('features')) as index_size;
```

## Troubleshooting

### Vector tiles not showing
- Check browser console for tile loading errors
- Verify PostGIS function: `SELECT get_tile(0, 0, 0);`
- Check CORS headers in server response

### Snapping not working
- Verify snap features are loaded (check browser console)
- Increase snap tolerance
- Zoom in closer to features

### Slow performance
- Reduce viewport bbox query limit (default: 5000)
- Decrease snap tolerance
- Use higher zoom levels
- Run `VACUUM ANALYZE features;`

### Save errors
- Check database connection in server logs
- Verify feature has valid geometry
- Check PostgreSQL logs for errors

## Database Maintenance

```bash
# Vacuum and analyze regularly
psql gis -c "VACUUM ANALYZE features;"

# Reindex if needed
psql gis -c "REINDEX TABLE features;"

# Check for invalid geometries
psql gis -c "SELECT id FROM features WHERE NOT ST_IsValid(geom);"

# Fix invalid geometries
psql gis -c "UPDATE features SET geom = ST_MakeValid(geom) WHERE NOT ST_IsValid(geom);"
```

## Extending

### Add attribute editing
Modify the client to include a form for editing properties:

```javascript
// In the select interaction
selectInteraction.on('select', (event) => {
    if (event.selected.length > 0) {
        const feature = event.selected[0];
        const props = feature.getProperties();
        // Show form with properties
        // On form submit, call saveFeature(feature, false)
    }
});
```

### Add authentication
Add JWT authentication to the FastAPI server:

```python
from fastapi.security import HTTPBearer
security = HTTPBearer()

@app.get("/tiles/{z}/{x}/{y}.pbf", dependencies=[Depends(security)])
async def get_tile(z: int, x: int, y: int):
    # ...
```

### Custom styling
Modify the vector tile layer style in `index.html`:

```javascript
style: function(feature) {
    // Style based on properties
    const type = feature.get('type');
    return new ol.style.Style({
        stroke: new ol.style.Stroke({
            color: type === 'highway' ? '#FF0000' : '#3399CC',
            width: 2
        })
    });
}
```

## License

MIT
