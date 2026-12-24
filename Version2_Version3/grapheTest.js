import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
    estConnexe, construireVoisins, parcourir, verifierConnexite,
    construireArcs, verifierForteConnexite, trouverStationsCritiques,
} from './connexite.js';
import { creerUnionFind, kruskal } from './kruskal.js';
import { construireReseau, chercherItineraire, estActif } from './dijkstra.js';

// creerGraphe('ABC', ['AB', 5], ['BC', 2])
function creerGraphe(ids, ...aretes) {
    return {
        sommets: [...ids].map(id => ({ id, nom: `Station ${id}` })),
        aretes: aretes.map(([[a, b], duree]) => ({ a, b, ligne: '1', duree })),
    };
}

const nomsAretes = (aretes) => aretes.map(({ a, b }) => a + b);

const chaine = creerGraphe('ABC', ['AB', 5], ['BC', 2]);
const deconnecte = creerGraphe('ABCDE', ['AB', 4], ['CD', 1], ['DE', 2], ['CE', 3]);
const cycles = creerGraphe('ABCDEF',
    ['AB', 7], ['AC', 3], ['BC', 1], ['BD', 2], ['CD', 8], ['DE', 5], ['CE', 9], ['EF', 4], ['DF', 6]);
const seul = creerGraphe('A');
const vide = creerGraphe('');

test('estConnexe', () => {
    assert.equal(estConnexe(construireVoisins(chaine)), true);
    assert.equal(estConnexe(construireVoisins(cycles)), true);
    assert.equal(estConnexe(construireVoisins(deconnecte)), false);
    assert.equal(estConnexe(construireVoisins(seul)), true);
    assert.equal(estConnexe(new Map()), true);
});

test('ordre de visite en largeur et en profondeur', () => {
    const voisins = construireVoisins(creerGraphe('ABCDE', ['AB', 1], ['AC', 1], ['BD', 1], ['CE', 1]));
    assert.deepEqual([...parcourir(voisins, 'A', 'bfs')], ['A', 'B', 'C', 'D', 'E']);
    assert.deepEqual([...parcourir(voisins, 'A', 'dfs')], ['A', 'C', 'E', 'B', 'D']);
});

for (const algorithme of ['bfs', 'dfs']) {
    test(`verifierConnexite (${algorithme})`, () => {
        const r = verifierConnexite(cycles, algorithme);
        assert.equal(r.connexe, true);
        assert.equal(r.sommetsAtteints, 6);
        assert.equal(r.aretes, 9);
        assert.deepEqual(r.inaccessibles, []);
    });

    test(`verifierConnexite, graphe non connexe (${algorithme})`, () => {
        const r = verifierConnexite(deconnecte, algorithme);
        assert.equal(r.connexe, false);
        assert.equal(r.sommetsAtteints, 2);
        assert.equal(r.totalSommets, 5);
        assert.equal(r.aretes, 1);
        assert.deepEqual(r.inaccessibles.map(s => s.id), ['C', 'D', 'E']);
        assert.deepEqual(r.composantes, [
            { taille: 2, exemple: 'Station A' },
            { taille: 3, exemple: 'Station C' },
        ]);
    });
}

test('verifierConnexite, un seul sommet et graphe vide', () => {
    assert.equal(verifierConnexite(seul).connexe, true);
    assert.equal(verifierConnexite(seul).sommetsAtteints, 1);
    assert.equal(verifierConnexite(vide).connexe, true);
    assert.equal(verifierConnexite(vide).sommetsAtteints, 0);
    assert.equal(verifierConnexite(creerGraphe('AB')).connexe, false);
});

// creerArcs('AB', 'BC') : arcs orientés
const creerArcs = (...arcs) => arcs.map(([de, vers]) => ({ de, vers, ligne: '1' }));

test('forte connexité : une boucle à sens unique convient, pas un cul-de-sac', () => {
    const { sommets } = creerGraphe('ABCD');
    // Antenne A-B à double sens, puis boucle B > C > D > B
    const boucle = creerArcs('AB', 'BA', 'BC', 'CD', 'DB');
    const r = verifierForteConnexite(sommets, boucle);
    assert.equal(r.fortementConnexe, true);
    assert.deepEqual(r.sensUniques.map(a => a.de.id + a.vers.id), ['BC', 'CD', 'DB']);

    // Sans D > B, le graphe reste connexe mais on ne revient plus de D
    const casse = verifierForteConnexite(sommets, boucle.slice(0, -1));
    assert.equal(casse.fortementConnexe, false);
    assert.equal(casse.atteintsAller, 4);
    assert.equal(casse.atteintsRetour, 2);
});

