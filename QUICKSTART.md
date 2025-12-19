# Quick Start Guide

## Option 1: Docker Compose (Recommended)

```bash
# 1. Start services
docker-compose up -d

# 2. Wait for services to be ready (about 10 seconds)
docker-compose logs -f

# 3. Load your GeoJSON data
docker exec geojson_api python load_geojson.py /path/to/your/data.geojson --password postgres

# 4. Open index.html in your browser
# The map will connect to http://localhost:8000
```

## Option 2: Manual Setup

```bash
# 1. Setup database
createdb gis
psql gis < setup_postgis.sql

# 2. Install Python dependencies
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 3. Load data
python load_geojson.py your_data.geojson --password your_db_password

# 4. Start server
export DB_PASSWORD=your_db_password
python server.py

# 5. Open index.html in browser
```

## First Steps

1. **Pan/Zoom**: Navigate the map to see your vector tile data (blue)
2. **Select Mode**: Default mode - click features to select, drag vertices to edit
3. **Draw Mode**: Click Point/Line/Polygon buttons to create new features
4. **Snapping**: Toggle on/off, adjust tolerance with slider
5. **Delete**: Select a feature and press Delete/Backspace key

## Testing the Setup

```bash
# Test tile endpoint
curl http://localhost:8000/tiles/0/0/0.pbf

# Test API root
curl http://localhost:8000/

# Get features in bbox
curl "http://localhost:8000/bbox?minx=-180&miny=-90&maxx=180&maxy=90&limit=10"
```

## Performance Tips

- **Zoom in** before editing for better performance
- **Reduce snap tolerance** (5px) for large datasets
- **Use Select mode** when not drawing to avoid performance overhead
- **Refresh tiles** after bulk edits: `vectorTileLayer.getSource().refresh()`

## Common Issues

**Tiles not loading?**
- Check browser console (F12)
- Verify server is running: `curl http://localhost:8000/`
- Check database connection in server logs

**Slow snapping?**
- Reduce snap tolerance (5px or lower)
- Zoom in closer
- Disable snapping temporarily while drawing complex features

**Features not saving?**
- Check browser console for errors
- Verify database credentials
- Check server logs: `docker-compose logs api`
