(function () {
  "use strict";

  // Fichier produit par Version2_Version3/graphe.js (à lancer depuis la racine du projet)
  const FICHIER_GRAPHE = "graphe.json";
  let promesseGraphe;

  /** Charge une seule fois graphe.json : { sommets: [{ id, nom, lignes, lat, lon }], aretes: [{ a, b, ligne, duree }] }. */
  window.chargerGraphe = function () {
    if (!promesseGraphe) {
      promesseGraphe = fetch(FICHIER_GRAPHE)
        .then((reponse) => {
          if (!reponse.ok) {
            throw new Error(`Impossible de charger ${FICHIER_GRAPHE} (${reponse.status}).`);
          }
          return reponse.json();
        })
        .then((graphe) => {
          if (!Array.isArray(graphe.sommets) || !Array.isArray(graphe.aretes)) {
            throw new Error(`Le fichier ${FICHIER_GRAPHE} est invalide : sommets ou arêtes manquants.`);
          }
          return graphe;
        });
    }
    return promesseGraphe;
  };
})();
