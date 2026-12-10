import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { finished } from "node:stream/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPERTOIRE_PROJET = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function extraire(ligne) {
  const champs = [];
  let courant = "";
  let entreGuillemets = false;

  for (const caractere of ligne) {
    if (caractere === '"') {
      entreGuillemets = !entreGuillemets;
    } else if (caractere === "," && !entreGuillemets) {
      champs.push(courant);
      courant = "";
    } else {
      courant += caractere;
    }
  }
  champs.push(courant);
  return champs;
}

function heureEnSecondes(heure) {
  const [h, m, s] = heure.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

async function* lireCsv(nomFichier) {
  const lecteur = createInterface({
    input: createReadStream(resolve(REPERTOIRE_PROJET, nomFichier)),
    crlfDelay: Infinity,
  });
  let entete = null;

  for await (const ligne of lecteur) {
    const champs = extraire(ligne);
    if (entete === null) {
      champs[0] = champs[0].replace(/^\uFEFF/, "");
      entete = champs;
      continue;
    }
    yield Object.fromEntries(entete.map((nom, index) => [nom, champs[index]]));
  }
}

export async function extraireDonnees() {
  const lignesMetro = new Map();
  for await (const route of lireCsv("routes.txt")) {
    if (route.route_type === "1" && route.agency_id === "IDFM:Operator_100") {
      lignesMetro.set(route.route_id, route.route_short_name);
    }
  }

  const trips = new Map();
  for await (const trip of lireCsv("trips.txt")) {
    if (lignesMetro.has(trip.route_id)) {
      trips.set(trip.trip_id, lignesMetro.get(trip.route_id));
    }
  }

  const stopTimes = new Map();
  for await (const stopTime of lireCsv("stop_times.txt")) {
    if (!trips.has(stopTime.trip_id)) continue;
    if (!stopTimes.has(stopTime.trip_id)) stopTimes.set(stopTime.trip_id, []);
    stopTimes.get(stopTime.trip_id).push({
      sequence: parseInt(stopTime.stop_sequence, 10),
      stop_id: stopTime.stop_id,
      arrival_time: heureEnSecondes(stopTime.arrival_time),
      departure_time: heureEnSecondes(stopTime.departure_time),
    });
  }
  for (const arrets of stopTimes.values()) {
    arrets.sort((a, b) => a.sequence - b.sequence);
  }

  const stops = new Map();
  for await (const stop of lireCsv("stops.txt")) {
    stops.set(stop.stop_id, {
      stop_name: stop.stop_name,
      stop_lat: parseFloat(stop.stop_lat),
      stop_lon: parseFloat(stop.stop_lon),
      stop_parent_station: stop.parent_station,
    });
  }

  return { lignesMetro, trips, stopTimes, stops };
}

async function ecrireTexte(sortie, texte) {
  if (!sortie.write(texte)) await once(sortie, "drain");
}

async function ecrireMap(sortie, map) {
  let premiereEntree = true;
  for (const entree of map) {
    if (!premiereEntree) await ecrireTexte(sortie, ",");
    await ecrireTexte(sortie, JSON.stringify(entree));
    premiereEntree = false;
  }
}

async function genererJson() {
  const donnees = await extraireDonnees();
  const cheminJson = resolve(REPERTOIRE_PROJET, "data", "extraire.json");
  const cheminTemporaire = `${cheminJson}.tmp`;
  await mkdir(dirname(cheminJson), { recursive: true });

  const sortie = createWriteStream(cheminTemporaire, { encoding: "utf8" });
  try {
    await ecrireTexte(sortie, "{");
    for (const [index, [nom, map]] of Object.entries(donnees).entries()) {
      if (index > 0) await ecrireTexte(sortie, ",");
      await ecrireTexte(sortie, `${JSON.stringify(nom)}:[`);
      await ecrireMap(sortie, map);
      await ecrireTexte(sortie, "]");
    }
    await ecrireTexte(sortie, "}");
    sortie.end();
    await finished(sortie);
    await rename(cheminTemporaire, cheminJson);
  } catch (erreur) {
    sortie.destroy();
    throw erreur;
  }

  console.log(`Données extraites dans ${cheminJson}`);
  for (const [nom, map] of Object.entries(donnees)) {
    console.log(`${nom}: ${map.size}`);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await genererJson();
}
