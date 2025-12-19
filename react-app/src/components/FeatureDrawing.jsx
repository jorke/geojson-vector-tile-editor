import { useEffect, useState, useRef } from 'react';
import { Draw, Snap } from 'ol/interaction';
import { Vector as VectorLayer } from 'ol/layer';
import { Vector as VectorSource } from 'ol/source';
import { Style, Stroke, Fill, Circle } from 'ol/style';
import { GeoJSON } from 'ol/format';

import Feature from 'ol/Feature';
import { Point } from 'ol/geom';
import RBush from 'rbush';

const API_BASE_URL = '/api';

export default function FeatureDrawing({ map, vectorTileLayer, drawMode, onDrawModeChange }) {
  const [drawLayer, setDrawLayer] = useState(null);
  const [snapLayer, setSnapLayer] = useState(null);
  const drawInteractionRef = useRef(null);
  const snapInteractionRef = useRef(null);
  const allFeaturesRef = useRef([]);
  const spatialIndexRef = useRef(new RBush());

  // Create draw and snap layers
  useEffect(() => {
    if (!map) return;

    const drawLyr = new VectorLayer({
      source: new VectorSource(),
      style: new Style({
        stroke: new Stroke({
          color: '#00FF00',
          width: 2
        }),
        fill: new Fill({
          color: 'rgba(0, 255, 0, 0.2)'
        }),
        image: new Circle({
          radius: 6,
          fill: new Fill({
            color: '#00FF00'
          }),
          stroke: new Stroke({
            color: '#fff',
            width: 2
          })
        })
      }),
      zIndex: 50
    });

    const snapLyr = new VectorLayer({
      source: new VectorSource(),
      style: new Style({
        stroke: new Stroke({
          color: 'rgba(255, 0, 0, 0.8)',
          width: 2
        }),
        image: new Circle({
          radius: 4,
          fill: new Fill({
            color: 'rgba(255, 0, 0, 0.8)'
          })
        })
      }),
      visible: true,  // Make visible for debugging
      zIndex: 49
    });

    map.addLayer(snapLyr);
    map.addLayer(drawLyr);
    setSnapLayer(snapLyr);
    setDrawLayer(drawLyr);

    return () => {
      map.removeLayer(drawLyr);
      map.removeLayer(snapLyr);
    };
  }, [map]);

  // Build spatial index from all visible features
  const buildSpatialIndex = () => {
    if (!map || !vectorTileLayer) return;
    
    console.log('Building spatial index...');
    spatialIndexRef.current.clear();
    allFeaturesRef.current = [];
    
    const size = map.getSize();
    const addedCoords = new Set();
    
    // Sample to extract coordinates
    for (let x = 0; x < size[0]; x += 80) {
      for (let y = 0; y < size[1]; y += 80) {
        const pixel = [x, y];
        
        map.forEachFeatureAtPixel(pixel, (feature, layer) => {
          if (layer === vectorTileLayer) {
            const geometry = feature.getGeometry();
            if (geometry) {
              const flatCoords = geometry.getFlatCoordinates();
              const stride = geometry.getStride();
              
              // Extract vertices
              for (let i = 0; i < flatCoords.length; i += stride * 2) {
                const x = flatCoords[i];
                const y = flatCoords[i + 1];
                const key = `${x.toFixed(0)},${y.toFixed(0)}`;
                
                if (!addedCoords.has(key)) {
                  addedCoords.add(key);
                  const pointFeature = new Feature(new Point([x, y]));
                  const extent = [x, y, x, y];
                  
                  allFeaturesRef.current.push(pointFeature);
                  spatialIndexRef.current.insert({
                    minX: extent[0],
                    minY: extent[1],
                    maxX: extent[2],
                    maxY: extent[3],
                    feature: pointFeature
                  });
                }
              }
            }
          }
        });
      }
    }
    console.log('Built spatial index with', allFeaturesRef.current.length, 'features');
  };

  // Update snap layer with visible features
  const updateSnapLayer = () => {
    if (!map || !snapLayer) return;
    
    const extent = map.getView().calculateExtent();
    const snapSource = snapLayer.getSource();
    
    console.log('Updating snap layer, extent:', extent);
    console.log('Total features in index:', allFeaturesRef.current.length);
    
    // Query spatial index for features in view
    const results = spatialIndexRef.current.search({
      minX: extent[0],
      minY: extent[1],
      maxX: extent[2],
      maxY: extent[3]
    });
    
    console.log('Found features in extent:', results.length);
    
    const visibleFeatures = results.map(r => r.feature);
    
    snapSource.clear();
    snapSource.addFeatures(visibleFeatures);
    console.log('Snap layer now has:', snapSource.getFeatures().length, 'features');
  };

  // Set up moveend listener to update snap features
  useEffect(() => {
    if (!map || !snapLayer) return;

    const handleMoveEnd = () => {
      updateSnapLayer();
    };

    map.on('moveend', handleMoveEnd);

    return () => {
      map.un('moveend', handleMoveEnd);
    };
  }, [map, snapLayer]);

  // Handle draw mode changes
  useEffect(() => {
    if (!map || !drawLayer || !snapLayer) return;

    // Remove existing interactions
    if (drawInteractionRef.current) {
      map.removeInteraction(drawInteractionRef.current);
      drawInteractionRef.current = null;
    }
    if (snapInteractionRef.current) {
      map.removeInteraction(snapInteractionRef.current);
      snapInteractionRef.current = null;
    }

    if (drawMode) {
      // Build spatial index and update snap layer asynchronously
      setTimeout(() => {
        buildSpatialIndex();
        updateSnapLayer();
      }, 0);
      
      const draw = new Draw({
        source: drawLayer.getSource(),
        type: drawMode
      });

      // Add snap interaction
      const snap = new Snap({
        source: snapLayer.getSource(),
        pixelTolerance: 20,
        vertex: true,
        edge: false
      });

      draw.on('drawend', async (event) => {
        const feature = event.feature;
        const geometry = feature.getGeometry();
        
        try {
          const format = new GeoJSON();
          const geojson = format.writeGeometryObject(geometry, {
            featureProjection: 'EPSG:3857',
            dataProjection: 'EPSG:4326'
          });

          const response = await fetch(`${API_BASE_URL}/features`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              geometry: geojson,
              properties: {}
            })
          });

          if (response.ok) {
            // Clear the draw layer and refresh tiles
            drawLayer.getSource().clear();
            vectorTileLayer.getSource().refresh();
            // Rebuild spatial index after new feature
            setTimeout(() => {
              buildSpatialIndex();
              updateSnapLayer();
            }, 500);
          } else {
            console.error('Failed to save feature');
          }
        } catch (error) {
          console.error('Error saving feature:', error);
        }
      });

      drawInteractionRef.current = draw;
      snapInteractionRef.current = snap;
      map.addInteraction(draw);
      map.addInteraction(snap);
    }

    return () => {
      if (drawInteractionRef.current) {
        map.removeInteraction(drawInteractionRef.current);
      }
      if (snapInteractionRef.current) {
        map.removeInteraction(snapInteractionRef.current);
      }
    };
  }, [map, drawLayer, snapLayer, drawMode, vectorTileLayer]);



  return (
    <div style={{
      position: 'absolute',
      top: '10px',
      left: '10px',
      background: 'white',
      padding: '10px',
      borderRadius: '4px',
      boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
      zIndex: 1000
    }}>
      <div style={{ marginBottom: '5px', fontWeight: 'bold' }}>Draw Tools</div>
      <button
        onClick={() => onDrawModeChange(null)}
        style={{
          padding: '5px 10px',
          margin: '2px',
          background: drawMode === null ? '#4CAF50' : '#fff',
          color: drawMode === null ? '#fff' : '#000',
          border: '1px solid #ccc',
          borderRadius: '3px',
          cursor: 'pointer'
        }}
      >
        Select
      </button>
      <button
        onClick={() => onDrawModeChange('Point')}
        style={{
          padding: '5px 10px',
          margin: '2px',
          background: drawMode === 'Point' ? '#4CAF50' : '#fff',
          color: drawMode === 'Point' ? '#fff' : '#000',
          border: '1px solid #ccc',
          borderRadius: '3px',
          cursor: 'pointer'
        }}
      >
        Point
      </button>
      <button
        onClick={() => onDrawModeChange('LineString')}
        style={{
          padding: '5px 10px',
          margin: '2px',
          background: drawMode === 'LineString' ? '#4CAF50' : '#fff',
          color: drawMode === 'LineString' ? '#fff' : '#000',
          border: '1px solid #ccc',
          borderRadius: '3px',
          cursor: 'pointer'
        }}
      >
        Line
      </button>
      <button
        onClick={() => onDrawModeChange('Polygon')}
        style={{
          padding: '5px 10px',
          margin: '2px',
          background: drawMode === 'Polygon' ? '#4CAF50' : '#fff',
          color: drawMode === 'Polygon' ? '#fff' : '#000',
          border: '1px solid #ccc',
          borderRadius: '3px',
          cursor: 'pointer'
        }}
      >
        Polygon
      </button>
    </div>
  );
}
