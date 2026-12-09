// Carte OpenFreeMap (tuiles vectorielles) rendue avec MapLibre GL JS
const map = new maplibregl.Map({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/positron",
  center: [2.3488, 48.8534], // [lon, lat] : Paris
  zoom: 11.5,
  // Le style fournit déjà l'attribution « OpenFreeMap © OpenMapTiles Data from OpenStreetMap »
  attributionControl: { compact: false },
});

map.addControl(new maplibregl.NavigationControl(), "top-right");
map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");

// ---------------------------------------------------------------------------
// Arrêts : stockés dans une source GeoJSON pour rester fluide avec ~300 stations
// ---------------------------------------------------------------------------
const arrets = new Map(); // stop_id -> Feature GeoJSON

function rafraichirArrets() {
  const source = map.getSource("arrets");
  if (source) {
    source.setData({ type: "FeatureCollection", features: [...arrets.values()] });
  }
}

/**
 * Place un arrêt sur la carte.
 * @param {{stop_id: string, stop_name: string, stop_lat: number|string, stop_lon: number|string}} arret
 *   objet au format de stops.txt (ou de la Map `stops` de extraire.mjs)
 * @param {string} [couleur] couleur du point (ex : couleur de la ligne)
 */
function ajouterArret(arret, couleur = "#23402f") {
  const lat = parseFloat(arret.stop_lat);
  const lon = parseFloat(arret.stop_lon);
  if (Number.isNaN(lat) || Number.isNaN(lon)) return;

  arrets.set(arret.stop_id, {
    type: "Feature",
    geometry: { type: "Point", coordinates: [lon, lat] }, // GeoJSON = [lon, lat]
    properties: { stop_id: arret.stop_id, stop_name: arret.stop_name, couleur },
  });
  rafraichirArrets();
}

function ajouterArrets(liste, couleur) {
  liste.forEach((a) => ajouterArret(a, couleur));
}

function viderArrets() {
  arrets.clear();
  rafraichirArrets();
}

map.on("load", () => {
  map.addSource("arrets", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });

  map.addLayer({
    id: "arrets-points",
    type: "circle",
    source: "arrets",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3, 15, 8],
      "circle-color": ["get", "couleur"],
      "circle-stroke-color": "#fbf8f2",
      "circle-stroke-width": 2,
    },
  });

  map.addLayer({
    id: "arrets-noms",
    type: "symbol",
    source: "arrets",
    minzoom: 13,
    layout: {
      "text-field": ["get", "stop_name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-offset": [0, 1.2],
      "text-anchor": "top",
    },
    paint: { "text-color": "#1e2622", "text-halo-color": "#fbf8f2", "text-halo-width": 1.5 },
  });

  map.on("click", "arrets-points", (e) => {
    const { stop_name, stop_id } = e.features[0].properties;
    new maplibregl.Popup()
      .setLngLat(e.features[0].geometry.coordinates)
      .setHTML(`<strong>${stop_name}</strong><br/><small>${stop_id}</small>`)
      .addTo(map);
  });
  map.on("mouseenter", "arrets-points", () => (map.getCanvas().style.cursor = "pointer"));
  map.on("mouseleave", "arrets-points", () => (map.getCanvas().style.cursor = ""));

  // Exemple (valeurs de stops.txt) — à remplacer par les arrêts issus de extraire.mjs
  ajouterArrets(
    [
      { stop_id: "IDFM:463079", stop_name: "Châtelet", stop_lat: 48.8576887395772, stop_lon: 2.347759259772123 },
      { stop_id: "IDFM:463223", stop_name: "Mairie des Lilas", stop_lat: 48.879658467973904, stop_lon: 2.4163499077398614 },
    ],
    "#8D5E2A" // couleur de la ligne 11
  );
});

const boutonTheme = document.getElementById("theme-toggle");
boutonTheme.addEventListener("click", () => {
  const nuit = document.body.classList.toggle("dark");
  boutonTheme.textContent = nuit ? "Mode jour" : "Mode nuit";
});