test('stations critiques', () => {
    const critiques = graphe => trouverStationsCritiques(graphe)
        .map(c => [c.station.id, c.isolees, c.morceaux]);
    assert.deepEqual(critiques(chaine), [['B', 1, [1, 1]]]);
    assert.deepEqual(critiques(cycles), []);
    // Deux triangles reliés par C, avec une antenne D-G
    const papillon = creerGraphe('ABCDEFG',
        ['AB', 1], ['BC', 1], ['CA', 1], ['CD', 1], ['DE', 1], ['EC', 1], ['DG', 1], ['DF', 1]);
    assert.deepEqual(critiques(papillon), [['C', 2, [4, 2]], ['D', 2, [4, 1, 1]]]);
    assert.deepEqual(critiques(seul), []);
    assert.deepEqual(critiques(vide), []);
});

test('union-find détecte les cycles', () => {
    const { trouver, unir } = creerUnionFind(['A', 'B', 'C', 'D']);
    assert.equal(unir('A', 'B'), true);
    assert.equal(unir('B', 'C'), true);
    assert.equal(unir('A', 'C'), false);
    assert.equal(trouver('A'), trouver('C'));
    assert.notEqual(trouver('A'), trouver('D'));
});

test('kruskal, graphe sans cycle', () => {
    const r = kruskal(chaine);
    assert.deepEqual(nomsAretes(r.aretes), ['BC', 'AB']);
    assert.equal(r.poidsTotal, 7);
    assert.equal(r.connexe, true);
});

test('kruskal, plusieurs cycles et poids différents', () => {
    const r = kruskal(cycles);
    assert.deepEqual(nomsAretes(r.aretes), ['BC', 'BD', 'AC', 'EF', 'DE']);
    assert.equal(r.poidsTotal, 15);
    assert.equal(r.sommets, 6);
});

test('kruskal rejette les arêtes qui forment un cycle', () => {
    const r = kruskal(creerGraphe('ABCD', ['AB', 1], ['BC', 2], ['AC', 3], ['CD', 4]));
    assert.deepEqual(nomsAretes(r.aretes), ['AB', 'BC', 'CD']);
    assert.deepEqual(r.etapes.map(e => e.rejetee), [false, false, true, false]);
    assert.equal(r.poidsTotal, 7);
    assert.equal(r.examinees, 4);
});

test('kruskal, plusieurs lignes entre deux stations', () => {
    const r = kruskal(creerGraphe('AB', ['AB', 90], ['BA', 60]));
    assert.deepEqual(nomsAretes(r.aretes), ['BA']);
    assert.equal(r.poidsTotal, 60);
});

test('kruskal, graphe non connexe', () => {
    const r = kruskal(deconnecte);
    assert.equal(r.connexe, false);
    assert.deepEqual(nomsAretes(r.aretes), ['CD', 'DE', 'AB']);
    assert.equal(r.poidsTotal, 7);
});

test('kruskal, un seul sommet et graphe vide', () => {
    for (const graphe of [seul, vide]) {
        const r = kruskal(graphe);
        assert.deepEqual(r.aretes, []);
        assert.equal(r.poidsTotal, 0);
        assert.equal(r.connexe, true);
    }
});

test('le graphe n\'est pas modifié', () => {
    const copie = structuredClone(cycles);
    kruskal(cycles);
    verifierConnexite(cycles);
    assert.deepEqual(cycles, copie);
});

// parcours : [ligne, stations, départs ('HH:MM'), service] avec 60 s entre deux stations
function creerReseau(parcours, correspondances = [], services = [{ jours: '1111111' }], nonAccessibles = '') {
    const quais = [];
    const quai = (station, ligne) => {
        let i = quais.findIndex(q => q[0] === station && q[1] === ligne);
        if (i < 0) i = quais.push([station, ligne, nonAccessibles.includes(station) ? 0 : 1]) - 1;
        return i;
    };
    const secondes = (heure) => heure.split(':').reduce((h, m) => h * 3600 + m * 60);
    const aretes = [];
    const profils = [];
    const liste = parcours.map(([ligne, stations, departs, service = 0], p) => {
        profils.push([...stations].map((_, i) => i * 60));
        for (let i = 1; i < stations.length; i++) aretes.push({ a: stations[i - 1], b: stations[i], ligne, duree: 60 });
        return {
            terminus: stations.at(-1),
            quais: [...stations].map(s => quai(s, ligne)),
            courses: departs.map(d => [service, secondes(d), p]),
        };
    });
    const ids = new Set(quais.map(q => q[0]));
    return construireReseau({ sommets: [...ids].map(id => ({ id, nom: id })), aretes }, {
        periode: { debut: '20240101', fin: '20241231' },
        services: services.map(s => ({ debut: '20240101', fin: '20241231', ajouts: [], retraits: [], ...s })),
        quais,
        profils,
        parcours: liste,
        correspondances: correspondances.map(([[de, l1], [vers, l2], duree]) => [quai(de, l1), quai(vers, l2), duree]),
    });
}

