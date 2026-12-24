// Construit graphe.json à partir des fichiers GTFS.
// À lancer depuis la racine du projet : node Version2_Version3/graphe.js
import { writeFile } from 'node:fs/promises';
import { construireVoisins, estConnexe } from './connexite.js';
import { lireCsv, heureEnSecondes } from './csv.js';

const lignesMetro = new Map();
for await (const r of lireCsv('./routes.txt')) {
    if (r.route_type === '1' && r.agency_id === 'IDFM:Operator_100') {
        lignesMetro.set(r.route_id, r.route_short_name);
    }
}

const trips = new Map();
for await (const t of lireCsv('./trips.txt')) {
    if (lignesMetro.has(t.route_id)) {
        trips.set(t.trip_id, lignesMetro.get(t.route_id));
    }
}

const stopTimes = new Map();
for await (const s of lireCsv('./stop_times.txt')) {
    if (!trips.has(s.trip_id)) continue;
    if (!stopTimes.has(s.trip_id)) {
        stopTimes.set(s.trip_id, []);
    }
    stopTimes.get(s.trip_id).push({
        sequence: Number(s.stop_sequence),
        stopId: s.stop_id,
        arrivee: heureEnSecondes(s.arrival_time),
        depart: heureEnSecondes(s.departure_time),
    });
}

const stops = new Map();
for await (const s of lireCsv('./stops.txt')) {
    stops.set(s.stop_id, {
        nom: s.stop_name,
        lat: Number(s.stop_lat),
        lon: Number(s.stop_lon),
        station: s.parent_station || s.stop_id,
    });
}

const aretes = new Map();
for (const [tripId, passages] of stopTimes) {
    const ligne = trips.get(tripId);
    passages.sort((a, b) => a.sequence - b.sequence);

    for (let i = 0; i < passages.length - 1; i++) {
        const depart = passages[i];
        const arrivee = passages[i + 1];
        const stationDepart = stops.get(depart.stopId).station;
        const stationArrivee = stops.get(arrivee.stopId).station;
        if (stationDepart === stationArrivee) continue;

        const [a, b] = [stationDepart, stationArrivee].sort();
        const cle = `${a}|${b}|${ligne}`;
        if (!aretes.has(cle)) {
            aretes.set(cle, { a, b, ligne, durees: [] });
        }
        aretes.get(cle).durees.push(arrivee.arrivee - depart.depart);
    }
}

function dureeLaPlusFrequente(durees) {
    const occurrences = new Map();
    for (const duree of durees) {
        occurrences.set(duree, (occurrences.get(duree) || 0) + 1);
    }

    let resultat = 0;
    let max = 0;
    for (const [duree, nombre] of occurrences) {
        if (nombre > max) {
            max = nombre;
            resultat = duree;
        }
    }
    return resultat;
}

const sommets = new Map();
for (const arete of aretes.values()) {
    for (const id of [arete.a, arete.b]) {
        if (!sommets.has(id)) {
            const { nom, lat, lon } = stops.get(id);
            sommets.set(id, { id, nom, lignes: new Set(), lat, lon });
        }
        sommets.get(id).lignes.add(arete.ligne);
    }
}

const graphe = {
    sommets: [...sommets.values()].map(s => ({ ...s, lignes: [...s.lignes] })),
    aretes: [...aretes.values()].map(({ a, b, ligne, durees }) => ({ a, b, ligne, duree: dureeLaPlusFrequente(durees) })),
};

await writeFile('graphe.json', JSON.stringify(graphe, null, 2));
console.log(`${graphe.sommets.length} stations, ${graphe.aretes.length} arêtes`);
console.log('Le graphe est connexe :', estConnexe(construireVoisins(graphe)));
