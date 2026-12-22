/* =========================================================================
   Carte : rendu MapLibre GL avec les tuiles vectorielles OpenFreeMap.

   Les couches « métier » (tracés des lignes, itinéraire, ACPM, stations) sont
   prêtes et vides : il suffit de leur fournir des données. Les algorithmes
   (Dijkstra, parcours BFS/DFS, Prim/Kruskal) restent à écrire et se branchent
   sur l'interface, par exemple :

     UI.on("itineraire", (requete) => dijkstra(graphe, requete));
     UI.on("connexite", ({ algorithme }) => verifierConnexite(graphe, algorithme));
     UI.on("acpm", ({ algorithme }) => (algorithme === "prim" ? prim(graphe) : kruskal(graphe)));

   Suivi du chargement : UI.definirStatutGraphe("encours"), UI.definirJob("lecture", "succes"),
   UI.definirStatutFichier("stops.txt", "succes", "12 345 lignes"), UI.definirStatistiques({...}).
   ========================================================================= */
(function () {
  "use strict";

  const STYLES = {
    light: "https://tiles.openfreemap.org/styles/positron",
    dark: "https://tiles.openfreemap.org/styles/dark",
  };
  const PARIS = { center: [2.3488, 48.8534], zoom: 11.5 };
  const COULEUR_ACPM = "#7b58cf";
  const COULEUR_ACPM_COURANTE = "#fc6d26";

  if (!window.maplibregl) {
    UI.toast("Le plan n'a pas pu être chargé : vérifiez la connexion internet.", { type: "danger", duree: 8000 });
    return;
  }

  const theme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  const marges = (d) => ({ left: d.gauche, right: d.droite, top: d.haut, bottom: 0 });
  const conteneur = document.getElementById("map");

  function majZoneVisible(d = UI.disposition()) {
    const visible = Math.max(0, conteneur.clientWidth - d.gauche - d.droite);
    conteneur.style.setProperty("--l-visible", `${visible}px`);
    conteneur.classList.toggle("carte-etroite", visible < 560);
  }
  majZoneVisible();

  const map = new maplibregl.Map({
    container: "map",
    style: STYLES[theme()],
    center: PARIS.center,
    zoom: PARIS.zoom,
    attributionControl: { compact: false },
  });
  map.setPadding(marges(UI.disposition()));
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");

  let taille = "";
  new ResizeObserver(() => {
    const nouvelle = `${conteneur.clientWidth}x${conteneur.clientHeight}`;
    if (nouvelle === taille) return;
    taille = nouvelle;
    majZoneVisible();
    map.resize();
    if (map.isStyleLoaded()) map.redraw();
  }).observe(conteneur);

  /* ---------------------------------------------------------------------
     Données affichées (conservées pour être rejouées après un changement de style)
     --------------------------------------------------------------------- */
  const vide = () => ({ type: "FeatureCollection", features: [] });
  const arrets = new Map(); // stop_id -> Feature GeoJSON
  const donnees = { lignes: vide(), chemin: vide(), acpm: vide(), selection: vide() };
  const selection = { depart: null, arrivee: null };
  const visibilite = { lignes: true, stations: true, noms: document.getElementById("pref-noms").checked, itineraire: true, acpm: true };
  const COUCHES = {
    lignes: ["lignes-trace"],
    stations: ["arrets-points"],
    noms: ["arrets-noms"],
    itineraire: ["chemin-halo", "chemin-trace", "chemin-correspondances"],
    acpm: ["acpm-trace"],
  };

  const collectionArrets = () => ({ type: "FeatureCollection", features: [...arrets.values()] });
  const filtreLignes = () => ["in", ["get", "ligne"], ["literal", UI.lignesVisibles]];
  const ligneGeo = (coordonnees, proprietes = {}) => ({ type: "Feature", geometry: { type: "LineString", coordinates: coordonnees }, properties: proprietes });
  const arrondi = { "line-cap": "round", "line-join": "round" };

  function majSource(id, data) {
    const source = map.getSource(id);
    if (source) source.setData(data);
  }

  function ajouterCouches() {
    const sombre = theme() === "dark";
    const fond = sombre ? "#18171d" : "#ffffff";
    const encre = sombre ? "#ececef" : "#1f1e24";
    const estCourante = ["boolean", ["get", "courante"], false];

    map.addSource("lignes", { type: "geojson", data: donnees.lignes });
    map.addSource("acpm", { type: "geojson", data: donnees.acpm });
    map.addSource("chemin", { type: "geojson", data: donnees.chemin });
    map.addSource("arrets", { type: "geojson", data: collectionArrets() });
    map.addSource("selection", { type: "geojson", data: donnees.selection });

    map.addLayer({
      id: "lignes-trace",
      type: "line",
      source: "lignes",
      filter: filtreLignes(),
      layout: arrondi,
      paint: {
        "line-color": ["get", "couleur"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 13, 3.5, 16, 6],
        "line-opacity": 0.9,
      },
    });
    map.addLayer({
      id: "acpm-trace",
      type: "line",
      source: "acpm",
      layout: arrondi,
      paint: {
        "line-color": ["case", estCourante, COULEUR_ACPM_COURANTE, COULEUR_ACPM],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, ["case", estCourante, 5, 3], 15, ["case", estCourante, 10, 6]],
      },
    });
    map.addLayer({
      id: "chemin-halo",
      type: "line",
      source: "chemin",
      filter: ["!=", ["get", "type"], "correspondance"],
      layout: arrondi,
      paint: { "line-color": fond, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 8, 15, 14] },
    });
    map.addLayer({
      id: "chemin-trace",
      type: "line",
      source: "chemin",
      filter: ["!=", ["get", "type"], "correspondance"],
      layout: arrondi,
      paint: { "line-color": ["get", "couleur"], "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 15, 8] },
    });
    map.addLayer({
      id: "chemin-correspondances",
      type: "line",
      source: "chemin",
      filter: ["==", ["get", "type"], "correspondance"],
      layout: arrondi,
      paint: { "line-color": sombre ? "#bfbfc3" : "#535158", "line-width": 2.5, "line-dasharray": [0.5, 2] },
    });
    map.addLayer({
      id: "arrets-points",
      type: "circle",
      source: "arrets",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3, 13, 4.5, 16, 7],
        "circle-color": fond,
        "circle-stroke-color": ["get", "couleur"],
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 15, 2.5],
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
        "text-offset": [0, 1.1],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: { "text-color": encre, "text-halo-color": fond, "text-halo-width": 1.5 },
    });
    map.addLayer({
      id: "selection-points",
      type: "circle",
      source: "selection",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 9],
        "circle-color": ["match", ["get", "champ"], "depart", "#1f75cb", "#dd2b0e"],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 3,
      },
    });
    appliquerVisibilite();
  }

  function appliquerVisibilite() {
    Object.entries(COUCHES).forEach(([couche, ids]) => {
      ids.forEach((id) => {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visibilite[couche] ? "visible" : "none");
      });
    });
  }

  // Déclenché au premier chargement et après chaque changement de thème
  map.on("style.load", ajouterCouches);

  /* ---------------------------------------------------------------------
     Arrêts : source GeoJSON pour rester fluide avec ~300 stations
     --------------------------------------------------------------------- */
  let synchronisation = 0;
  function rafraichirArrets() {
    majSource("arrets", collectionArrets());
    // L'autocomplétion et l'onglet « Stations » reflètent les arrêts affichés
    cancelAnimationFrame(synchronisation);
    synchronisation = requestAnimationFrame(() => {
      UI.definirStations([...arrets.values()].map((f) => stationDepuisFeature(f)));
    });
  }

  /**
   * Place un arrêt sur la carte.
   * @param {{stop_id: string, stop_name: string, stop_lat: number|string, stop_lon: number|string, lignes?: string[]}} arret
   *   objet au format de stops.txt (ou de la Map `stops` de extraire.mjs)
   * @param {string} [couleur] couleur du contour (ex : couleur de la ligne)
   */
  function ajouterArret(arret, couleur = "#535158") {
    if (enregistrerArret(arret, couleur)) rafraichirArrets();
  }

  function enregistrerArret(arret, couleur) {
    const lat = parseFloat(arret.stop_lat);
    const lon = parseFloat(arret.stop_lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) return false;

    arrets.set(arret.stop_id, {
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] }, // GeoJSON = [lon, lat]
      properties: { stop_id: arret.stop_id, stop_name: arret.stop_name, couleur: arret.couleur ?? couleur, lignes: (arret.lignes || []).join(",") },
    });
          return true;
  }

  function ajouterArrets(liste, couleur) {
          liste.forEach((a) => enregistrerArret(a, couleur));
          rafraichirArrets();
  }

  function viderArrets() {
    arrets.clear();
    rafraichirArrets();
  }

  function stationDepuisFeature(f) {
    const p = f.properties;
    const [lon, lat] = f.geometry.coordinates;
    return { id: p.stop_id, nom: p.stop_name, lignes: p.lignes ? String(p.lignes).split(",") : [], lon, lat };
  }

  function coordonnees(element) {
    if (!element) return null;
    const s = element.station ?? element;
    if (s.lon != null && s.lat != null) return [Number(s.lon), Number(s.lat)];
    const f = arrets.get(s.id);
    return f ? f.geometry.coordinates : null;
  }

  /* ---------------------------------------------------------------------
     Popup d'une station : départ / arrivée en un clic
     --------------------------------------------------------------------- */
  let popup = null;

  function ouvrirPopup(station, position) {
    if (popup) popup.remove();
    const el = document.createElement("div");
    el.className = "popup-station";
    el.innerHTML = `<strong></strong>
      <span class="pastilles">${station.lignes.map((l) => UI.pastille(l, "sm")).join("")}</span>
      <div class="popup-actions">
        <button class="btn btn-defaut btn-sm" type="button" data-champ="depart">Partir d'ici</button>
        <button class="btn btn-defaut btn-sm" type="button" data-champ="arrivee">Arriver ici</button>
      </div>`;
    el.querySelector("strong").textContent = station.nom;
    el.addEventListener("click", (e) => {
      const bouton = e.target.closest("[data-champ]");
      if (!bouton) return;
      UI.selectionnerStation(bouton.dataset.champ, station);
      UI.afficherPanneau("itineraire");
      popup.remove();
    });
    popup = new maplibregl.Popup({ offset: 12, maxWidth: "300px" }).setLngLat(position).setDOMContent(el).addTo(map);
  }

  map.on("click", "arrets-points", (e) => {
    const f = e.features[0];
    const station = stationDepuisFeature(f);
    if (UI.stationCliquee(station)) return;
    ouvrirPopup(station, f.geometry.coordinates.slice());
  });
  map.on("mouseenter", "arrets-points", () => { map.getCanvas().style.cursor = "pointer"; });
  map.on("mouseleave", "arrets-points", () => { map.getCanvas().style.cursor = ""; });

  /* ---------------------------------------------------------------------
     Tracés : lignes, itinéraire, arbre couvrant, sélection
     --------------------------------------------------------------------- */
  /** Tracés des lignes : Features LineString avec les propriétés { ligne: "7", couleur: "#F49FB3" }. */
  function definirTraces(features) {
    donnees.lignes = { type: "FeatureCollection", features };
    majSource("lignes", donnees.lignes);
  }

  function cadrer(points) {
    if (points.length < 2) return;
    const limites = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
    map.fitBounds(limites, { padding: 56, maxZoom: 15, duration: 900 });
  }

  function tracerItineraire(itineraire) {
    const etapes = (itineraire && itineraire.etapes) || [];
    const features = [];
    etapes.forEach((e, k) => {
      if (e.type === "trajet") {
        const points = [e.depart, ...(e.arrets || []), e.arrivee].map(coordonnees).filter(Boolean);
        if (points.length >= 2) features.push(ligneGeo(points, { type: "trajet", couleur: UI.ligne(e.ligne).couleur }));
      } else if (e.type === "correspondance") {
        const a = etapes[k - 1] && coordonnees(etapes[k - 1].arrivee);
        const b = etapes[k + 1] && coordonnees(etapes[k + 1].depart);
        if (a && b) features.push(ligneGeo([a, b], { type: "correspondance" }));
      }
    });
    donnees.chemin = { type: "FeatureCollection", features };
    majSource("chemin", donnees.chemin);
    cadrer(features.flatMap((f) => f.geometry.coordinates));
  }

  function tracerACPM(etapes, index = etapes.length) {
    let derniere = -1;
    for (let i = 0; i < index; i++) if (!etapes[i].rejetee) derniere = i;
    const features = [];
    for (let i = 0; i < index; i++) {
      const e = etapes[i];
      if (e.rejetee) continue;
      const a = coordonnees(e.de);
      const b = coordonnees(e.a);
      if (a && b) features.push(ligneGeo([a, b], { courante: i === derniere && index < etapes.length }));
    }
    donnees.acpm = { type: "FeatureCollection", features };
    majSource("acpm", donnees.acpm);
  }

  function rafraichirSelection() {
    donnees.selection = {
      type: "FeatureCollection",
      features: ["depart", "arrivee"].map((champ) => {
        const c = coordonnees(selection[champ]);
        return c && { type: "Feature", geometry: { type: "Point", coordinates: c }, properties: { champ } };
      }).filter(Boolean),
    };
    majSource("selection", donnees.selection);
  }

  /* ---------------------------------------------------------------------
     Écoute de l'interface
     --------------------------------------------------------------------- */
  UI.on("theme", (t) => map.setStyle(STYLES[t], { diff: false }));
  UI.on("disposition", (d) => {
    majZoneVisible(d);
    map.easeTo({ padding: marges(d), duration: 320 });
  });
  UI.on("recentrer", () => map.flyTo({ ...PARIS, bearing: 0, pitch: 0, duration: 900 }));
  UI.on("couche", ({ couche, visible }) => {
    visibilite[couche] = visible;
    appliquerVisibilite();
  });
  UI.on("lignes-visibles", () => {
    if (map.getLayer("lignes-trace")) map.setFilter("lignes-trace", filtreLignes());
  });
  UI.on("station", ({ champ, station }) => {
    selection[champ] = station;
    rafraichirSelection();
  });
  UI.on("focus-station", (station) => {
    const c = coordonnees(station);
    if (!c) return;
    // Popup est ancrée à la station
    ouvrirPopup(station, c);
    map.flyTo({ center: c, zoom: Math.max(map.getZoom(), 14.5), duration: 900 });
  });
  UI.on("mode-selection", () => { if (popup) popup.remove(); });
  UI.on("itineraire-affiche", tracerItineraire);
  UI.on("acpm-etape", ({ index, etapes }) => tracerACPM(etapes, index));

  /* ---------------------------------------------------------------------
     API de la carte (pour le module de données et les algorithmes)
     --------------------------------------------------------------------- */
  window.Carte = {
    map,
    ajouterArret,
    ajouterArrets,
    viderArrets,
    definirTraces,
    tracerItineraire,
    tracerACPM,
    effacerItineraire: () => tracerItineraire(null),
    effacerACPM: () => tracerACPM([], 0),
  };

  /* ---------------------------------------------------------------------
     Graphe du métro (graphe.json, généré par graphe.js)
     --------------------------------------------------------------------- */
  function afficherGraphe({ sommets, aretes }) {
    const parId = new Map(sommets.map((s) => [s.id, s]));
    const lignesDe = (s) => [...new Set(s.lignes.map((l) => UI.ligne(l).id))];

    ajouterArrets(
      sommets.map((s) => ({
        stop_id: s.id,
        stop_name: s.nom,
        stop_lat: s.lat,
        stop_lon: s.lon,
        lignes: lignesDe(s),
        couleur: UI.ligne(s.lignes[0]).couleur, // contour : première ligne de la station
      }))
    );
    const traces = aretes.flatMap((a) => {
      const depart = parId.get(a.a);
      const arrivee = parId.get(a.b);
      if (!depart || !arrivee) return [];
      const ligne = UI.ligne(a.ligne);
      return [ligneGeo([[depart.lon, depart.lat], [arrivee.lon, arrivee.lat]], { ligne: ligne.id, couleur: ligne.couleur })];
    });
    definirTraces(traces);

    const stationsParLigne = {};
    sommets.forEach((s) => lignesDe(s).forEach((l) => { stationsParLigne[l] = (stationsParLigne[l] || 0) + 1; }));
    UI.definirStatsLignes(stationsParLigne);
    UI.definirStatistiques({
      stations: sommets.length,
      aretes: aretes.length,
      lignes: Object.keys(stationsParLigne).length,
      correspondances: sommets.filter((s) => lignesDe(s).length > 1).length,
    });
  }






  async function brancherAlgorithmes(graphe) {
    const { kruskal } = await import("../Version2_Version3/kruskal.js");
    const { verifierConnexite } = await import("../Version2_Version3/connexite.js");

    UI.on("connexite", ({ algorithme }) => verifierConnexite(graphe, algorithme));
    UI.on("acpm", ({ algorithme }) => {
      if (algorithme !== "kruskal") throw new Error("Prim n'est pas disponible : choisissez Kruskal.");
      return kruskal(graphe);
    });
  }

  // DEMO
  if (!new URLSearchParams(location.search).has("demo")) {
    UI.definirStatutGraphe("encours");
    window.chargerGraphe()
      .then((graphe) => {
        afficherGraphe(graphe);
        UI.definirStatutGraphe("succes");
        return brancherAlgorithmes(graphe);
      })
      .catch((erreur) => {
        UI.definirStatutGraphe("echec");
        UI.toast(erreur.message, { type: "danger", duree: 8000 });
      });
  }
})();
