import { Tile as TileLayer, VectorTile as VectorTileLayer } from 'ol/layer';
import { OSM, VectorTile as VectorTileSource } from 'ol/source';
import { MVT } from 'ol/format';
import { Style, Stroke, Fill, Circle } from 'ol/style';

const API_BASE_URL = '/api';

export default function MapLayers() {
  const baseLayer = new TileLayer({
    source: new OSM()
  });

  const vectorTileLayer = new VectorTileLayer({
    source: new VectorTileSource({
      format: new MVT(),
      url: `${API_BASE_URL}/tiles/{z}/{x}/{y}.pbf`,
      maxZoom: 14
    }),
    style: new Style({
      stroke: new Stroke({
        color: '#3399CC',
        width: 2
      }),
      fill: new Fill({
        color: 'rgba(51, 153, 204, 0.2)'
      }),
      image: new Circle({
        radius: 5,
        fill: new Fill({
          color: '#3399CC'
        }),
        stroke: new Stroke({
          color: '#fff',
          width: 2
        })
      })
    })
  });

  return {
    baseLayer,
    vectorTileLayer
  };
}
