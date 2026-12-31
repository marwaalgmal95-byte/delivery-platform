// One place for the background tiles of every map.
// CARTO now stamps "API KEY REQUIRED" on tiles that have no key, so the default is OpenStreetMap, which needs none.
// With a free key from carto.com/basemaps/apikey in VITE_CARTO_KEY, the maps use CARTO Voyager instead.
const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const key = import.meta.env.VITE_CARTO_KEY;

export const OSM_TILES = { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: OSM_CREDIT };
export const TILES = key
  ? { url: `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`, attribution: `${OSM_CREDIT} &copy; <a href="https://carto.com/attributions">CARTO</a>` }
  : OSM_TILES;
