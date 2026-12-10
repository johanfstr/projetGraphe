/* =========================================================================
   Mode démonstration — activé uniquement avec « ?demo » dans l'URL.
   Données d'exemple FIGÉES (aucun algorithme) pour prévisualiser l'interface :
   itinéraire, connexité, ACPM pas à pas, pipeline et statistiques.
   ========================================================================= */
(function () {
  "use strict";
  if (!new URLSearchParams(location.search).has("demo") || !window.UI) return;

  // Coordonnées réelles issues de stops.txt (zones d'arrêt, location_type = 1)
  const S = {
    gareDeLyon: { id: "IDFM:73626", nom: "Gare de Lyon", lat: 48.844398547339175, lon: 2.375147828585711, lignes: ["1", "14"] },
    bastille: { id: "IDFM:463564", nom: "Bastille", lat: 48.85296715029945, lon: 2.3687215300968556, lignes: ["1", "5", "8"] },
    saintPaul: { id: "IDFM:71222", nom: "Saint-Paul (Le Marais)", lat: 48.85503393346524, lon: 2.3615140746969536, lignes: ["1"] },
    hotelDeVille: { id: "IDFM:415852", nom: "Hôtel de Ville", lat: 48.8566205469998, lon: 2.351443007868918, lignes: ["1", "11"] },
    chatelet: { id: "IDFM:71264", nom: "Châtelet", lat: 48.85826227294274, lon: 2.3482877360417778, lignes: ["1", "4", "7", "11", "14"] },
    louvreRivoli: { id: "IDFM:73630", nom: "Louvre - Rivoli", lat: 48.86089635195878, lon: 2.340635366012601, lignes: ["1"] },
    palaisRoyal: { id: "IDFM:71297", nom: "Palais Royal - Musée du Louvre", lat: 48.86253006271001, lon: 2.3360074436243554, lignes: ["1", "7"] },
    pyramides: { id: "IDFM:73788", nom: "Pyramides", lat: 48.86636062761225, lon: 2.3342715478619316, lignes: ["7", "14"] },
    madeleine: { id: "IDFM:71324", nom: "Madeleine", lat: 48.870027512554685, lon: 2.3247193036606753, lignes: ["8", "12", "14"] },
    opera: { id: "IDFM:71337", nom: "Opéra", lat: 48.87123512569909, lon: 2.331861058540487, lignes: ["3", "7", "8"] },
    concorde: { id: "IDFM:71298", nom: "Concorde", lat: 48.86556403658532, lon: 2.321341974369632, lignes: ["1", "8", "12"] },
    tuileries: { id: "IDFM:71284", nom: "Tuileries", lat: 48.86429284386419, lon: 2.3311731085967065, lignes: ["1"] },
    republique: { id: "IDFM:71311", nom: "République", lat: 48.86769225425708, lon: 2.3641535175879786, lignes: ["3", "5", "8", "9", "11"] },
    nation: { id: "IDFM:71673", nom: "Nation", lat: 48.848927647042316, lon: 2.3963316057344417, lignes: ["1", "2", "6", "9"] },
    bercy: { id: "IDFM:71607", nom: "Bercy", lat: 48.839016279762596, lon: 2.3812821470487995, lignes: ["6", "14"] },
    saintLazare: { id: "IDFM:71370", nom: "Gare Saint-Lazare", lat: 48.875942171384125, lon: 2.325269793819657, lignes: ["3", "12", "13", "14"] },
    gareDuNord: { id: "IDFM:71410", nom: "Gare du Nord", lat: 48.8809591551807, lon: 2.356144204632079, lignes: ["4", "5"] },
  };
  const stations = Object.values(S);

  const TRACES = {
    1: ["nation", "gareDeLyon", "bastille", "saintPaul", "hotelDeVille", "chatelet", "louvreRivoli", "palaisRoyal", "tuileries", "concorde"],
    14: ["bercy", "gareDeLyon", "chatelet", "pyramides", "madeleine", "saintLazare"],
    7: ["chatelet", "palaisRoyal", "pyramides", "opera"],
    8: ["bastille", "republique", "opera", "madeleine", "concorde"],
    5: ["bastille", "republique", "gareDuNord"],
  };

  const ITINERAIRES = [
    {
      duree: 780,
      etapes: [
        { type: "trajet", ligne: "14", direction: "Mairie de Saint-Ouen", depart: { station: S.gareDeLyon, heure: "08:31" }, arrivee: { station: S.madeleine, heure: "08:37" }, duree: 360, arrets: [S.chatelet, S.pyramides] },
        { type: "correspondance", station: S.madeleine, duree: 180, attente: 120 },
        { type: "trajet", ligne: "8", direction: "Pointe du Lac", depart: { station: S.madeleine, heure: "08:42" }, arrivee: { station: S.opera, heure: "08:44" }, duree: 120, arrets: [] },
      ],
    },
    {
      duree: 1020,
      etapes: [
        { type: "trajet", ligne: "1", direction: "La Défense", depart: { station: S.gareDeLyon, heure: "08:33" }, arrivee: { station: S.palaisRoyal, heure: "08:44" }, duree: 660, arrets: [S.bastille, S.saintPaul, S.hotelDeVille, S.chatelet, S.louvreRivoli] },
        { type: "correspondance", station: S.palaisRoyal, duree: 120, attente: 60 },
        { type: "trajet", ligne: "7", direction: "La Courneuve – 8 Mai 1945", depart: { station: S.palaisRoyal, heure: "08:47" }, arrivee: { station: S.opera, heure: "08:50" }, duree: 180, arrets: [S.pyramides] },
      ],
    },
  ];

  // Étapes figées (ordre de Kruskal sur le petit graphe de démonstration)
  const a = (de, vers, poids, ligne, rejetee = false) => ({ de: S[de], a: S[vers], poids, ligne, rejetee });
  const ETAPES_KRUSKAL = [
    a("bastille", "saintPaul", 60, "1"), a("saintPaul", "hotelDeVille", 60, "1"), a("hotelDeVille", "chatelet", 60, "1"),
    a("chatelet", "louvreRivoli", 60, "1"), a("louvreRivoli", "palaisRoyal", 60, "1"), a("palaisRoyal", "tuileries", 60, "1"),
    a("tuileries", "concorde", 60, "1"), a("palaisRoyal", "pyramides", 60, "7"), a("opera", "madeleine", 60, "8"),
    a("madeleine", "concorde", 60, "8"), a("gareDeLyon", "bastille", 90, "1"), a("bercy", "gareDeLyon", 90, "14"),
    a("pyramides", "madeleine", 90, "14", true), a("madeleine", "saintLazare", 90, "14"), a("pyramides", "opera", 90, "7", true),
    a("chatelet", "pyramides", 120, "14", true), a("nation", "gareDeLyon", 180, "1"), a("bastille", "republique", 240, "8"),
    a("republique", "gareDuNord", 240, "5"),
  ];
  const ETAPES_PRIM = [
    a("chatelet", "hotelDeVille", 60, "1"), a("chatelet", "louvreRivoli", 60, "1"), a("hotelDeVille", "saintPaul", 60, "1"),
    a("louvreRivoli", "palaisRoyal", 60, "1"), a("saintPaul", "bastille", 60, "1"), a("palaisRoyal", "tuileries", 60, "1"),
    a("palaisRoyal", "pyramides", 60, "7"), a("tuileries", "concorde", 60, "1"), a("concorde", "madeleine", 60, "8"),
    a("madeleine", "opera", 60, "8"), a("bastille", "gareDeLyon", 90, "1"), a("madeleine", "saintLazare", 90, "14"),
    a("gareDeLyon", "bercy", 90, "14"), a("gareDeLyon", "nation", 180, "1"), a("bastille", "republique", 240, "8"),
    a("republique", "gareDuNord", 240, "5"),
  ];

  // Carte : arrêts et tracés simplifiés (lignes droites entre stations)
  if (window.Carte) {
    stations.forEach((s) => Carte.ajouterArret(
      { stop_id: s.id, stop_name: s.nom, stop_lat: s.lat, stop_lon: s.lon, lignes: s.lignes },
      s.lignes.length > 1 ? "#535158" : UI.ligne(s.lignes[0]).couleur
    ));
    Carte.definirTraces(Object.entries(TRACES).map(([ligne, ids]) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates: ids.map((id) => [S[id].lon, S[id].lat]) },
      properties: { ligne, couleur: UI.ligne(ligne).couleur },
    })));
  } else {
    UI.definirStations(stations);
  }

  // Statuts et statistiques
  UI.definirStatutGraphe("succes", "Graphe prêt · démo");
  ["lecture", "filtrage", "graphe"].forEach((job) => UI.definirJob(job, "succes"));
  UI.definirJob("horaires", "encours");
  ["lignes", "stations", "aretes", "poids", "correspondances"].forEach((id) => UI.definirEtapeConstruction(id, "succes"));
  UI.definirEtapeConstruction("branches", "encours");
  [["agency.txt", "succes", "1 opérateur"], ["routes.txt", "succes", "16 lignes"], ["trips.txt", "succes"], ["stops.txt", "succes", "17 stations"],
    ["stop_times.txt", "encours"], ["transfers.txt", "succes"]].forEach(([f, s, d]) => UI.definirStatutFichier(f, s, d));
  UI.definirStatistiques({ stations: stations.length, aretes: 23, correspondances: 9 });
  UI.definirStatsLignes({ 1: 25, 2: 25, 3: 25, "3B": 4, 4: 29, 5: 22, 6: 28, 7: 38, "7B": 8, 8: 38, 9: 37, 10: 23, 11: 13, 12: 31, 13: 32, 14: 13 });

  // Calculs simulés
  UI.on("itineraire", async (requete) => {
    await new Promise((r) => setTimeout(r, 700));
    return requete.alternatives ? ITINERAIRES : ITINERAIRES.slice(0, 1);
  });
  UI.on("connexite", async () => {
    await new Promise((r) => setTimeout(r, 900));
    return { connexe: true, sommetsAtteints: stations.length, totalSommets: stations.length, aretes: 23, tempsMs: 0.4, composantes: [{ taille: stations.length, exemple: "Châtelet" }] };
  });
  UI.on("acpm", async ({ algorithme }) => {
    await new Promise((r) => setTimeout(r, 600));
    const etapes = algorithme === "kruskal" ? ETAPES_KRUSKAL : ETAPES_PRIM;
    return { algorithme, poidsTotal: 1530, sommets: stations.length, examinees: 21, etapes };
  });

  setTimeout(() => {
    UI.selectionnerStation("depart", S.gareDeLyon);
    UI.selectionnerStation("arrivee", S.opera);
    if (!location.hash) UI.afficherPanneau("itineraire");
    UI.toast("Mode démonstration : données d'exemple, aucun algorithme réel.", { type: "avert", duree: 5000 });
  }, 300);
})();
