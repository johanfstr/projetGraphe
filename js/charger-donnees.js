(function () {
  "use strict";

  // Fichiers produits par les scripts de Version2_Version3 (à lancer depuis la racine du projet)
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

  /** Coche les fichiers GTFS présents à la racine (requête HEAD : stop_times.txt n'est pas téléchargé). */
  window.verifierFichiersGTFS = function () {
    document.querySelectorAll("#fichiers-gtfs [data-fichier]").forEach(({ dataset }) => {
      const nom = dataset.fichier;
      fetch(nom, { method: "HEAD", cache: "no-store" })
        .then((reponse) => reponse.ok)
        .catch(() => false)
        .then((present) => UI.definirStatutFichier(nom, present ? "succes" : "attente"));
    });
  };

  /** Charge une seule fois graphe.json : { sommets: [{ id, nom, lignes, lat, lon }], aretes: [{ a, b, ligne, duree }] }. */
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

  /** Charge une seule fois horaires.json (quais, parcours, calendrier et correspondances). */
  window.chargerHoraires = function () {
    if (!promesseHoraires) {
      promesseHoraires = chargerJson(FICHIER_HORAIRES);
    }
    return promesseHoraires;
  };
})();
