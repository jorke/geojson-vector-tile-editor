import { useEffect, useState, useRef, useCallback } from 'react';
import { Vector as VectorLayer } from 'ol/layer';
import { Vector as VectorSource } from 'ol/source';
import { Style, Stroke, Fill, Circle } from 'ol/style';
import { GeoJSON } from 'ol/format';
import { Modify } from 'ol/interaction';

const API_BASE_URL = '/api';

export default function FeatureSelection({ map, vectorTileLayer, drawMode }) {
  const [selectionLayer, setSelectionLayer] = useState(null);
  const [selectedFeature, setSelectedFeature] = useState(null);
  const [isModified, setIsModified] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const modifyInteractionRef = useRef(null);

  useEffect(() => {
    if (!map) return;

    // Create a layer to display selected features
    const layer = new VectorLayer({
      source: new VectorSource(),
      style: new Style({
        stroke: new Stroke({
          color: '#FF00FF',
          width: 4
        }),
        fill: new Fill({
          color: 'rgba(255, 0, 255, 0.3)'
        }),
        image: new Circle({
          radius: 8,
          fill: new Fill({
            color: '#FF00FF'
          }),
          stroke: new Stroke({
            color: '#fff',
            width: 2
          })
        })
      }),
      zIndex: 1000,
      visible: true
    });

    map.addLayer(layer);
    setSelectionLayer(layer);

    return () => {
      map.removeLayer(layer);
    };
  }, [map]);

  // Set up modify interaction
  useEffect(() => {
    if (!map || !selectionLayer) return;

    const modify = new Modify({
      source: selectionLayer.getSource(),
      style: new Style({
        image: new Circle({
          radius: 6,
          fill: new Fill({ color: '#FF6600' }),
          stroke: new Stroke({ color: '#fff', width: 2 })
        })
      })
    });

    modify.on('modifyend', () => {
      setIsModified(true);
    });

    modifyInteractionRef.current = modify;
    map.addInteraction(modify);

    return () => {
      map.removeInteraction(modify);
      modifyInteractionRef.current = null;
    };
  }, [map, selectionLayer]);

  // Disable modify when in draw mode
  useEffect(() => {
    if (modifyInteractionRef.current) {
      modifyInteractionRef.current.setActive(!drawMode);
    }
  }, [drawMode]);

  // Handle click to select features
  useEffect(() => {
    if (!map || !vectorTileLayer || !selectionLayer) return;

    const handleClick = async (event) => {
      // Don't select if in draw mode
      if (drawMode) return;

      const pixel = map.getEventPixel(event.originalEvent);
      const source = selectionLayer.getSource();
      
      // Clear previous selection
      source.clear();
      setSelectedFeature(null);
      setIsModified(false);

      // Get clicked feature ID
      let featureId = null;
      map.forEachFeatureAtPixel(pixel, (feature, layer) => {
        if (layer === vectorTileLayer) {
          featureId = feature.getId();
          return true;
        }
      });

      if (featureId) {
        try {
          const response = await fetch(`${API_BASE_URL}/features/${featureId}`);
          
          if (response.ok) {
            const geojson = await response.json();
            
            const format = new GeoJSON();
            const feature = format.readFeature(geojson, {
              dataProjection: 'EPSG:4326',
              featureProjection: 'EPSG:3857'
            });
            
            source.addFeature(feature);
            setSelectedFeature({
              id: geojson.id,
              properties: geojson.properties
            });
          }
        } catch (error) {
          console.error('Error fetching feature:', error);
        }
      }
    };

    map.on('click', handleClick);

    return () => {
      map.un('click', handleClick);
    };
  }, [map, vectorTileLayer, selectionLayer, drawMode]);

  const handleSave = useCallback(async () => {
    if (!selectedFeature || !selectionLayer) return;

    setIsSaving(true);
    try {
      const source = selectionLayer.getSource();
      const features = source.getFeatures();
      
      if (features.length === 0) return;

      const feature = features[0];
      const format = new GeoJSON();
      const geometry = format.writeGeometryObject(feature.getGeometry(), {
        featureProjection: 'EPSG:3857',
        dataProjection: 'EPSG:4326'
      });

      const response = await fetch(`${API_BASE_URL}/features/${selectedFeature.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedFeature.id,
          geometry,
          properties: selectedFeature.properties
        })
      });

      if (response.ok) {
        setIsModified(false);
        // Refresh vector tiles
        vectorTileLayer.getSource().refresh();
      } else {
        console.error('Failed to save feature');
      }
    } catch (error) {
      console.error('Error saving feature:', error);
    } finally {
      setIsSaving(false);
    }
  }, [selectedFeature, selectionLayer, vectorTileLayer]);

  const handleCancel = useCallback(() => {
    if (!selectionLayer) return;
    selectionLayer.getSource().clear();
    setSelectedFeature(null);
    setIsModified(false);
  }, [selectionLayer]);

  const handleDelete = useCallback(async () => {
    if (!selectedFeature) return;

    if (!confirm('Delete this feature?')) return;

    setIsSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/features/${selectedFeature.id}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        selectionLayer.getSource().clear();
        setSelectedFeature(null);
        setIsModified(false);
        vectorTileLayer.getSource().refresh();
      }
    } catch (error) {
      console.error('Error deleting feature:', error);
    } finally {
      setIsSaving(false);
    }
  }, [selectedFeature, selectionLayer, vectorTileLayer]);

  if (!selectedFeature) return null;

  return (
    <div style={{
      position: 'absolute',
      bottom: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      background: 'white',
      padding: '12px 16px',
      borderRadius: '8px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
      zIndex: 1000,
      display: 'flex',
      alignItems: 'center',
      gap: '12px'
    }}>
      <span style={{ fontWeight: 500 }}>
        Feature #{selectedFeature.id}
        {isModified && <span style={{ color: '#FF6600', marginLeft: '8px' }}>• Modified</span>}
      </span>
      
      <button
        onClick={handleSave}
        disabled={!isModified || isSaving}
        style={{
          padding: '6px 12px',
          background: isModified ? '#4CAF50' : '#ccc',
          color: '#fff',
          border: 'none',
          borderRadius: '4px',
          cursor: isModified && !isSaving ? 'pointer' : 'default',
          opacity: isSaving ? 0.7 : 1
        }}
      >
        {isSaving ? 'Saving...' : 'Save'}
      </button>
      
      <button
        onClick={handleCancel}
        disabled={isSaving}
        style={{
          padding: '6px 12px',
          background: '#fff',
          color: '#333',
          border: '1px solid #ccc',
          borderRadius: '4px',
          cursor: 'pointer'
        }}
      >
        Cancel
      </button>
      
      <button
        onClick={handleDelete}
        disabled={isSaving}
        style={{
          padding: '6px 12px',
          background: '#f44336',
          color: '#fff',
          border: 'none',
          borderRadius: '4px',
          cursor: 'pointer'
        }}
      >
        Delete
      </button>
    </div>
  );
}
