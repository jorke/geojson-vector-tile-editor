import { useState, useCallback } from 'react';
import Map from './components/Map';
import FeatureHoverInfo from './components/FeatureHoverInfo';
import FeatureSelection from './components/FeatureSelection';
import FeatureDrawing from './components/FeatureDrawing';
import './App.css';

function App() {
  const [mapLayers, setMapLayers] = useState(null);
  const [drawMode, setDrawMode] = useState(null);

  const handleMapReady = useCallback((layers) => {
    setMapLayers(layers);
  }, []);

  return (
    <div className="app">
      <Map onMapReady={handleMapReady} />
      
      <FeatureDrawing
        map={mapLayers?.map}
        vectorTileLayer={mapLayers?.vectorTileLayer}
        drawMode={drawMode}
        onDrawModeChange={setDrawMode}
      />
      
      <FeatureSelection
        map={mapLayers?.map}
        vectorTileLayer={mapLayers?.vectorTileLayer}
        drawMode={drawMode}
      />
      
      <FeatureHoverInfo 
        map={mapLayers?.map} 
        vectorTileLayer={mapLayers?.vectorTileLayer} 
      />
    </div>
  );
}

export default App;
