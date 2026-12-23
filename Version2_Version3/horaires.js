// Extrait les horaires du métro et du RER pour la Version 3 et écrit horaires.json.
// À lancer depuis la racine du projet : node Version2_Version3/horaires.js
import { writeFile } from 'node:fs/promises';
import { lireCsv, heureEnSecondes } from './csv.js';

// Durée d'un changement de ligne lorsque les deux lignes partagent le même arrêt (RER)
const CHANGEMENT_SUR_PLACE = 180;

const lignes = new Map();
for await (const r of lireCsv('./routes.txt')) {
    const metro = r.route_type === '1' && r.agency_id === 'IDFM:Operator_100';
    const rer = r.route_type === '2' && /^[A-E]$/.test(r.route_short_name);
    if (metro || rer) lignes.set(r.route_id, { nom: r.route_short_name, rer });
}

const courses = new Map();
for await (const t of lireCsv('./trips.txt')) {
    if (!lignes.has(t.route_id)) continue;
    courses.set(t.trip_id, {
        ...lignes.get(t.route_id),
        service: t.service_id,
        terminus: t.trip_headsign,
        passages: [],
    });
}

for await (const s of lireCsv('./stop_times.txt')) {
    courses.get(s.trip_id)?.passages.push({
        sequence: Number(s.stop_sequence),
        quai: s.stop_id,
        arrivee: heureEnSecondes(s.arrival_time),
        depart: heureEnSecondes(s.departure_time),
    });
}

const arrets = new Map();
for await (const s of lireCsv('./stops.txt')) {
    arrets.set(s.stop_id, {
        station: s.parent_station || s.stop_id,
        nom: s.stop_name,
        lat: Number(s.stop_lat),
        lon: Number(s.stop_lon),
        pmr: s.wheelchair_boarding === '1' ? 1 : 0,
    });
}

// Les quais, services, profils et parcours sont numérotés pour réduire la taille du fichier
function numeroter(index, liste, cle, valeur) {
    if (!index.has(cle)) {
        index.set(cle, liste.length);
        liste.push(valeur);
    }
    return index.get(cle);
}

const quais = [], idQuais = [], indexQuais = new Map();
const idServices = [], indexServices = new Map();
const profils = [], indexProfils = new Map();
const parcours = [], indexParcours = new Map();

const numeroProfil = temps => numeroter(indexProfils, profils, String(temps), temps);
const stations = new Map();

for (const course of courses.values()) {
    const passages = course.passages.sort((a, b) => a.sequence - b.sequence);
    if (passages.length < 2) continue;

    const suite = passages.map(p => {
        const { station, nom, lat, lon, pmr } = arrets.get(p.quai);
        if (!stations.has(station)) {
            const s = arrets.get(station) ?? { nom, lat, lon };
            stations.set(station, { id: station, nom: s.nom, lat: s.lat, lon: s.lon });
        }
        const numero = numeroter(indexQuais, quais, `${p.quai}|${course.nom}`, [station, course.nom, pmr]);
        idQuais[numero] = p.quai;
        return numero;
    });
    const depart = passages[0].depart;
    const departs = passages.map(p => p.depart - depart);
    const arrivees = passages.map((p, i) => (i === 0 ? 0 : p.arrivee - depart));

    // Au RER, le champ affiché est un code mission : on indique le terminus
    const terminus = course.rer ? arrets.get(passages.at(-1).quai).nom : course.terminus;
    const p = numeroter(indexParcours, parcours, `${suite}|${terminus}`, { terminus, quais: suite, courses: [] });

    const horaire = [
        numeroter(indexServices, idServices, course.service, course.service),
        depart,
        numeroProfil(departs),
    ];
    // Le profil des arrivées n'est noté que si le train marque l'arrêt
    if (passages.slice(1, -1).some(x => x.arrivee !== x.depart)) horaire.push(numeroProfil(arrivees));
    parcours[p].courses.push(horaire);
}

// jours : une case par jour, du lundi au dimanche
const services = idServices.map(() => ({ jours: '0000000', debut: '', fin: '', ajouts: [], retraits: [] }));
const JOURS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
let debut = '99999999';
let fin = '00000000';

// La période est celle du métro, le calendrier du RER étant un peu plus large
const servicesMetro = new Set([...courses.values()].filter(c => !c.rer).map(c => c.service));
function elargirPeriode(id, premiere, derniere) {
    if (!servicesMetro.has(id)) return;
    if (premiere < debut) debut = premiere;
    if (derniere > fin) fin = derniere;
}

for await (const c of lireCsv('./calendar.txt')) {
    if (!indexServices.has(c.service_id)) continue;
    const service = services[indexServices.get(c.service_id)];
    service.jours = JOURS.map(j => c[j]).join('');
    service.debut = c.start_date;
    service.fin = c.end_date;
    elargirPeriode(c.service_id, c.start_date, c.end_date);
}

for await (const c of lireCsv('./calendar_dates.txt')) {
    if (!indexServices.has(c.service_id)) continue;
    const service = services[indexServices.get(c.service_id)];
    if (c.exception_type === '1') {
        service.ajouts.push(c.date);
        elargirPeriode(c.service_id, c.date, c.date);
    } else {
        service.retraits.push(c.date);
    }
}

const quaisDeLArret = new Map();
idQuais.forEach((id, i) => {
    if (!quaisDeLArret.has(id)) quaisDeLArret.set(id, []);
    quaisDeLArret.get(id).push(i);
});

const correspondances = [];
for (const memes of quaisDeLArret.values()) {
    for (const de of memes) {
        for (const vers of memes) {
            if (de !== vers) correspondances.push([de, vers, CHANGEMENT_SUR_PLACE]);
        }
    }
}
for await (const t of lireCsv('./transfers.txt')) {
    if (t.from_stop_id === t.to_stop_id) continue;
    for (const de of quaisDeLArret.get(t.from_stop_id) ?? []) {
        for (const vers of quaisDeLArret.get(t.to_stop_id) ?? []) {
            correspondances.push([de, vers, Number(t.min_transfer_time)]);
        }
    }
}

const horaires = {
    periode: { debut, fin },
    stations: [...stations.values()],
    quais, services, profils, parcours, correspondances,
};
await writeFile('horaires.json', JSON.stringify(horaires));
console.log(`${quais.length} quais, ${parcours.length} parcours, ${courses.size} courses, ${correspondances.length} correspondances`);
