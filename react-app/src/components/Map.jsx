import { useRef, useEffect } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import { fromLonLat } from 'ol/proj';
import MapLayers from './MapLayers';
import 'ol/ol.css';
import './Map.css';

export default function MapComponent({ onMapReady }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    if (!mapRef.current) return;

    // Initialize layers
    const { baseLayer, vectorTileLayer } = MapLayers();

    // Create map instance
    const map = new Map({
      target: mapRef.current,
      layers: [baseLayer, vectorTileLayer],
      view: new View({
        center: fromLonLat([149.196, -32.873]),
        zoom: 7
      })
    });

    mapInstanceRef.current = map;

    // Notify parent component
    if (onMapReady) {
      onMapReady({ map, vectorTileLayer });
    }

    // Cleanup
    return () => {
      map.setTarget(null);
    };
  }, [onMapReady]);

  return <div ref={mapRef} className="map-container" />;
}
