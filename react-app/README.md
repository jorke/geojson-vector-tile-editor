# GeoJSON Vector Tile Editor - React App

React application for editing GeoJSON features served as vector tiles from PostGIS.

## Features

- **OpenLayers Integration**: Full-featured map with vector tile rendering
- **Real-time Editing**: Immediate save-back to PostGIS on geometry modifications
- **Smart Snapping**: RBush spatial indexing for performant snapping
- **React Hooks Architecture**: Custom hooks for map and editing logic
- **Modular Components**: Clean component structure for maintainability

## Prerequisites

- Node.js 18+ and npm/yarn
- Running PostGIS backend (see parent README)
- FastAPI server running on `http://localhost:8000`

## Installation

```bash
# Install dependencies
npm install

# Or with yarn
yarn install
```

## Development

```bash
# Start development server
npm run dev

# Or with yarn
yarn dev
```

The app will be available at `http://localhost:3000`

The Vite dev server proxies API requests from `/api/*` to `http://localhost:8000/*`

## Build for Production

```bash
# Build
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
src/
├── components/           # React components
│   ├── Map.jsx          # OpenLayers map container
│   ├── MapControls.jsx  # Drawing/editing controls
│   └── StatusMessage.jsx # Status notifications
├── hooks/               # Custom React hooks
│   ├── useMap.js        # Map initialization
│   └── useFeatureEditing.js # Editing logic with snapping
├── utils/               # Utility functions
│   ├── api.js          # API calls
│   └── mapLayers.js    # Layer configurations
├── App.jsx             # Main app component
├── main.jsx            # React entry point
└── index.css           # Global styles
```

## Architecture

### Components

**App.jsx**
- Main application component
- Manages state for map reference and status messages
- Coordinates between Map, MapControls, and StatusMessage

**Map.jsx**
- Container for OpenLayers map
- Handles keyboard events for feature deletion
- Provides map ref to parent

**MapControls.jsx**
- UI controls for drawing modes and snapping settings
- Controlled component with props from parent

**StatusMessage.jsx**
- Displays temporary status notifications
- Auto-dismisses after 2 seconds

### Custom Hooks

**useMap**
- Initializes OpenLayers map with layers
- Returns map instance and layer references
- Handles cleanup on unmount

**useFeatureEditing**
- Manages all editing interactions (Draw, Modify, Select, Snap)
- Loads snap features in viewport using bbox queries
- Uses RBush spatial index for snap performance
- Handles feature save/delete operations
- Auto-saves on geometry modifications

### Utilities

**api.js**
- Centralized API calls to FastAPI backend
- Functions for CRUD operations and bbox queries

**mapLayers.js**
- Factory functions for creating OpenLayers layers
- Consistent styling across the application

## Usage

### Basic Workflow

1. **Select/Edit Mode** (default)
   - Click features to select
   - Drag vertices to modify geometry
   - Auto-saves on modification end

2. **Draw Mode**
   - Click Point/Line/Polygon button
   - Draw on map (snapping enabled by default)
   - Auto-saves on draw completion

3. **Delete Feature**
   - Select a feature
   - Press Delete or Backspace key

4. **Snapping Controls**
   - Toggle snapping on/off
   - Adjust tolerance (0-30 pixels)
   - Features load dynamically in viewport

### Keyboard Shortcuts

- **Delete/Backspace**: Delete selected feature

## Configuration

### API Endpoint

Edit `vite.config.js` to change the API proxy:

```javascript
server: {
  proxy: {
    '/api': {
      target: 'http://your-api-server:8000',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, '')
    }
  }
}
```

### Map Settings

Edit `src/hooks/useMap.js` to change initial map view:

```javascript
view: new View({
  center: fromLonLat([longitude, latitude]),
  zoom: zoomLevel
})
```

### Styling

Modify layer styles in `src/utils/mapLayers.js`:

```javascript
new Style({
  stroke: new Stroke({
    color: '#your-color',
    width: 2
  })
})
```

## Performance Optimization

### For Large Datasets (50k+ features)

1. **Reduce snap tolerance**: Lower to 5px or less
2. **Viewport loading**: Already implemented, loads max 5000 features
3. **Higher zoom levels**: Edit at zoom 12+ for better performance

### Monitoring Performance

Open browser DevTools Console to see:
- Feature loading logs
- Snap index size
- API request timing

## Troubleshooting

### Map not loading
- Check browser console for errors
- Verify API server is running
- Check Vite proxy configuration

### Features not snapping
- Ensure snapping is enabled (checkbox)
- Increase snap tolerance
- Zoom in closer to features
- Check console for snap feature loading

### Slow performance
- Reduce snap tolerance
- Check number of features loaded (console log)
- Use higher zoom levels
- Clear browser cache

### Features not saving
- Check browser console Network tab
- Verify API server is running
- Check CORS configuration
- Look for errors in server logs

## Extending

### Add Property Editing

Add a form component to edit feature properties:

```jsx
// PropertyEditor.jsx
function PropertyEditor({ feature, onSave }) {
  const [properties, setProperties] = useState(feature.getProperties());
  
  const handleSave = () => {
    feature.setProperties(properties);
    onSave(feature);
  };
  
  return (
    <form onSubmit={handleSave}>
      {/* Property inputs */}
    </form>
  );
}
```

### Add Layer Switcher

Create a component to toggle layer visibility:

```jsx
function LayerSwitcher({ layers }) {
  return (
    <div>
      {layers.map(layer => (
        <label key={layer.get('name')}>
          <input
            type="checkbox"
            checked={layer.getVisible()}
            onChange={(e) => layer.setVisible(e.target.checked)}
          />
          {layer.get('name')}
        </label>
      ))}
    </div>
  );
}
```

### Add Feature Filtering

Use OpenLayers layer filters:

```javascript
vectorTileLayer.setStyle((feature) => {
  const type = feature.get('type');
  if (type !== 'highway') return null; // Hide non-highways
  return defaultStyle;
});
```

## Dependencies

### Core
- **react**: ^18.2.0
- **react-dom**: ^18.2.0
- **ol**: ^9.0.0 (OpenLayers)
- **rbush**: ^3.0.1 (Spatial indexing)

### Dev Dependencies
- **vite**: ^5.0.8
- **@vitejs/plugin-react**: ^4.2.1

## License

MIT
