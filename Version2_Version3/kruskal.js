export function creerUnionFind(ids) {
    const parent = new Map();
    const rang = new Map();
    for (const id of ids) {
        parent.set(id, id);
        rang.set(id, 0);
    }

    function trouver(id) {
        if (parent.get(id) !== id) {
            parent.set(id, trouver(parent.get(id)));
        }
        return parent.get(id);
    }

    // Renvoie false si a et b sont déjà reliés (l'arête formerait un cycle)
    function unir(a, b) {
        const racineA = trouver(a);
        const racineB = trouver(b);
        if (racineA === racineB) return false;

        if (rang.get(racineA) < rang.get(racineB)) {
            parent.set(racineA, racineB);
        } else {
            parent.set(racineB, racineA);
            if (rang.get(racineA) === rang.get(racineB)) {
                rang.set(racineA, rang.get(racineA) + 1);
            }
        }
        return true;
    }

    return { trouver, unir };
}

// Si le graphe n'est pas connexe, le résultat est une forêt couvrante minimale
export function kruskal(graphe) {
    const sommets = new Map(graphe.sommets.map(s => [s.id, s]));
    const { unir } = creerUnionFind(sommets.keys());
    const triees = [...graphe.aretes].sort((x, y) => x.duree - y.duree);

    const aretes = [];
    const etapes = [];
    let poidsTotal = 0;

    for (const arete of triees) {
        if (aretes.length >= sommets.size - 1) break;
        const retenue = unir(arete.a, arete.b);
        if (retenue) {
            aretes.push(arete);
            poidsTotal += arete.duree;
        }
        etapes.push({
            de: sommets.get(arete.a),
            a: sommets.get(arete.b),
            poids: arete.duree,
            ligne: arete.ligne,
            rejetee: !retenue,
        });
    }

    return {
        algorithme: 'kruskal',
        connexe: sommets.size - aretes.length <= 1,
        poidsTotal,
        sommets: sommets.size,
        examinees: etapes.length,
        aretes,
        etapes,
    };
}
