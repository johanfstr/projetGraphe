// Plus court chemin (Dijkstra) sur le graphe orienté des quais.
// Version 2 : durées fixes. Version 3 : horaires réels de horaires.json.
const JOUR = 86400;
const ALTERNATIVES_MAX = 3;

export const estRer = ligne => /^[A-E]$/.test(ligne);

// Tas binaire : priorité à l'heure la plus tôt, puis au moins de changements de ligne
class FileDePriorite {
    tas = [];

    get taille() {
        return this.tas.length;
    }

    avant(i, j) {
        const a = this.tas[i];
        const b = this.tas[j];
        return a.temps < b.temps || (a.temps === b.temps && a.changements < b.changements);
    }

    echanger(i, j) {
        [this.tas[i], this.tas[j]] = [this.tas[j], this.tas[i]];
    }

    ajouter(element) {
        this.tas.push(element);
        let i = this.tas.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (!this.avant(i, parent)) break;
            this.echanger(i, parent);
            i = parent;
        }
    }

    extraire() {
        const premier = this.tas[0];
        const dernier = this.tas.pop();
        if (this.tas.length === 0) return premier;

        this.tas[0] = dernier;
        let i = 0;
        while (true) {
            let min = i;
            for (const fils of [2 * i + 1, 2 * i + 2]) {
                if (fils < this.tas.length && this.avant(fils, min)) min = fils;
            }
            if (min === i) return premier;
            this.echanger(i, min);
            i = min;
        }
    }
}

const cleArete = (a, b, ligne) => `${[a, b].sort().join('|')}|${ligne}`;

function dureeHabituelle(passages) {
    const occurrences = new Map();
    let habituelle = 0;
    let max = 0;
    for (const { depart, arrivee } of passages) {
        const duree = arrivee - depart;
        const n = (occurrences.get(duree) ?? 0) + 1;
        occurrences.set(duree, n);
        if (n > max) [habituelle, max] = [duree, n];
    }
    return habituelle;
}

/**
 * sens = 1 : réseau normal. sens = -1 : réseau « en miroir » (arcs inversés, heures opposées),
 * sur lequel « arriver le plus tôt » revient à « partir le plus tard » dans le réseau normal.
 */
function construireQuais(horaires, durees, sens) {
    const quais = horaires.quais.map(([station, ligne, pmr]) =>
        ({ station, ligne, pmr: pmr === 1, trajets: new Map(), correspondances: [] }));

    horaires.parcours.forEach(({ terminus, quais: suite, courses }, id) => {
        const arrets = sens > 0 ? suite : [...suite].reverse();
        const parcours = { id, terminus, quais: arrets, nbCourses: courses.length };
        const listeCourses = courses.map(([service, depart, profil, profilArrivee = profil]) => {
            let departs = horaires.profils[profil].map(t => depart + t);
            let arrivees = horaires.profils[profilArrivee].map(t => depart + t);
            if (sens < 0) [departs, arrivees] = [arrivees.map(t => -t).reverse(), departs.map(t => -t).reverse()];
            return { parcours, service: horaires.services[service], departs, arrivees };
        });

        for (let i = 0; i < arrets.length - 1; i++) {
            const { trajets } = quais[arrets[i]];
            const vers = arrets[i + 1];
            if (!trajets.has(vers)) trajets.set(vers, { passages: [], parcours: [] });
            const trajet = trajets.get(vers);
            trajet.parcours.push({ parcours, i });
            for (const course of listeCourses) {
                trajet.passages.push({ depart: course.departs[i], arrivee: course.arrivees[i + 1], course, i });
            }
        }
    });

    for (const quai of quais) {
        for (const [vers, trajet] of quai.trajets) {
            trajet.passages.sort((a, b) => a.depart - b.depart);
            trajet.duree = durees.get(cleArete(quai.station, quais[vers].station, quai.ligne))
                ?? dureeHabituelle(trajet.passages);
        }
    }
    for (const [de, vers, duree] of horaires.correspondances) {
        if (sens > 0) quais[de].correspondances.push({ vers, duree });
        else quais[vers].correspondances.push({ vers: de, duree });
    }
    return quais;
}