// Le 04/03/2024 est un lundi
function itineraire(reseau, depart, arrivee, options = {}) {
    const { version = '3', date = '2024-03-04', heure = '08:00', type = 'depart', ...reste } = options;
    return chercherItineraire(reseau, {
        version, depart: { id: depart }, arrivee: { id: arrivee }, horaire: { type, date, heure }, ...reste,
    });
}

const resume = (it) => it.etapes.map(e => e.type === 'trajet'
    ? `${e.ligne} ${e.depart.station.id}>${e.arrivee.station.id} dir ${e.direction}`
    : `corresp ${e.duree}+${e.attente}`);

test('dijkstra, version 2 : chemin le plus rapide avec une correspondance', () => {
    const reseau = creerReseau(
        [['1', 'ABCDE', ['08:00']], ['2', 'BE', ['08:00']]],
        [[['B', '1'], ['B', '2'], 200]]);
    const it = itineraire(reseau, 'A', 'E', { version: '2' });
    assert.deepEqual(resume(it), ['1 A>B dir E', 'corresp 0+0', '2 B>E dir E']);
    assert.equal(it.duree, 120);
    assert.equal(it.etapes[0].depart.heure, undefined);
});

test('dijkstra, version 3 : attente et durée de correspondance', () => {
    const reseau = creerReseau(
        [['1', 'AB', ['08:02']], ['2', 'BC', ['08:04', '08:10']]],
        [[['B', '1'], ['B', '2'], 120]]);
    const it = itineraire(reseau, 'A', 'C');
    // Le métro de 08:04 est manqué : la correspondance se termine à 08:05
    assert.deepEqual(resume(it), ['1 A>B dir B', 'corresp 120+300', '2 B>C dir C']);
    assert.equal(it.duree, 11 * 60);
    assert.equal(it.attenteDepart, 120);
    assert.equal(it.attente, 420);
    assert.equal(it.etapes[2].arrivee.heure, '08:11');
});

test('dijkstra, branches : on attend le bon train au lieu d\'en changer', () => {
    const reseau = creerReseau([['1', 'ABC', ['08:00']], ['1', 'ABD', ['08:05']]]);
    const it = itineraire(reseau, 'A', 'D');
    assert.deepEqual(resume(it), ['1 A>D dir D']);
    assert.equal(it.etapes[0].depart.heure, '08:05');
    assert.equal(it.duree, 7 * 60);
});

test('dijkstra, calendrier et service après minuit', () => {
    const lundiSoir = [{ jours: '1000000' }];
    const reseau = creerReseau([['1', 'AB', ['24:30']]], [], lundiSoir);
    const it = itineraire(reseau, 'A', 'B', { date: '2024-03-05', heure: '00:15' });
    assert.equal(it.etapes[0].depart.heure, '00:30');
    assert.equal(it.duree, 16 * 60);
    assert.equal(itineraire(reseau, 'A', 'B', { date: '2024-03-07' }), null);

    const service = { jours: '1000000', debut: '20240101', fin: '20241231', ajouts: ['20240306'], retraits: ['20240304'] };
    assert.equal(estActif(service, { texte: '20240304', jour: 0 }), false);
    assert.equal(estActif(service, { texte: '20240306', jour: 2 }), true);
});

test('dijkstra, pas de correspondance à pied au départ ni à l\'arrivée', () => {
    const reseau = creerReseau(
        [['1', 'AB', ['08:00']], ['2', 'CD', ['08:30']]],
        [[['B', '1'], ['C', '2'], 60], [['A', '1'], ['C', '2'], 1]]);
    assert.deepEqual(resume(itineraire(reseau, 'A', 'D')), ['1 A>B dir B', 'corresp 60+1680', '2 C>D dir D']);
    assert.equal(itineraire(reseau, 'A', 'C'), null);
});

// Ligne 1 lente mais directe de A à D, ou lignes 2 et 3 plus rapides avec un changement
function reseauAuChoix(nonAccessibles) {
    return creerReseau(
        [['1', 'AEFGHD', ['08:00', '08:20']], ['2', 'AB', ['08:00', '08:20']], ['3', 'BD', ['08:02', '08:22']]],
        [[['B', '2'], ['B', '3'], 30]], undefined, nonAccessibles);
}

