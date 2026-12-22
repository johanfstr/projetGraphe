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
