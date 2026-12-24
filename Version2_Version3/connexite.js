import { estRer } from './dijkstra.js';

export function construireVoisins(graphe) {
    const voisins = new Map();
    for (const s of graphe.sommets) voisins.set(s.id, []);
    for (const a of graphe.aretes) {
        voisins.get(a.a).push({ id: a.b, ligne: a.ligne, duree: a.duree });
        voisins.get(a.b).push({ id: a.a, ligne: a.ligne, duree: a.duree });
    }
    return voisins;
}

// 'bfs' : la liste sert de file, 'dfs' : elle sert de pile
export function parcourir(voisins, depart, algorithme = 'bfs') {
    const visites = new Set();
    const aVisiter = [depart];
    while (aVisiter.length > 0) {
        const courant = algorithme === 'dfs' ? aVisiter.pop() : aVisiter.shift();
        if (visites.has(courant)) continue;
        visites.add(courant);
        for (const voisin of voisins.get(courant)) {
            if (!visites.has(voisin.id)) aVisiter.push(voisin.id);
        }
    }
    return visites;
}

// Un graphe vide est considéré comme connexe
export function estConnexe(voisins) {
    if (voisins.size === 0) return true;
    const [depart] = voisins.keys();
    return parcourir(voisins, depart).size === voisins.size;
}

export function verifierConnexite(graphe, algorithme = 'bfs') {
    const voisins = construireVoisins(graphe);
    const composantes = [];
    const vus = new Set();
    let atteints = new Set();

    for (const sommet of graphe.sommets) {
        if (vus.has(sommet.id)) continue;
        const visites = parcourir(voisins, sommet.id, algorithme);
        if (composantes.length === 0) atteints = visites;
        for (const id of visites) vus.add(id);
        composantes.push({ taille: visites.size, exemple: sommet.nom });
    }

    return {
        connexe: composantes.length <= 1,
        sommetsAtteints: atteints.size,
        totalSommets: graphe.sommets.length,
        aretes: graphe.aretes.filter(a => atteints.has(a.a)).length,
        composantes,
        inaccessibles: graphe.sommets.filter(s => !atteints.has(s.id)),
    };
}

// graphe.json n'est pas orienté : le sens de circulation du métro vient des parcours de horaires.json
export function construireArcs(horaires) {
    const arcs = new Map();
    for (const { quais } of horaires.parcours) {
        const suite = quais.map(q => horaires.quais[q]);
        const [, ligne] = suite[0];
        if (estRer(ligne)) continue;
        for (let i = 1; i < suite.length; i++) {
            const [de] = suite[i - 1];
            const [vers] = suite[i];
            arcs.set(`${de}>${vers}>${ligne}`, { de, vers, ligne });
        }
    }
    return [...arcs.values()];
}

// Fortement connexe si un même sommet atteint tous les autres dans le graphe et dans son transposé
export function verifierForteConnexite(sommets, arcs) {
    const parId = new Map(sommets.map(s => [s.id, s]));
    const successeurs = new Map(sommets.map(s => [s.id, []]));
    const predecesseurs = new Map(sommets.map(s => [s.id, []]));
    for (const { de, vers } of arcs) {
        successeurs.get(de).push({ id: vers });
        predecesseurs.get(vers).push({ id: de });
    }

    const atteindre = voisins => (sommets.length > 0 ? parcourir(voisins, sommets[0].id).size : 0);
    const atteintsAller = atteindre(successeurs);
    const atteintsRetour = atteindre(predecesseurs);
    const existants = new Set(arcs.map(a => `${a.de}>${a.vers}>${a.ligne}`));

    return {
        fortementConnexe: atteintsAller === sommets.length && atteintsRetour === sommets.length,
        atteintsAller,
        atteintsRetour,
        totalSommets: sommets.length,
        arcs: arcs.length,
        sensUniques: arcs
            .filter(a => !existants.has(`${a.vers}>${a.de}>${a.ligne}`))
            .map(a => ({ de: parId.get(a.de), vers: parId.get(a.vers), ligne: a.ligne })),
    };
}

// Points d'articulation (algorithme de Tarjan) : stations dont la fermeture coupe le réseau
export function trouverStationsCritiques(graphe) {
    const voisins = construireVoisins(graphe);
    const parId = new Map(graphe.sommets.map(s => [s.id, s]));
    const ordre = new Map();
    const critiques = [];

    // separes : pour chaque sommet, la taille des sous-arbres qui ne peuvent pas le contourner
    function explorer(sommet, parent, separes) {
        const rang = ordre.size;
        ordre.set(sommet, rang);
        let plusHaut = rang;
        let taille = 1;
        const morceaux = [];

        for (const { id } of voisins.get(sommet)) {
            if (id === parent) continue;
            if (ordre.has(id)) {
                plusHaut = Math.min(plusHaut, ordre.get(id));
                continue;
            }
            const fils = explorer(id, sommet, separes);
            taille += fils.taille;
            plusHaut = Math.min(plusHaut, fils.plusHaut);
            if (fils.plusHaut >= rang) morceaux.push(fils.taille);
        }
        separes.set(sommet, morceaux);
        return { plusHaut, taille };
    }

    for (const { id: racine } of graphe.sommets) {
        if (ordre.has(racine)) continue;
        const separes = new Map();
        const { taille } = explorer(racine, null, separes);

        for (const [id, morceaux] of separes) {
            const reste = morceaux.reduce((total, n) => total - n, taille - 1);
            if (reste > 0) morceaux.push(reste);
            if (morceaux.length < 2) continue;
            morceaux.sort((a, b) => b - a);
            // Les stations isolées sont celles qui ne sont pas dans le plus gros morceau
            critiques.push({ station: parId.get(id), morceaux, isolees: taille - 1 - morceaux[0] });
        }
    }
    return critiques.sort((a, b) => b.isolees - a.isolees || a.station.nom.localeCompare(b.station.nom, 'fr'));
}
