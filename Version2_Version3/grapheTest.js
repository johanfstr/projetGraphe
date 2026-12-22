import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { estConnexe, construireVoisins, parcourir, verifierConnexite } from './connexite.js';
import { creerUnionFind, kruskal } from './kruskal.js';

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

test('réseau du métro (graphe.json)', async () => {
    const metro = JSON.parse(await readFile(new URL('../graphe.json', import.meta.url), 'utf8'));
    const acpm = kruskal(metro);
    assert.equal(verifierConnexite(metro).connexe, true);
    assert.equal(acpm.aretes.length, metro.sommets.length - 1);
    assert.equal(verifierConnexite({ sommets: metro.sommets, aretes: acpm.aretes }).connexe, true);
});
