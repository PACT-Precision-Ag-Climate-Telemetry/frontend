// Basemap configuration, shared by the read-only map and the boundary editor. Strings only — no
// Leaflet import — so pulling this in never drags the mapping library into a chunk that only
// wanted a URL.
//
// Esri World Imagery is free and needs no key. Its terms are written for non-commercial and ArcGIS
// use, so a commercial carbon platform must settle licensing before production; the alternatives
// are Mapbox Satellite (clear commercial terms, needs a key) and GISTDA imagery (most defensible
// for a Thai TGO submission). Every one of those switches is an env change from here.
//
// Note the {z}/{y}/{x} order — Esri inverts the y/x of the more common {z}/{x}/{y} scheme, and
// getting it wrong yields tiles that load successfully and show the wrong part of the planet.
export const SATELLITE_URL = import.meta.env.VITE_SATELLITE_TILE_URL
  || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

// Imagery alone is a brown blur to orient yourself in. This transparent overlay puts road and
// place names back on top, which is how a farmer finds their village before they find their field.
export const LABELS_URL = import.meta.env.VITE_SATELLITE_LABELS_TILE_URL
  || 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'

export const SATELLITE_ATTRIBUTION = 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — Source: Esri, Maxar, Earthstar Geographics'

// How far a farmer may zoom, and how far the imagery actually goes. These are different numbers on
// purpose.
//
// Esri publishes World Imagery to zoom 19 and beyond in cities, but rural Thailand — which is the
// whole of this product's map usage — runs out at 18. Past that Esri does not 404; it returns an
// opaque "Map data not yet available" tile, so the map turns into a grey sheet exactly when a
// farmer has zoomed in to place a boundary vertex precisely. Found by doing it.
//
// maxNativeZoom tells Leaflet to keep serving zoom-18 tiles upscaled instead. The last step in is
// soft rather than sharp, which is a far better trade than losing the picture: at 18 a pixel is
// about 0.6 m, already finer than a paddy bund is wide.
export const MAX_ZOOM = 19
export const MAX_NATIVE_ZOOM = 18
