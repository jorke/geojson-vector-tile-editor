import { useEffect, useState } from 'react';
import { toLonLat } from 'ol/proj';
import './FeatureInfo.css';

export default function FeatureHoverInfo({ map, vectorTileLayer }) {
  const [hoveredFeatures, setHoveredFeatures] = useState([]);
  const [hoverCoordinates, setHoverCoordinates] = useState(null);

  useEffect(() => {
    if (!map || !vectorTileLayer) return;

    const handlePointerMove = (event) => {
      const pixel = map.getEventPixel(event.originalEvent);
      const features = [];

      // Get features from vector tile layer at the pixel
      map.forEachFeatureAtPixel(pixel, (feature, layer) => {
        if (layer === vectorTileLayer) {
          features.push({
            id: feature.getId(),
            properties: feature.getProperties(),
            geometry: feature.getGeometry()?.getType()
          });
        }
      });

      setHoveredFeatures(features);
      
      // Get map coordinates
      const coordinate = map.getCoordinateFromPixel(pixel);
      const lonLat = toLonLat(coordinate);
      setHoverCoordinates({
        lon: lonLat[0].toFixed(6),
        lat: lonLat[1].toFixed(6),
        pixel: pixel
      });

      // Change cursor style when hovering over features
      map.getTargetElement().style.cursor = features.length > 0 ? 'pointer' : '';
    };

    map.on('pointermove', handlePointerMove);

    return () => {
      map.un('pointermove', handlePointerMove);
      map.getTargetElement().style.cursor = '';
    };
  }, [map, vectorTileLayer]);

  if (!hoveredFeatures || hoveredFeatures.length === 0) return null;

  return (
    <div className="feature-info">
      <div className="feature-info-header">
        <strong>Hovered Features ({hoveredFeatures.length})</strong>
        {hoverCoordinates && (
          <div className="coordinates">
            Lon: {hoverCoordinates.lon}, Lat: {hoverCoordinates.lat}
          </div>
        )}
      </div>
      <div className="feature-info-content">
        {hoveredFeatures.map((feature, index) => (
          <div key={index} className="feature-item">
            <div className="feature-id">
              <strong>ID:</strong> {feature.id || 'N/A'}
            </div>
            <div className="feature-geometry">
              <strong>Type:</strong> {feature.geometry || 'Unknown'}
            </div>
            {feature.properties && Object.keys(feature.properties).length > 0 && (
              <div className="feature-properties">
                <strong>Properties:</strong>
                <ul>
                  {Object.entries(feature.properties)
                    .filter(([key]) => key !== 'geometry')
                    .map(([key, value]) => (
                      <li key={key}>
                        <span className="prop-key">{key}:</span>{' '}
                        <span className="prop-value">
                          {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
