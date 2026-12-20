import { createReadStream } from 'fs';
import { createInterface } from 'readline';
import { writeFile } from 'node:fs/promises';
import  { estConnexe } from './connexite.js';

function extraire(ligne) {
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

function heureEnSecondes(heure) {
    const [h, m, s] = heure.split(':').map(Number);
    return h * 3600 + m * 60 + s;
}

const lecteurLigneMetro = createInterface({ input: createReadStream('Version2_Version3/routes.txt'), crlfDelay: Infinity });
const lignesMetro = new Map();
let entete = null;

for await (const ligne of lecteurLigneMetro) {
    const champs = extraire(ligne);
    if (entete === null) {
        entete = champs;
        continue;
    }

    const r = {};

    entete.forEach((nomChamp, index) => {
        r[nomChamp] = champs[index];
    });


    if (r.route_type === '1' && r.agency_id === 'IDFM:Operator_100') {
        lignesMetro.set(r.route_id, r.route_short_name);
    }
}
console.log(lignesMetro.size);

const lecteurTrip = createInterface({ input: createReadStream('Version2_Version3/trips.txt'), crlfDelay: Infinity });
const trips = new Map();
entete = null;


for await (const ligne of lecteurTrip) {
    const champs = extraire(ligne);
    if (entete === null) {
        entete = champs;
        continue;
    }

    const t = {};

    entete.forEach((nomChamp, index) => {
        t[nomChamp] = champs[index];
    });

    if (lignesMetro.has(t.route_id)) {
        trips.set(t.trip_id, lignesMetro.get(t.route_id));
    }
}
console.log(trips.size);

const lecteurStopTime = createInterface({ input: createReadStream('Version2_Version3/stop_times.txt'), crlfDelay: Infinity });
entete = null;
const stopTimes = new Map();

for await (const ligne of lecteurStopTime) {
    const champs = extraire(ligne);
    if (entete === null) {
        entete = champs;
        continue;
    }

    const stopTime = {};

    entete.forEach((nomChamp, index) => {
        stopTime[nomChamp] = champs[index];
    });

    if (trips.has(stopTime.trip_id)) {
        if (!stopTimes.has(stopTime.trip_id)) {
            stopTimes.set(stopTime.trip_id, []);
        }
        stopTimes.get(stopTime.trip_id).push({
            sequence: parseInt(stopTime.stop_sequence),
            stop_id: stopTime.stop_id,
            arrival_time: heureEnSecondes(stopTime.arrival_time),
            departure_time: heureEnSecondes(stopTime.departure_time)
        });
    }
}
for (const arrets of stopTimes.values()) {
    arrets.sort((a, b) => a.sequence - b.sequence);
}


console.log(stopTimes.size);

const lecteurStop = createInterface({ input: createReadStream('Version2_Version3/stops.txt'), crlfDelay: Infinity });
entete = null;
const stops = new Map();

for await (const ligne of lecteurStop) {
    const champs = extraire(ligne);
    if (entete === null) {
        entete = champs;
        continue;
    }

    const st = {};

    entete.forEach((nomChamp, index) => {
        st[nomChamp] = champs[index];
    });

    stops.set(st.stop_id, {
        stop_name: st.stop_name,
        stop_lat: parseFloat(st.stop_lat),
        stop_lon: parseFloat(st.stop_lon),
        stop_station: st.parent_station || st.stop_id,
    });
}

console.log(stops.size);

const aretes = new Map();
for (const [trip_id, arets] of stopTimes.entries()) {
    const ligne = trips.get(trip_id);
    for (let i = 0; i < arets.length - 1; i++) {
        const depart = arets[i];
        const arrivee = arets[i + 1];
        const a = stops.get(depart.stop_id).stop_station;
        const b = stops.get(arrivee.stop_id).stop_station;
        if (a === b) continue;
            const [stationA, stationB] = [a, b].sort();
            const cle = `${stationA}|${stationB}|${ligne}`;
        const duree = arrivee.arrival_time - depart.departure_time;

        if (!aretes.has(cle)) 
            aretes.set(cle, { stationA, stationB, ligne, durees: [] });
            aretes.get(cle).durees.push(duree);
        }
}
console.log(aretes.size);

for (const arete of aretes.values()) {
    const occurrences = new Map();
        for (const d of arete.durees) {
            if(occurrences.has(d)) {
                occurrences.set(d, occurrences.get(d) + 1);
            } else {
                occurrences.set(d, 1);
        }
    }

    let dureeMoyenne = 0;
    let maxOccurrence = 0;

    for (const [duree, occurrence] of occurrences.entries()) {
        if (occurrence > maxOccurrence) {
            maxOccurrence = occurrence;
            dureeMoyenne = duree;
        }
    }
    arete.duree = dureeMoyenne;
}

console.log([...aretes.values()][0]);

const sommets = new Map();
for (const arete of aretes.values()) {
    for (const id of [arete.stationA, arete.stationB]) {
        if (!sommets.has(id)) {
            const s = stops.get(id);
            sommets.set(id, { id, nom: s.stop_name, lignes: new Set(), lat: s.stop_lat, lon: s.stop_lon });
        }
        sommets.get(id).lignes.add(arete.ligne);
    }
}

const graphe = {
    sommets: [...sommets.values()].map(s => ({ ...s, lignes: [...s.lignes] })),
    aretes: [...aretes.values()].map(a => ({ a: a.stationA, b: a.stationB, ligne: a.ligne, duree: a.duree })),
};

await writeFile('graphe.json', JSON.stringify(graphe, null, 2));
console.log(graphe.sommets.length, graphe.aretes.length);

const voisins = new Map();
for (const s of graphe.sommets) voisins.set(s.id, []);
for (const a of graphe.aretes) {
    voisins.get(a.a).push({ id: a.b, ligne: a.ligne, duree: a.duree });
    voisins.get(a.b).push({ id: a.a, ligne: a.ligne, duree: a.duree });
}
console.log('Le graphe est connexe :', estConnexe(voisins));