export function construireReseau(graphe, horaires) {
    // graphe.json ne contient que le métro : les gares RER viennent de horaires.json
    const stations = new Map((horaires.stations ?? []).map(s => [s.id, s]));
    for (const s of graphe.sommets) stations.set(s.id, s);
    const durees = new Map(graphe.aretes.map(a => [cleArete(a.a, a.b, a.ligne), a.duree]));
    const quais = construireQuais(horaires, durees, 1);

    const quaisDesStations = new Map();
    quais.forEach((quai, i) => {
        if (!quaisDesStations.has(quai.station)) quaisDesStations.set(quai.station, []);
        quaisDesStations.get(quai.station).push(i);
    });

    return { stations, quais, quaisDesStations, periode: horaires.periode, horaires, durees, miroir: null };
}

// 'AAAA-MM-JJ' décalée de n jours, avec le jour de la semaine (0 = lundi)
function jourDeService(date, n) {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return { texte: d.toISOString().slice(0, 10).replaceAll('-', ''), jour: (d.getUTCDay() + 6) % 7 };
}

export function estActif(service, { texte, jour }) {
    if (service.retraits.includes(texte)) return false;
    if (service.ajouts.includes(texte)) return true;
    return service.jours[jour] === '1' && service.debut <= texte && texte <= service.fin;
}

// Recherche dichotomique du premier départ à partir de l'heure donnée
function premierDepart(passages, heure) {
    let gauche = 0;
    let droite = passages.length;
    while (gauche < droite) {
        const milieu = (gauche + droite) >> 1;
        if (passages[milieu].depart < heure) gauche = milieu + 1;
        else droite = milieu;
    }
    return gauche;
}

// La veille compte aussi : après minuit, ses courses sont notées 24:00, 25:00...
function prochainPassage({ passages }, temps, jours, parcours) {
    let meilleur = null;
    for (const { decalage, date } of jours) {
        for (let k = premierDepart(passages, temps - decalage); k < passages.length; k++) {
            const p = passages[k];
            if (meilleur && p.depart + decalage >= meilleur.arrivee) break;
            if (parcours && p.course.parcours !== parcours) continue;
            if (!estActif(p.course.service, date)) continue;
            const arrivee = p.arrivee + decalage;
            if (!meilleur || arrivee < meilleur.arrivee) {
                meilleur = { depart: p.depart + decalage, arrivee, course: p.course, i: p.i, decalage };
            }
        }
    }
    return meilleur;
}

/**
 * Passages vers le quai voisin à partir de l'heure donnée. Avec l'option PMR, on en retient
 * un par parcours : on ne peut pas toujours changer de train à l'arrêt suivant.
 */
function passagesSuivants(trajet, temps, jours, parParcours) {
    if (!jours) {
        const passage = { depart: temps, arrivee: temps + trajet.duree };
        return parParcours ? trajet.parcours.map(p => ({ ...passage, ...p })) : [passage];
    }
    if (!parParcours) return [prochainPassage(trajet, temps, jours)].filter(Boolean);
    return trajet.parcours.map(p => prochainPassage(trajet, temps, jours, p.parcours)).filter(Boolean);
}

// Passage suivant en restant dans le même train (ou sur le même parcours en Version 2)
function continuer(arc, temps, trajets) {
    const { course, decalage } = arc;
    const parcours = course?.parcours ?? arc.parcours;
    if (!parcours) return null;
    const i = arc.i + 1;
    const vers = parcours.quais[i + 1];
    if (vers === undefined) return null;
    if (!course) return { depart: temps, arrivee: temps + trajets.get(vers).duree, parcours, i, vers };
    return {
        depart: course.departs[i] + decalage,
        arrivee: course.arrivees[i + 1] + decalage,
        course, decalage, i, vers,
    };
}

/**
 * Dijkstra à deux critères : heure d'arrivée, puis nombre de changements de ligne.
 * Renvoie les arrivées qu'aucune autre ne bat à la fois sur les deux critères, de la plus
 * rapide à celle qui a le moins de changements (seulement la première si pareto = false).
 */
