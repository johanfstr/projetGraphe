(function () {
  "use strict";

  const FICHIER_GRAPHE = "graphe.json";
  const FICHIER_HORAIRES = "horaires.json";
  let promesseGraphe;
  let promesseHoraires;

  function chargerJson(fichier) {
    return fetch(fichier).then((reponse) => {
      if (!reponse.ok) {
        throw new Error(`Impossible de charger ${fichier} (${reponse.status}).`);
      }
      return reponse.json();
    });
  }

  window.chargerGraphe = function () {
    if (!promesseGraphe) {
      promesseGraphe = chargerJson(FICHIER_GRAPHE)
        .then((graphe) => {
          if (!Array.isArray(graphe.sommets) || !Array.isArray(graphe.aretes)) {
            throw new Error(`Le fichier ${FICHIER_GRAPHE} est invalide : sommets ou arêtes manquants.`);
          }
          return graphe;
        });
    }
    return promesseGraphe;
  };

  window.chargerHoraires = function () {
    if (!promesseHoraires) {
      promesseHoraires = chargerJson(FICHIER_HORAIRES);
    }
    return promesseHoraires;
  };
})();