const lignes = (it) => it.etapes.filter(e => e.type === 'trajet').map(e => e.ligne);

test('dijkstra, moins de correspondances', () => {
    for (const version of ['2', '3']) {
        assert.deepEqual(lignes(itineraire(reseauAuChoix(), 'A', 'D', { version })), ['2', '3']);
        const direct = itineraire(reseauAuChoix(), 'A', 'D', { version, critere: 'correspondances' });
        assert.deepEqual(lignes(direct), ['1']);
        assert.equal(direct.correspondances, 0);
    }
});

test('dijkstra, arriver avant une heure donnée', () => {
    const it = itineraire(reseauAuChoix(), 'A', 'D', { type: 'arrivee', heure: '08:24' });
    assert.equal(it.etapes[0].depart.heure, '08:20');
    assert.equal(it.etapes.at(-1).arrivee.heure, '08:23');
    // À 08:22, seul le train précédent convient
    const tot = itineraire(reseauAuChoix(), 'A', 'D', { type: 'arrivee', heure: '08:22' });
    assert.equal(tot.etapes.at(-1).arrivee.heure, '08:03');
    assert.equal(itineraire(reseauAuChoix(), 'A', 'D', { type: 'arrivee', heure: '07:00', date: '2024-01-01' }), null);
});

test('dijkstra, stations accessibles (PMR)', () => {
    // B inaccessible : on peut le traverser mais pas y changer de ligne
    assert.deepEqual(lignes(itineraire(reseauAuChoix('B'), 'A', 'D', { pmr: true })), ['1']);
    assert.deepEqual(lignes(itineraire(reseauAuChoix('F'), 'A', 'D', { pmr: true, critere: 'correspondances' })), ['1']);
    assert.throws(() => itineraire(reseauAuChoix('D'), 'A', 'D', { pmr: true }), /pas accessible/);
    const branches = creerReseau([['1', 'ABC', ['08:00']], ['1', 'ABD', ['08:05']]], [], undefined, 'B');
    assert.equal(itineraire(branches, 'A', 'D', { pmr: true }).etapes[0].depart.heure, '08:05');
});

test('dijkstra, plusieurs itinéraires', () => {
    const liste = itineraire(reseauAuChoix(), 'A', 'D', { alternatives: true });
    assert.deepEqual(liste.map(lignes), [['2', '3'], ['1']]);
});

const arriveAvant = (heure, options) => ({ type: 'arrivee', heure, ...options });
const bornes = it => [it.etapes[0].depart.heure, it.etapes.at(-1).arrivee.heure];
// Suite des stations traversées, tronçons mis bout à bout
const parcourues = it => it.etapes.filter(e => e.type === 'trajet')
    .flatMap(e => [e.depart.station, ...e.arrets, e.arrivee.station].map(s => s.nom))
    .filter((nom, i, noms) => nom !== noms[i - 1]);

test('dijkstra, arriver avant avec plusieurs itinéraires : aucun n\'arrive trop tard', () => {
    const liste = itineraire(reseauAuChoix(), 'A', 'D', arriveAvant('08:24', { alternatives: true }));
    assert.deepEqual(liste.map(lignes), [['2', '3'], ['1']]);
    // La ligne 1 de 08:20 arriverait à 08:25 : il faut proposer celle de 08:00
    assert.deepEqual(liste.map(bornes), [['08:20', '08:23'], ['08:00', '08:05']]);
});

test('dijkstra, arriver avant avec moins de correspondances : l\'heure limite est respectée', () => {
    const reseau = creerReseau(
        [['1', 'AEFGHD', ['08:20']], ['2', 'AB', ['08:20']], ['3', 'BD', ['08:22']]],
        [[['B', '2'], ['B', '3'], 30]]);
    const it = itineraire(reseau, 'A', 'D', arriveAvant('08:24', { critere: 'correspondances', date: '2024-01-01' }));
    assert.deepEqual(lignes(it), ['2', '3']);
    assert.deepEqual(bornes(it), ['08:20', '08:23']);
});

// Comme la 7 bis : A-B à double sens, puis la boucle B > C > D > B parcourue dans un seul sens
const reseauEnBoucle = () => creerReseau([['1', 'ABCDBA', ['08:00', '08:10']]]);

test('dijkstra, boucle à sens unique : on fait le tour', () => {
    for (const version of ['2', '3']) {
        assert.deepEqual(parcourues(itineraire(reseauEnBoucle(), 'D', 'C', { version })), ['D', 'B', 'C']);
    }
});

