import { estConnexe } from './connexite.js';

const connexe = new Map([
    ['A', [{ id: 'B' }]],
    ['B', [{ id: 'A' }, { id: 'C' }]],
    ['C', [{ id: 'B' }]],
]);
const deconnecte = new Map([
    ['A', [{ id: 'B' }]],
    ['B', [{ id: 'A' }]],
    ['C', [{ id: 'D' }]],
    ['D', [{ id: 'C' }]],
]);

console.log(estConnexe(connexe));
console.log(estConnexe(deconnecte));