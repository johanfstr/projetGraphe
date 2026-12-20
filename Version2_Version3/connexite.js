export function estConnexe(voisins) {
    const ids = [...voisins.keys()];
    const visites = new Set([ids[0]]);
    const file = [ids[0]];
    while (file.length > 0) {
        const courant = file.shift();
        for (const voisin of voisins.get(courant)) {
            if (!visites.has(voisin.id)) {
                visites.add(voisin.id);
                file.push(voisin.id);
            }
        }
    }
    return visites.size === ids.length;
}