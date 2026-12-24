# Métro, Efrei, Dodo

Application web qui représente le métro parisien par un graphe, vérifie sa connexité, construit son arbre couvrant de poids minimum et calcule des itinéraires à partir des horaires GTFS.

Projet du module *Algorithmes et théorie des graphes* (Efrei, L3 LSI BDML, semestre 5), réalisé en **Version 3**.

**Application en ligne :** https://metro-boulot-dodo.adrien-segalat.fr

## Fonctionnalités

- **Carte du réseau** : lignes et stations du métro parisien.
- **Connexité** : vérification par parcours en largeur ou en profondeur.
- **Arbre couvrant minimal** : algorithme de Kruskal, avec poids total et construction pas à pas.
- **Itinéraire** : algorithme de Dijkstra avec horaires, attentes et correspondances. L'application affiche le trajet, les lignes, les directions, les correspondances, les heures et la durée.
- **Affichage** : thème clair, sombre ou système, et couches de la carte à afficher ou masquer.

Bonus :

- lignes du RER (A à E) ;
- recherche à partir d'une heure d'arrivée souhaitée ;
- accessibilité en fauteuil roulant ;
- calendriers de service ;
- proposition de plusieurs itinéraires ;
- forte connexité : vérification en tenant compte des sens uniques (lignes 10 et 7 bis) ;
- stations critiques (points d'articulation), dont la fermeture coupe le réseau.

## Prérequis

| Outil | Usage |
| --- | --- |
| [Python 3](https://www.python.org/downloads/) | Serveur web local |
| [Node.js](https://nodejs.org/) 22.12 ou plus récent | Tests et régénération des données |
| Navigateur récent | Interface |
| Connexion Internet | MapLibre GL, polices et fond de carte chargés en ligne |

Aucune dépendance n'est à installer avec `pip` ou `npm`.

## Lancer l'application

Depuis la racine du projet :

```bash
python lancer.py
```

Le script lance le serveur et ouvre http://localhost:8000 dans le navigateur. Sous Linux ou macOS, la commande peut être `python3`.

Le fichier `index.html` ne doit pas être ouvert par un double-clic : le navigateur bloque alors le chargement des modules et des données.

Les horaires couvrent la période **du 29 février au 29 mars 2024**. La date choisie pour un itinéraire doit être comprise dans cet intervalle.

## Tests

```bash
node --test Version2_Version3/grapheTest.js
```

## Données

Les données GTFS proviennent d'[Île-de-France Mobilités](https://data.iledefrance-mobilites.fr/explore/dataset/offre-horaires-tc-gtfs-idfm/information/) (jeu du 2 mars 2024).

L'application utilise uniquement `graphe.json` et `horaires.json`, déjà fournis.

Pour les régénérer, il faut ajouter à la racine le fichier `stop_times.txt` (environ 676 Mo, trop volumineux pour GitHub), disponible avec les [données du sujet](DATA.md), puis lancer :

```bash
node Version2_Version3/graphe.js
node Version2_Version3/horaires.js
```

## Organisation du projet

```text
index.html               Page de l'application
css/style.css            Mise en forme
js/
  charger-donnees.js     Chargement des fichiers JSON
  main.js                Carte et liaison avec les algorithmes
  ui.js                  Composants de l'interface
Version2_Version3/
  connexite.js           Parcours BFS / DFS, connexité simple et forte, stations critiques
  kruskal.js             Union-find et Kruskal
  dijkstra.js            Tas binaire et recherche d'itinéraire
  rer.js                 Ajout du RER au réseau
  graphe.js              Génération de graphe.json
  horaires.js            Génération de horaires.json
  csv.js                 Lecture des fichiers GTFS
  grapheTest.js          Tests automatiques
graphe.json              Graphe statique du métro
horaires.json            Horaires du métro et du RER
lancer.py                Lancement de l'application
package.json             Version de Node.js et commandes
*.txt                    Fichiers GTFS
```

## Auteurs

DOUBLET Sacha, FORESTIER Johan, SEGALAT Adrien, VISENTIN Stella