test('dijkstra, arriver avant dans une boucle à sens unique', () => {
    // D > B avec le premier train (08:03), puis B > C avec le second (08:11)
    const it = itineraire(reseauEnBoucle(), 'D', 'C', arriveAvant('08:15'));
    assert.deepEqual(bornes(it), ['08:03', '08:12']);
    // Le premier jour de la période, il n'y a pas de train la veille
    assert.equal(itineraire(reseauEnBoucle(), 'D', 'C', arriveAvant('08:11', { date: '2024-01-01' })), null);
});

test('dijkstra, option RER', () => {
    const reseau = creerReseau([['1', 'ABC', ['08:00']], ['A', 'AC', ['08:00']], ['A', 'CD', ['08:05']]]);
    assert.deepEqual(lignes(itineraire(reseau, 'A', 'C')), ['1']);
    assert.deepEqual(lignes(itineraire(reseau, 'A', 'C', { rer: true })), ['A']);
    assert.throws(() => itineraire(reseau, 'A', 'D'), /Inclure le RER/);
});

test('dijkstra refuse les requêtes invalides', () => {
    const reseau = creerReseau([['1', 'AB', ['08:00']]]);
    assert.throws(() => itineraire(reseau, 'A', 'A'), /identiques/);
    assert.throws(() => itineraire(reseau, 'A', 'Z'), /inconnue/);
    assert.throws(() => itineraire(reseau, 'A', 'B', { date: '2025-01-01' }), /Horaires disponibles/);
});

test('dijkstra sur le métro (horaires.json)', async () => {
    const lire = async (nom) => JSON.parse(await readFile(new URL(`../${nom}`, import.meta.url), 'utf8'));
    const metro = await lire('graphe.json');
    const reseau = construireReseau(metro, await lire('horaires.json'));
    const id = (nom) => metro.sommets.find(s => s.nom === nom).id;
    const it = itineraire(reseau, id('Gare de Lyon'), id('Opéra'), { heure: '08:30' });
    assert.deepEqual(it.etapes.filter(e => e.type === 'trajet').map(e => e.ligne), ['14', '7']);
    assert.equal(it.etapes.at(-1).arrivee.heure, '08:40');
});

test('métro : fortement connexe, sens uniques sur les lignes 10 et 7 bis', async () => {
    const lire = async (nom) => JSON.parse(await readFile(new URL(`../${nom}`, import.meta.url), 'utf8'));
    const metro = await lire('graphe.json');
    const horaires = await lire('horaires.json');
    const r = verifierForteConnexite(metro.sommets, construireArcs(horaires));
    assert.equal(r.fortementConnexe, true);
    assert.equal(r.atteintsAller, 308);
    assert.equal(r.atteintsRetour, 308);
    assert.deepEqual([...new Set(r.sensUniques.map(a => a.ligne))].sort(), ['10', '7B']);

    // Boucle de la 7 bis : pour aller de Danube au Pré-Saint-Gervais, il faut faire le tour
    const id = (nom) => metro.sommets.find(s => s.nom === nom).id;
    const it = itineraire(construireReseau(metro, horaires), id('Danube'), id('Pré-Saint-Gervais'), { version: '2' });
    assert.deepEqual(parcourues(it), ['Danube', 'Botzaris', 'Place des Fêtes', 'Pré-Saint-Gervais']);
});

test('métro : les stations critiques sont confirmées en fermant chaque station', async () => {
    const metro = JSON.parse(await readFile(new URL('../graphe.json', import.meta.url), 'utf8'));
    const fermer = id => verifierConnexite({
        sommets: metro.sommets.filter(s => s.id !== id),
        aretes: metro.aretes.filter(a => a.a !== id && a.b !== id),
    }).composantes.map(c => c.taille).sort((a, b) => b - a);

    const attendues = metro.sommets.map(s => [s.id, fermer(s.id)]).filter(([, morceaux]) => morceaux.length > 1);
    const trouvees = trouverStationsCritiques(metro).map(c => [c.station.id, c.morceaux]);
    assert.deepEqual(trouvees.sort(), attendues.sort());
});

test('réseau du métro (graphe.json)', async () => {
    const metro = JSON.parse(await readFile(new URL('../graphe.json', import.meta.url), 'utf8'));
    const acpm = kruskal(metro);
    assert.equal(verifierConnexite(metro).connexe, true);
    assert.equal(acpm.aretes.length, metro.sommets.length - 1);
    assert.equal(verifierConnexite({ sommets: metro.sommets, aretes: acpm.aretes }).connexe, true);
});
