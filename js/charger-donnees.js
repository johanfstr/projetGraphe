(function () {
  "use strict";

  const nomsMaps = ["lignesMetro", "trips", "stopTimes", "stops"];
  let promesseDonnees;

  window.chargerDonneesMetro = function () {
    if (!promesseDonnees) {
      promesseDonnees = fetch("data/extraire.json")
        .then((reponse) => {
          if (!reponse.ok) {
            throw new Error(`Impossible de charger data/extraire.json (${reponse.status}).`);
          }
          return reponse.json();
        })
        .then((donnees) => {
          for (const nom of nomsMaps) {
            if (!Array.isArray(donnees[nom])) {
              throw new Error(`Le fichier data/extraire.json ne contient pas la table "${nom}".`);
            }
            donnees[nom] = new Map(donnees[nom]);
          }
          window.DonneesMetro = donnees;
          return donnees;
        });
    }
    return promesseDonnees;
  };
})();