function dijkstra(quais, { sources, arrivees, heure, jours, pmr, autorise, pareto }) {
    const file = new FileDePriorite();
    // Plus petit nombre de changements avec lequel chaque état a déjà été traité
    const traites = new Map();
    const solutions = [];
    let limite = Infinity;

    // Sur un quai non accessible, on reste dans son train : l'état dépend alors du parcours
    const libre = quai => !pmr || quais[quai].pmr;
    const cle = ({ quai, arc }) => (libre(quai) ? quai : `${quai}/${(arc.course?.parcours ?? arc.parcours).id}`);

    function ajouter(etiquette) {
        if (etiquette.changements < limite && etiquette.changements < (traites.get(cle(etiquette)) ?? Infinity)) {
            file.ajouter(etiquette);
        }
    }

    for (const quai of sources) ajouter({ quai, temps: heure, changements: 0, arc: null, precedent: null });

    while (file.taille > 0) {
        const etiquette = file.extraire();
        const { quai, temps, changements, arc } = etiquette;
        const etat = cle(etiquette);
        if (changements >= limite || changements >= (traites.get(etat) ?? Infinity)) continue;
        if (!pareto && traites.has(etat)) continue;
        traites.set(etat, changements);

        if (arrivees.has(quai)) {
            solutions.push(etiquette);
            if (!pareto || changements === 0) break;
            limite = changements;
            continue;
        }

        const suivre = (vers, passage) => ajouter({
            quai: vers, temps: passage.arrivee, changements,
            arc: { ...passage, de: quai, vers }, precedent: etiquette,
        });
        const { trajets, correspondances } = quais[quai];
        const suite = arc && !arc.aPied ? continuer(arc, temps, trajets) : null;

        if (!libre(quai)) {
            if (suite) suivre(suite.vers, suite);
            continue;
        }
        for (const [vers, trajet] of trajets) {
            for (const passage of passagesSuivants(trajet, temps, jours, pmr)) {
                // À arrivée égale, on reste dans le même train
                const rester = !pmr && suite?.vers === vers && suite.arrivee <= passage.arrivee;
                suivre(vers, rester ? suite : passage);
            }
        }

        // Le trajet commence et finit dans un train, pas par une correspondance à pied
        if (sources.has(quai)) continue;
        for (const { vers, duree } of correspondances) {
            if (arrivees.has(vers) || !libre(vers) || !autorise(vers)) continue;
            // Version 2 : correspondance instantanée dans une même station
            const marche = !jours && quais[vers].station === quais[quai].station ? 0 : duree;
            ajouter({
                quai: vers, temps: temps + marche, changements: changements + 1,
                arc: { de: quai, vers, depart: temps, arrivee: temps + marche, aPied: true },
                precedent: etiquette,
            });
        }
    }
    return solutions;
}

function remonter(etiquette) {
    const chemin = [];
    for (let e = etiquette; e.arc; e = e.precedent) chemin.unshift(e.arc);
    return chemin;
}

// Reste dans le même train aussi longtemps que possible, sans arriver plus tard
function garderLeMemeTrain(chemin, heureDepart) {
    for (let k = chemin.length - 2; k >= 0; k--) {
        const arc = chemin[k];
        const suivant = chemin[k + 1];
        if (arc.aPied || suivant.aPied || suivant.i === 0) continue;

        const { course, decalage } = suivant;
        const i = suivant.i - 1;
        const depart = course.departs[i] + decalage;
        const present = k === 0 ? heureDepart : chemin[k - 1].arrivee;
        if (course.parcours.quais[i] === arc.de && depart >= present) {
            chemin[k] = { ...arc, depart, arrivee: course.arrivees[i + 1] + decalage, course, decalage, i };
        }
    }
}

