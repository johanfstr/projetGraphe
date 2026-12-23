import { estRer } from './dijkstra.js';

/** Ajoute les gares et les tronçons du RER au graphe du métro, pour l'affichage sur le plan. */
export function ajouterRer(graphe, horaires) {
    const sommets = new Map(graphe.sommets.map(s => [s.id, { ...s, lignes: [...s.lignes] }]));
    const gares = new Map(horaires.stations.map(s => [s.id, s]));
    const suites = horaires.parcours
        .map(({ quais }) => ({ ligne: horaires.quais[quais[0]][1], ids: quais.map(q => horaires.quais[q][0]) }))
        .filter(({ ligne }) => estRer(ligne));
    const cle = (a, b, ligne) => `${[a, b].sort().join('|')}|${ligne}`;

    // Tronçons parcourus sans arrêt par un train direct : on ne les trace pas
    const directs = new Set();
    for (const { ligne, ids } of suites) {
        for (let i = 0; i < ids.length; i++) {
            for (let j = i + 2; j < ids.length; j++) directs.add(cle(ids[i], ids[j], ligne));
        }
    }

    const aretes = new Map();
    for (const { ligne, ids } of suites) {
        ids.forEach((id, i) => {
            if (!sommets.has(id)) sommets.set(id, { ...gares.get(id), lignes: [] });
            const { lignes } = sommets.get(id);
            if (!lignes.includes(ligne)) lignes.push(ligne);

            const suivant = ids[i + 1];
            if (suivant && !directs.has(cle(id, suivant, ligne))) {
                aretes.set(cle(id, suivant, ligne), { a: id, b: suivant, ligne });
            }
        });
    }

    return { sommets: [...sommets.values()], aretes: [...graphe.aretes, ...aretes.values()] };
}
