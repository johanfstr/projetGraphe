import { createReadStream } from 'fs';
import { createInterface } from 'readline';

export function extraire(ligne) {
    const champs = [];
    let courant = '';
    let entreGuillemets = false;

    for (const c of ligne) {
        if (c === '"') {
            entreGuillemets = !entreGuillemets;
        } else if (c === ',' && !entreGuillemets) {
            champs.push(courant);
            courant = '';
        } else {
            courant += c;
        }
    }
    champs.push(courant);
    return champs;
}

export function heureEnSecondes(heure) {
    const [h, m, s] = heure.split(':').map(Number);
    return h * 3600 + m * 60 + s;
}

// Parcourt un fichier GTFS et renvoie chaque ligne sous forme d'objet { colonne: valeur }
export async function* lireCsv(fichier) {
    const lecteur = createInterface({ input: createReadStream(fichier), crlfDelay: Infinity });
    let entete = null;

    for await (const ligne of lecteur) {
        const champs = extraire(ligne);
        if (entete === null) {
            entete = champs;
            continue;
        }
        yield Object.fromEntries(entete.map((nom, i) => [nom, champs[i]]));
    }
}