// Regroupe les arcs parcourus sans changer de train
function decouper(quais, chemin) {
    const troncons = [];
    let marche = 0;

    for (const arc of chemin) {
        if (arc.aPied) {
            marche += arc.arrivee - arc.depart;
            continue;
        }
        const troncon = troncons.at(-1);
        const parcours = arc.course?.parcours ?? arc.parcours;
        const possibles = parcours ? [{ parcours, i: arc.i }] : quais[arc.de].trajets.get(arc.vers).parcours;

        let suite = [];
        if (troncon && troncon.arcs.at(-1).vers === arc.de) {
            const precedent = troncon.arcs.at(-1);
            if (!arc.course) {
                suite = troncon.possibles
                    .filter(p => p.parcours.quais[p.i + 1] === arc.de && p.parcours.quais[p.i + 2] === arc.vers)
                    .map(p => ({ parcours: p.parcours, i: p.i + 1 }));
            } else if (precedent.course === arc.course && precedent.decalage === arc.decalage) {
                suite = possibles;
            }
        }

        if (suite.length > 0) {
            troncon.arcs.push(arc);
            troncon.possibles = suite;
        } else {
            troncons.push({ arcs: [arc], possibles, marche });
            marche = 0;
        }
    }
    return troncons;
}

export function formaterHeure(secondes) {
    const minutes = ((Math.floor(secondes / 60) % 1440) + 1440) % 1440;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

// Met le chemin au format attendu par l'interface (voir js/ui.js)
function decrireItineraire(reseau, chemin, heureDepart, avecHeures) {
    const station = quai => reseau.stations.get(reseau.quais[quai].station);
    const arret = (quai, temps) => ({ station: station(quai), ...(avecHeures && { heure: formaterHeure(temps) }) });

    const etapes = [];
    let attenteTotale = 0;
    let attenteDepart = 0;
    let heure = heureDepart;
    let quaiPrecedent = null;

    for (const { arcs, possibles, marche } of decouper(reseau.quais, chemin)) {
        const premier = arcs[0];
        const dernier = arcs.at(-1);
        const attente = premier.depart - heure - marche;
        attenteTotale += attente;

        if (etapes.length === 0) {
            attenteDepart = attente;
        } else {
            etapes.push({
                type: 'correspondance',
                station: etapes.at(-1).arrivee.station,
                duree: marche,
                attente,
                memeLigne: premier.de === quaiPrecedent,
            });
        }

        // Plusieurs parcours possibles (Version 2) : on affiche le terminus le plus fréquent
        const { parcours } = possibles.reduce((a, b) => (b.parcours.nbCourses > a.parcours.nbCourses ? b : a));
        etapes.push({
            type: 'trajet',
            ligne: reseau.quais[premier.de].ligne,
            direction: parcours.terminus,
            depart: arret(premier.de, premier.depart),
            arrivee: arret(dernier.vers, dernier.arrivee),
            duree: dernier.arrivee - premier.depart,
            arrets: arcs.slice(0, -1).map(a => station(a.vers)),
        });
        heure = dernier.arrivee;
        quaiPrecedent = dernier.vers;
    }

    return {
        duree: heure - heureDepart,
        attente: attenteTotale,
        attenteDepart,
        correspondances: etapes.filter(e => e.type === 'correspondance' && !e.memeLigne).length,
        etapes,
    };
}

// Heure demandée et jours de service à consulter (la veille, le jour même et le lendemain)
function lireHoraire(reseau, horaire) {
    const date = horaire.date.replaceAll('-', '');
    const { debut, fin } = reseau.periode;
    if (date < debut || date > fin) {
        const lisible = d => `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}`;
        throw new Error(`Horaires disponibles du ${lisible(debut)} au ${lisible(fin)}.`);
    }
    const [h, m] = horaire.heure.split(':').map(Number);
    return {
        heure: h * 3600 + m * 60,
        jours: [-1, 0, 1].map(n => ({ decalage: n * JOUR, date: jourDeService(horaire.date, n) })),
    };
}

// Meilleur itinéraire selon le critère, sans les lignes exclues. Renvoie null s'il n'y en a pas.
function calculer(reseau, requete, gares, lignesExclues, avecCompromis) {
    const { version, horaire, critere, pmr, rer } = requete;
    const moinsDeChangements = critere === 'correspondances';
    const autorise = i => {
        const { ligne } = reseau.quais[i];
        return (rer || !estRer(ligne)) && !lignesExclues.has(ligne);
    };
    const utilisable = i => autorise(i) && (!pmr || reseau.quais[i].pmr);
    const options = {
        sources: new Set(gares.depart.filter(utilisable)),
        arrivees: new Set(gares.arrivee.filter(utilisable)),
        pmr,
        autorise,
        pareto: avecCompromis || moinsDeChangements,
    };
    const choisir = solutions => (moinsDeChangements ? solutions.at(-1) : solutions[0]);
    const avecHeures = version === '3';
    let { heure, jours } = avecHeures ? lireHoraire(reseau, horaire) : { heure: 0, jours: null };

    // Arriver avant : on cherche d'abord le départ le plus tardif dans le réseau en miroir
    if (avecHeures && horaire.type === 'arrivee') {
        reseau.miroir ??= construireQuais(reseau.horaires, reseau.durees, -1);
        const retour = choisir(dijkstra(reseau.miroir, {
            ...options,
            sources: options.arrivees,
            arrivees: options.sources,
            heure: -heure,
            jours: jours.map(j => ({ ...j, decalage: -j.decalage })),
        }));
        if (!retour) return null;
        heure = -retour.temps;
    }

    const solutions = dijkstra(reseau.quais, { ...options, heure, jours });
    const solution = choisir(solutions);
    if (!solution) return null;

    const decrire = etiquette => {
        const chemin = remonter(etiquette);
        if (avecHeures && !pmr) garderLeMemeTrain(chemin, heure);
        return decrireItineraire(reseau, chemin, heure, avecHeures);
    };
    const itineraire = decrire(solution);
    if (avecCompromis) itineraire.compromis = solutions.filter(s => s !== solution).map(decrire);
    return itineraire;
}

const signature = itineraire => itineraire.etapes.filter(e => e.type === 'trajet').map(e => e.ligne).join('>');

// Le meilleur itinéraire, puis des variantes raisonnables passant par d'autres lignes
function proposerAlternatives(reseau, requete, gares) {
    const meilleur = calculer(reseau, requete, gares, new Set(), true);
    if (!meilleur) return null;

    const { compromis, ...principal } = meilleur;
    const candidats = [...compromis];
    for (const ligne of new Set(signature(principal).split('>'))) {
        const variante = calculer(reseau, requete, gares, new Set([ligne]), false);
        if (variante) candidats.push(variante);
    }

    const dejaVus = new Set([signature(principal)]);
    const autres = candidats
        .sort((a, b) => (requete.critere === 'correspondances' && a.correspondances - b.correspondances)
            || a.duree - b.duree)
        .filter(it => {
            // On écarte les doublons et les détours trop longs
            if (dejaVus.has(signature(it)) || it.duree > principal.duree * 1.5 + 600) return false;
            dejaVus.add(signature(it));
            return true;
        });
    return [principal, ...autres].slice(0, ALTERNATIVES_MAX);
}

function quaisDeLaStation(reseau, { id }, { pmr, rer }) {
    const quais = reseau.quaisDesStations.get(id);
    if (!quais) throw new Error('Station inconnue.');

    const { nom } = reseau.stations.get(id);
    const ouverts = quais.filter(i => rer || !estRer(reseau.quais[i].ligne));
    if (ouverts.length === 0) throw new Error(`${nom} est une gare RER : cochez « Inclure le RER ».`);
    if (pmr && !ouverts.some(i => reseau.quais[i].pmr)) {
        throw new Error(`La station ${nom} n'est pas accessible en fauteuil roulant.`);
    }
    return ouverts;
}

/**
 * Requête de l'interface : { version, depart, arrivee, critere: 'duree' | 'correspondances',
 * pmr, rer, alternatives, horaire: { type: 'depart' | 'arrivee', date: 'AAAA-MM-JJ', heure: 'HH:MM' } }
 */
export function chercherItineraire(reseau, requete) {
    const { depart, arrivee } = requete;
    if (depart?.id === arrivee?.id) throw new Error('Les stations de départ et d\'arrivée sont identiques.');
    const gares = {
        depart: quaisDeLaStation(reseau, depart, requete),
        arrivee: quaisDeLaStation(reseau, arrivee, requete),
    };
    return requete.alternatives
        ? proposerAlternatives(reseau, requete, gares)
        : calculer(reseau, requete, gares, new Set(), false);
}
