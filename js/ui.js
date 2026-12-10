/* =========================================================================
   Interface : navigation, panneaux, formulaires et affichage des résultats.

   Ce fichier ne contient AUCUN algorithme de graphe. Les calculs se branchent
   depuis js/main.js (ou un autre module) grâce à `UI.on(...)` :

     UI.on("itineraire", (requete) => resultat | Promise<resultat>)
     UI.on("connexite",  (requete) => resultat | Promise<resultat>)
     UI.on("acpm",       (requete) => resultat | Promise<resultat>)

   Formats attendus (durées en secondes) :
     Station     { id, nom, lignes?: string[], lat?, lon?, pmr? }
     Itinéraire  { duree, attente?, correspondances?, etapes: [
                     { type: "trajet", ligne: "7", direction,
                       depart: { station, heure? }, arrivee: { station, heure? },
                       duree, arrets?: Station[] },
                     { type: "correspondance", station, duree, attente? } ] }
     Connexité   { connexe, sommetsAtteints, totalSommets, aretes?, tempsMs?,
                   composantes: [{ taille, exemple? }] }
     ACPM        { algorithme, poidsTotal, sommets, examinees?,
                   etapes: [{ de: Station, a: Station, poids, ligne?, rejetee? }] }
   ========================================================================= */
(function () {
  "use strict";

  const $ = (sel, racine = document) => racine.querySelector(sel);
  const $$ = (sel, racine = document) => Array.from(racine.querySelectorAll(sel));
  const html = document.documentElement;
  const corps = $("#app-corps");

  /* ---------------------------------------------------------------------
     Données de référence (routes.txt, agence IDFM:Operator_100)
     --------------------------------------------------------------------- */
  const LIGNES = [
    { id: "1", route: "IDFM:C01371", couleur: "#FFBE00", texte: "#000000", terminus: "La Défense ↔ Château de Vincennes" },
    { id: "2", route: "IDFM:C01372", couleur: "#0055C8", texte: "#FFFFFF", terminus: "Porte Dauphine ↔ Nation" },
    { id: "3", route: "IDFM:C01373", couleur: "#6E6E00", texte: "#FFFFFF", terminus: "Pont de Levallois – Bécon ↔ Gallieni" },
    { id: "3B", route: "IDFM:C01386", couleur: "#6EC4E8", texte: "#000000", terminus: "Gambetta ↔ Porte des Lilas" },
    { id: "4", route: "IDFM:C01374", couleur: "#A0006E", texte: "#FFFFFF", terminus: "Porte de Clignancourt ↔ Bagneux – Lucie Aubrac" },
    { id: "5", route: "IDFM:C01375", couleur: "#FF7E2E", texte: "#000000", terminus: "Bobigny – Pablo Picasso ↔ Place d'Italie" },
    { id: "6", route: "IDFM:C01376", couleur: "#6ECA97", texte: "#000000", terminus: "Charles de Gaulle – Étoile ↔ Nation" },
    { id: "7", route: "IDFM:C01377", couleur: "#F49FB3", texte: "#000000", terminus: "La Courneuve ↔ Villejuif / Mairie d'Ivry" },
    { id: "7B", route: "IDFM:C01387", couleur: "#6ECA97", texte: "#000000", terminus: "Louis Blanc ↔ Pré-Saint-Gervais" },
    { id: "8", route: "IDFM:C01378", couleur: "#D282BE", texte: "#000000", terminus: "Balard ↔ Pointe du Lac" },
    { id: "9", route: "IDFM:C01379", couleur: "#B6BD00", texte: "#000000", terminus: "Pont de Sèvres ↔ Mairie de Montreuil" },
    { id: "10", route: "IDFM:C01380", couleur: "#C9910D", texte: "#000000", terminus: "Boulogne ↔ Gare d'Austerlitz" },
    { id: "11", route: "IDFM:C01381", couleur: "#704B1C", texte: "#FFFFFF", terminus: "Châtelet ↔ Mairie des Lilas" },
    { id: "12", route: "IDFM:C01382", couleur: "#007852", texte: "#FFFFFF", terminus: "Mairie d'Aubervilliers ↔ Mairie d'Issy" },
    { id: "13", route: "IDFM:C01383", couleur: "#6EC4E8", texte: "#000000", terminus: "Saint-Denis / Les Courtilles ↔ Châtillon" },
    { id: "14", route: "IDFM:C01384", couleur: "#62259D", texte: "#FFFFFF", terminus: "Mairie de Saint-Ouen ↔ Olympiades" },
  ];

  const FICHIERS_GTFS = [
    { nom: "agency.txt", role: "Opérateurs (RATP)" },
    { nom: "routes.txt", role: "Lignes · route_type = 1" },
    { nom: "trips.txt", role: "Courses par ligne" },
    { nom: "stops.txt", role: "Arrêts et stations" },
    { nom: "stop_times.txt", role: "Passages et durées" },
    { nom: "transfers.txt", role: "Correspondances" },
    { nom: "calendar.txt", role: "Jours de service", v3: true },
    { nom: "calendar_dates.txt", role: "Exceptions", v3: true },
    { nom: "pathways.txt", role: "Cheminements" },
    { nom: "stop_extensions.txt", role: "Codes complémentaires" },
  ];

  const ICONES_STATUT = { attente: "st-attente", encours: "st-encours", succes: "st-succes", echec: "st-echec" };
  const LIBELLES_STATUT = { attente: "en attente", encours: "en cours", succes: "réussi", echec: "échec" };

  /* ---------------------------------------------------------------------
     État et préférences
     --------------------------------------------------------------------- */
  const CLE_PREFS = "med:preferences";
  const prefs = Object.assign(
    { theme: "systeme", guirlande: true, neige: true, mouvementReduit: false, noms: true, sidebarReduite: null, version: "3" },
    lireJSON(CLE_PREFS)
  );

  const etat = {
    panneau: null,
    version: prefs.version === "2" ? "2" : "3",
    drawerOuvert: false,
    sidebarReduite: false,
    sidebarMobile: false,
    stations: [],
    selection: { depart: null, arrivee: null },
    modeSelection: null,
    drawerFermePourSelection: false,
    itineraires: [],
    itineraireActif: 0,
    lignesVisibles: new Set(LIGNES.map((l) => l.id)),
    statsLignes: {},
    acpm: { etapes: [], index: 0, lecture: false, minuterie: 0 },
  };

  function lireJSON(cle) {
    try { return JSON.parse(localStorage.getItem(cle) || "{}") || {}; } catch (e) { return {}; }
  }
  function sauverPrefs() {
    try { localStorage.setItem(CLE_PREFS, JSON.stringify(prefs)); } catch (e) { /* stockage indisponible */ }
  }

  /* ---------------------------------------------------------------------
     Événements : l'interface émet, la carte et les algorithmes écoutent
     --------------------------------------------------------------------- */
  const gestionnaires = {};
  function on(nom, fn) {
    (gestionnaires[nom] = gestionnaires[nom] || []).push(fn);
    return () => { gestionnaires[nom] = gestionnaires[nom].filter((g) => g !== fn); };
  }
  function emettre(nom, donnees) {
    (gestionnaires[nom] || []).forEach((fn) => {
      try { fn(donnees); } catch (e) { console.error(`[UI] gestionnaire « ${nom} »`, e); }
    });
  }
  const aGestionnaire = (nom) => (gestionnaires[nom] || []).length > 0;

  /* ---------------------------------------------------------------------
     Utilitaires
     --------------------------------------------------------------------- */
  const echapper = (texte) => String(texte ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const normaliser = (texte) => String(texte ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  const nombre = (n) => (n == null || Number.isNaN(Number(n)) ? "—" : Number(n).toLocaleString("fr-FR"));
  const estMobile = () => window.matchMedia("(max-width: 860px)").matches;
  const icone = (id, classe = "icon") => `<svg class="${classe}" aria-hidden="true"><use href="#${id}"/></svg>`;

  function formaterDuree(secondes) {
    if (secondes == null || Number.isNaN(Number(secondes))) return "—";
    const s = Math.round(Number(secondes));
    if (s < 60) return `${s} s`;
    const minutes = Math.round(s / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
  }

  // Poids d'arbre couvrant : on garde les secondes (un arrondi fausserait les cumuls)
  function formaterDureePrecise(secondes) {
    if (secondes == null || Number.isNaN(Number(secondes))) return "—";
    const s = Math.round(Number(secondes));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
    if (m) return r ? `${m} min ${String(r).padStart(2, "0")} s` : `${m} min`;
    return `${r} s`;
  }

  function ligne(id) {
    const cle = String(id ?? "").toUpperCase().replace(/BIS$/, "B");
    return LIGNES.find((l) => l.id === cle) || { id: String(id ?? "?"), couleur: "#89888d", texte: "#ffffff", terminus: "" };
  }

  function pastilleLigne(id, taille = "") {
    const l = ligne(id);
    const libelle = l.id.endsWith("B") ? `${l.id.slice(0, -1)}<small>bis</small>` : echapper(l.id);
    return `<span class="ligne-pastille ${taille}" style="--c:${l.couleur};--t:${l.texte}" title="Ligne ${echapper(l.id.replace(/B$/, " bis"))}">${libelle}</span>`;
  }

  function majTexte(el, texte) {
    if (!el || el.textContent === texte) return;
    el.textContent = texte;
    el.classList.remove("anim-texte");
    void el.offsetWidth;
    el.classList.add("anim-texte");
  }

  function flash(el) {
    el.classList.remove("valeur-maj");
    void el.offsetWidth;
    el.classList.add("valeur-maj");
  }

  function definirIconeStatut(svg, statut) {
    if (!svg) return;
    const precedent = svg.dataset.statut;
    svg.dataset.statut = statut;
    svg.querySelector("use").setAttribute("href", `#${ICONES_STATUT[statut] || ICONES_STATUT.attente}`);
    if (precedent !== statut && (statut === "succes" || statut === "echec")) {
      svg.classList.remove("pop");
      void svg.getBoundingClientRect();
      svg.classList.add("pop");
    }
  }

  function definirChargement(bouton, actif) {
    bouton.classList.toggle("est-chargement", actif);
    bouton.setAttribute("aria-busy", String(actif));
  }

  /* ---------------------------------------------------------------------
     Disposition : barre latérale, panneau, navigation
     --------------------------------------------------------------------- */
  const sidebar = $("#sidebar");
  const voile = $("#voile");
  const drawerCorps = $("#drawer-corps");
  const btnPanneau = $("#btn-panneau");
  const btnReduire = $("#btn-reduire");
  const btnMenu = $("#btn-menu");
  const sections = $$(".panneau[data-panel]");

  function disposition() {
    const styles = getComputedStyle(corps);
    return {
      gauche: parseFloat(styles.getPropertyValue("--sb")) || 0,
      droite: parseFloat(styles.getPropertyValue("--dr")) || 0,
      haut: parseFloat(styles.getPropertyValue("--h-contexte")) || 0,
      bas: parseFloat(styles.getPropertyValue("--neige-eff")) || 0,
    };
  }
  const emettreDisposition = () => {
    const d = disposition();
    // Les notifications se centrent sur la partie visible de la carte
    const visible = window.innerWidth - d.gauche - d.droite;
    html.style.setProperty("--centre-carte", visible >= 360 ? `${Math.round(d.gauche + visible / 2)}px` : "50%");
    emettre("disposition", d);
  };

  function basculerDrawer(ouvert = !etat.drawerOuvert) {
    etat.drawerOuvert = ouvert;
    corps.classList.toggle("drawer-ouvert", ouvert);
    btnPanneau.setAttribute("aria-expanded", String(ouvert));
    btnPanneau.dataset.tooltip = ouvert ? "Masquer le panneau (])" : "Afficher le panneau (])";
    if (ouvert && estMobile()) fermerSidebarMobile();
    emettreDisposition();
  }

  function reduireSidebar(reduite = !etat.sidebarReduite, memoriser = true) {
    etat.sidebarReduite = reduite;
    html.classList.remove("sidebar-reduite-init");
    corps.classList.toggle("sidebar-reduite", reduite);
    btnReduire.setAttribute("aria-expanded", String(!reduite));
    $(".nav-texte", btnReduire).textContent = reduite ? "Étendre la barre latérale" : "Réduire la barre latérale";
    btnReduire.dataset.tooltip = "Étendre la barre latérale";
    btnMenu.setAttribute("aria-expanded", String(!reduite));
    if (memoriser) { prefs.sidebarReduite = reduite; sauverPrefs(); }
    emettreDisposition();
  }

  function ouvrirSidebarMobile() {
    etat.sidebarMobile = true;
    corps.classList.add("sidebar-mobile-ouverte");
    voile.hidden = false;
    btnMenu.setAttribute("aria-expanded", "true");
  }
  function fermerSidebarMobile() {
    if (!etat.sidebarMobile) return;
    etat.sidebarMobile = false;
    corps.classList.remove("sidebar-mobile-ouverte");
    voile.hidden = true;
    btnMenu.setAttribute("aria-expanded", "false");
  }

  function afficherPanneau(nom, { ouvrir = true } = {}) {
    const cible = sections.find((s) => s.dataset.panel === nom) || sections[0];
    nom = cible.dataset.panel;
    const change = etat.panneau !== nom;
    etat.panneau = nom;

    if (change) {
      sections.forEach((s) => { s.hidden = s !== cible; });
      drawerCorps.scrollTop = 0;
      majTexte($("#drawer-titre"), cible.dataset.titre);
      majTexte($("#drawer-surtitre"), cible.dataset.surtitre);
      majTexte($("#fil-page"), cible.dataset.titre);
      document.title = `${cible.dataset.titre} · Métro, Efrei, Dodo`;
    }
    $$(".nav-item[data-panel]").forEach((a) => {
      const actif = a.dataset.panel === nom;
      a.classList.toggle("est-actif", actif);
      if (actif) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (nom !== "acpm") arreterLecture();
    if (ouvrir) basculerDrawer(true);
    if (estMobile()) fermerSidebarMobile();
    emettre("panneau", nom);
  }

  function panneauDepuisHash() {
    const nom = location.hash.replace(/^#\/?/, "");
    return sections.some((s) => s.dataset.panel === nom) ? nom : null;
  }

  function initialiserNavigation() {
    window.addEventListener("hashchange", () => afficherPanneau(panneauDepuisHash() || "overview"));

    // Un clic sur l'entrée active de la barre latérale replie le panneau (comportement « tiroir ») ;
    // tout autre lien vers le panneau courant se contente de le rouvrir.
    document.addEventListener("click", (e) => {
      const lien = e.target.closest('a[href^="#/"]');
      if (!lien || lien.getAttribute("href").slice(2) !== etat.panneau) return;
      e.preventDefault();
      if (lien.matches(".nav-item") && etat.drawerOuvert && !estMobile()) basculerDrawer(false);
      else afficherPanneau(etat.panneau);
    });

    btnPanneau.addEventListener("click", () => basculerDrawer());
    $("#btn-fermer-drawer").addEventListener("click", () => basculerDrawer(false));
    btnReduire.addEventListener("click", () => reduireSidebar());
    btnMenu.addEventListener("click", () => {
      if (estMobile()) etat.sidebarMobile ? fermerSidebarMobile() : ouvrirSidebarMobile();
      else reduireSidebar();
    });
    voile.addEventListener("click", fermerSidebarMobile);

    let mobilePrecedent = estMobile();
    window.addEventListener("resize", () => {
      const mobile = estMobile();
      if (mobile !== mobilePrecedent) {
        mobilePrecedent = mobile;
        fermerSidebarMobile();
        if (mobile && etat.drawerOuvert) basculerDrawer(false);
      }
      // Tant que l'utilisateur n'a rien choisi, la barre se replie d'elle-même sous 1200 px (comme GitLab)
      if (!mobile && prefs.sidebarReduite == null && etat.sidebarReduite !== window.innerWidth < 1200) {
        reduireSidebar(window.innerWidth < 1200, false);
      }
      emettreDisposition();
    });
  }

  /* ---------------------------------------------------------------------
     Version du projet (V2 : durées seules · V3 : horaires)
     --------------------------------------------------------------------- */
  function definirVersion(version, { memoriser = true } = {}) {
    etat.version = version === "2" ? "2" : "3";
    html.dataset.version = etat.version;
    $$('input[name="version"]').forEach((r) => { r.checked = r.value === etat.version; });

    const v3 = etat.version === "3";
    $$('[data-seulement="v3"]').forEach((el) => {
      el.classList.toggle("est-ouvert", v3);
      el.inert = !v3;
    });
    majTexte($("#fil-version"), v3 ? "Version 3 · Horaires" : "Version 2 · Durées");
    if (etat.itineraires.length) rendreItineraire();

    if (memoriser) { prefs.version = etat.version; sauverPrefs(); }
    emettre("version", etat.version);
  }

  /* ---------------------------------------------------------------------
     Thème, effets festifs et accessibilité
     --------------------------------------------------------------------- */
  const requeteSombre = window.matchMedia("(prefers-color-scheme: dark)");

  function appliquerTheme(choix, { memoriser = true } = {}) {
    prefs.theme = choix;
    const effectif = choix === "systeme" ? (requeteSombre.matches ? "dark" : "light") : choix;
    $$('input[name="theme"]').forEach((r) => { r.checked = r.value === choix; });
    $("#btn-theme").dataset.tooltip = effectif === "dark" ? "Passer en thème clair" : "Passer en thème sombre";
    if (memoriser) sauverPrefs();
    if (html.dataset.theme === effectif) return;

    html.classList.add("theme-transition");
    html.dataset.theme = effectif;
    clearTimeout(appliquerTheme.minuterie);
    appliquerTheme.minuterie = setTimeout(() => html.classList.remove("theme-transition"), 400);
    emettre("theme", effectif);
  }

  function definirFestif({ guirlande = prefs.guirlande, neige = prefs.neige } = {}) {
    prefs.guirlande = guirlande;
    prefs.neige = neige;
    html.classList.toggle("sans-guirlande", !guirlande);
    html.classList.toggle("sans-neige", !neige);
    $("#pref-guirlande").checked = guirlande;
    $("#pref-neige").checked = neige;
    const btn = $("#btn-festif");
    btn.setAttribute("aria-pressed", String(guirlande || neige));
    btn.dataset.tooltip = guirlande || neige ? "Désactiver les effets festifs" : "Activer les effets festifs";
    sauverPrefs();
    emettreDisposition();
  }

  function definirMouvementReduit(actif) {
    prefs.mouvementReduit = actif;
    html.classList.toggle("mouvement-reduit", actif);
    $("#pref-mouvement").checked = actif;
    sauverPrefs();
  }

  function initialiserPreferences() {
    $("#btn-theme").addEventListener("click", () => appliquerTheme(html.dataset.theme === "dark" ? "light" : "dark"));
    $$('input[name="theme"]').forEach((r) => r.addEventListener("change", () => appliquerTheme(r.value)));
    requeteSombre.addEventListener("change", () => { if (prefs.theme === "systeme") appliquerTheme("systeme", { memoriser: false }); });

    $("#btn-festif").addEventListener("click", () => {
      const actif = prefs.guirlande || prefs.neige;
      definirFestif({ guirlande: !actif, neige: !actif });
      toast(actif ? "Effets festifs désactivés." : "Joyeuses fêtes ! Guirlande et neige activées.", { type: "festif", icone: "i-flocon" });
    });
    $("#pref-guirlande").addEventListener("change", (e) => definirFestif({ guirlande: e.target.checked }));
    $("#pref-neige").addEventListener("change", (e) => definirFestif({ neige: e.target.checked }));
    $("#pref-mouvement").addEventListener("change", (e) => definirMouvementReduit(e.target.checked));
    $("#pref-noms").addEventListener("change", (e) => definirCouche("noms", e.target.checked));

    $$('input[name="version"]').forEach((r) => r.addEventListener("change", () => definirVersion(r.value)));

    appliquerTheme(prefs.theme, { memoriser: false });
    definirFestif();
    definirMouvementReduit(Boolean(prefs.mouvementReduit));
    $("#pref-noms").checked = prefs.noms !== false;
  }

  /* ---------------------------------------------------------------------
     Couches de la carte
     --------------------------------------------------------------------- */
  function definirCouche(couche, visible) {
    $$(`[data-couche="${couche}"]`).forEach((c) => { c.checked = visible; });
    if (couche === "noms") {
      prefs.noms = visible;
      $("#pref-noms").checked = visible;
      sauverPrefs();
    }
    emettre("couche", { couche, visible });
  }

  /* ---------------------------------------------------------------------
     Menus déroulants
     --------------------------------------------------------------------- */
  let menuOuvert = null;

  function ouvrirMenu(bouton, menu) {
    fermerMenu();
    menu.hidden = false;
    bouton.setAttribute("aria-expanded", "true");
    menuOuvert = { bouton, menu };
  }
  function fermerMenu(rendreFocus = false) {
    if (!menuOuvert) return false;
    menuOuvert.menu.hidden = true;
    menuOuvert.bouton.setAttribute("aria-expanded", "false");
    if (rendreFocus) menuOuvert.bouton.focus();
    menuOuvert = null;
    return true;
  }

  function initialiserMenus() {
    const bouton = $("#btn-couches");
    const menu = $("#menu-couches");
    bouton.addEventListener("click", () => (menuOuvert ? fermerMenu() : ouvrirMenu(bouton, menu)));
    document.addEventListener("pointerdown", (e) => {
      if (menuOuvert && !menuOuvert.menu.contains(e.target) && !menuOuvert.bouton.contains(e.target)) fermerMenu();
    });
    $$("[data-couche]", menu).forEach((c) => c.addEventListener("change", () => definirCouche(c.dataset.couche, c.checked)));
    $("[data-couche='noms']", menu).checked = prefs.noms !== false;
    $("#btn-recentrer").addEventListener("click", () => emettre("recentrer"));
  }

  /* ---------------------------------------------------------------------
     Infobulles (un seul élément positionné, pas de débordement)
     --------------------------------------------------------------------- */
  const infobulle = $("#infobulle");
  let cibleInfobulle = null;
  let minuterieInfobulle = 0;

  function montrerInfobulle(cible) {
    if (!cible.isConnected) return;
    if (cible.closest(".sidebar") && !(etat.sidebarReduite && !estMobile())) return;
    const texte = cible.dataset.tooltip;
    if (!texte) return;

    infobulle.textContent = texte;
    const r = cible.getBoundingClientRect();
    const b = { width: infobulle.offsetWidth, height: infobulle.offsetHeight };
    const marge = 8;
    let x;
    let y;
    if (cible.closest(".sidebar")) {
      x = r.right + marge;
      y = r.top + (r.height - b.height) / 2;
    } else {
      x = r.left + (r.width - b.width) / 2;
      y = r.bottom + marge;
      if (y + b.height > window.innerHeight - marge) y = r.top - b.height - marge;
    }
    x = Math.max(marge, Math.min(x, window.innerWidth - b.width - marge));
    infobulle.style.setProperty("--x", `${Math.round(x)}px`);
    infobulle.style.setProperty("--y", `${Math.round(y)}px`);
    infobulle.classList.add("est-visible");
  }

  function masquerInfobulle() {
    clearTimeout(minuterieInfobulle);
    cibleInfobulle = null;
    infobulle.classList.remove("est-visible");
  }

  function initialiserInfobulles() {
    infobulle.hidden = false;
    document.addEventListener("pointerover", (e) => {
      const cible = e.target.closest("[data-tooltip]");
      if (cible === cibleInfobulle) return;
      masquerInfobulle();
      if (!cible || e.pointerType === "touch") return;
      cibleInfobulle = cible;
      minuterieInfobulle = setTimeout(() => montrerInfobulle(cible), 400);
    });
    document.addEventListener("pointerout", (e) => { if (!e.relatedTarget) masquerInfobulle(); });
    document.addEventListener("focusin", (e) => {
      const cible = e.target.closest("[data-tooltip]");
      masquerInfobulle();
      if (cible && cible.matches(":focus-visible")) {
        cibleInfobulle = cible;
        montrerInfobulle(cible);
      }
    });
    document.addEventListener("focusout", masquerInfobulle);
    document.addEventListener("pointerdown", masquerInfobulle);
    document.addEventListener("keydown", masquerInfobulle);
    document.addEventListener("scroll", masquerInfobulle, true);
  }

  /* ---------------------------------------------------------------------
     Notifications (toasts)
     --------------------------------------------------------------------- */
  const conteneurToasts = $("#toasts");
  const ICONES_TOAST = { info: "i-info", succes: "i-succes", danger: "i-alerte", avert: "i-alerte", festif: "i-flocon" };

  function toast(message, { type = "info", icone: id, duree = 4200 } = {}) {
    const el = document.createElement("div");
    el.className = "toast";
    el.dataset.type = type;
    el.setAttribute("role", type === "danger" ? "alert" : "status");
    el.innerHTML = `${icone(id || ICONES_TOAST[type] || "i-info")}<span class="toast-texte"></span>
      <button class="btn-fantome btn-icone" type="button">${icone("i-fermer")}<span class="sr-only">Fermer la notification</span></button>`;
    $(".toast-texte", el).textContent = message;
    conteneurToasts.appendChild(el);

    const toasts = $$(".toast:not(.est-sortie)", conteneurToasts);
    if (toasts.length > 3) fermerToast(toasts[0]);

    let minuterie = setTimeout(() => fermerToast(el), duree);
    el.addEventListener("mouseenter", () => clearTimeout(minuterie));
    el.addEventListener("mouseleave", () => { minuterie = setTimeout(() => fermerToast(el), 1800); });
    $("button", el).addEventListener("click", () => fermerToast(el));
    return el;
  }

  function fermerToast(el) {
    if (el.classList.contains("est-sortie")) return;
    el.classList.add("est-sortie");
    const retirer = () => el.remove();
    el.addEventListener("animationend", retirer, { once: true });
    setTimeout(retirer, 400);
  }

  /* ---------------------------------------------------------------------
     Modale d'aide (raccourcis clavier)
     --------------------------------------------------------------------- */
  const modale = $("#modale-aide");
  let focusAvantModale = null;

  function ouvrirAide() {
    if (!modale.hidden) return;
    focusAvantModale = document.activeElement;
    modale.classList.remove("est-sortie");
    modale.hidden = false;
    $("[data-fermer-modale]", modale).focus();
  }
  function fermerAide() {
    if (modale.hidden || modale.classList.contains("est-sortie")) return;
    modale.classList.add("est-sortie");
    let fini = false;
    const finir = () => {
      if (fini) return;
      fini = true;
      modale.hidden = true;
      modale.classList.remove("est-sortie");
      if (focusAvantModale && focusAvantModale.isConnected) focusAvantModale.focus();
    };
    // Repli si l'animation ne se termine pas (onglet en arrière-plan, animations suspendues)
    modale.addEventListener("animationend", finir, { once: true });
    setTimeout(finir, 260);
  }

  function initialiserModale() {
    $("#btn-aide").addEventListener("click", ouvrirAide);
    $$("[data-ouvrir-aide]").forEach((b) => b.addEventListener("click", ouvrirAide));
    $("[data-fermer-modale]", modale).addEventListener("click", fermerAide);
    modale.addEventListener("click", (e) => { if (e.target === modale) fermerAide(); });
    modale.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const focusables = $$("button, [href], input, select, [tabindex]:not([tabindex='-1'])", modale);
      const premier = focusables[0];
      const dernier = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
    });
  }

  /* ---------------------------------------------------------------------
     Stations et autocomplétion
     --------------------------------------------------------------------- */
  function normaliserStation(s) {
    if (!s) return null;
    return {
      id: String(s.id ?? s.stop_id ?? s.nom ?? s.stop_name),
      nom: s.nom ?? s.stop_name ?? String(s.id),
      lignes: (s.lignes || []).map(String),
      lat: s.lat != null ? Number(s.lat) : s.stop_lat != null ? Number(s.stop_lat) : undefined,
      lon: s.lon != null ? Number(s.lon) : s.stop_lon != null ? Number(s.stop_lon) : undefined,
      pmr: s.pmr,
    };
  }

  function rechercherStations(texte, limite = 8) {
    const requete = normaliser(texte);
    if (!requete) return [];
    const debut = [];
    const contenu = [];
    for (const s of etat.stations) {
      const nom = normaliser(s.nom);
      if (nom.startsWith(requete)) debut.push(s);
      else if (nom.includes(requete)) contenu.push(s);
      if (debut.length >= limite) break;
    }
    return debut.concat(contenu).slice(0, limite);
  }

  function surligner(nom, texte) {
    const i = normaliser(nom).indexOf(normaliser(texte));
    if (i < 0 || !texte) return echapper(nom);
    const n = normaliser(texte).length;
    return `${echapper(nom.slice(0, i))}<mark>${echapper(nom.slice(i, i + n))}</mark>${echapper(nom.slice(i + n))}`;
  }

  function creerAutocompletion(champ, liste, surChoix) {
    let resultats = [];
    let actif = -1;

    function fermer() {
      liste.hidden = true;
      champ.setAttribute("aria-expanded", "false");
      champ.removeAttribute("aria-activedescendant");
      actif = -1;
    }

    function rendre() {
      const texte = champ.value;
      resultats = rechercherStations(texte);
      actif = resultats.length ? 0 : -1;
      if (!etat.stations.length) {
        liste.innerHTML = `<li class="suggestion-vide">Aucune station chargée pour le moment.</li>`;
      } else if (!resultats.length) {
        liste.innerHTML = `<li class="suggestion-vide">Aucune station ne correspond à « ${echapper(texte)} ».</li>`;
      } else {
        liste.innerHTML = resultats.map((s, i) => `
          <li class="suggestion" role="option" id="${liste.id}-${i}" data-index="${i}" aria-selected="${i === actif}">
            ${icone("i-metro")}
            <span class="suggestion-nom">${surligner(s.nom, texte)}</span>
            <span class="pastilles">${s.lignes.map((l) => pastilleLigne(l, "sm")).join("")}</span>
          </li>`).join("");
      }
      liste.hidden = false;
      champ.setAttribute("aria-expanded", "true");
      majActif();
    }

    function majActif() {
      $$(".suggestion", liste).forEach((li, i) => li.setAttribute("aria-selected", String(i === actif)));
      const li = $(`#${liste.id}-${actif}`);
      if (li) {
        champ.setAttribute("aria-activedescendant", li.id);
        li.scrollIntoView({ block: "nearest" });
      } else {
        champ.removeAttribute("aria-activedescendant");
      }
    }

    function choisir(i) {
      const station = resultats[i];
      if (!station) return;
      champ.value = station.nom;
      fermer();
      surChoix(station);
    }

    champ.addEventListener("input", () => (champ.value.trim() ? rendre() : fermer()));
    champ.addEventListener("focus", () => { if (champ.value.trim() && liste.hidden) rendre(); });
    champ.addEventListener("blur", () => setTimeout(fermer, 120));
    champ.addEventListener("keydown", (e) => {
      const ouvert = !liste.hidden;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!ouvert) { if (champ.value.trim()) rendre(); return; }
        if (!resultats.length) return;
        actif = (actif + (e.key === "ArrowDown" ? 1 : -1) + resultats.length) % resultats.length;
        majActif();
      } else if (e.key === "Enter" && ouvert && actif >= 0) {
        e.preventDefault();
        choisir(actif);
      } else if (e.key === "Escape" && ouvert) {
        e.preventDefault();
        e.stopPropagation();
        fermer();
      }
    });
    liste.addEventListener("mousedown", (e) => {
      const li = e.target.closest(".suggestion");
      if (!li) return;
      e.preventDefault();
      choisir(Number(li.dataset.index));
    });
    return { fermer };
  }

  /* ---------------------------------------------------------------------
     Formulaire d'itinéraire
     --------------------------------------------------------------------- */
  const form = $("#form-itineraire");
  const champs = { depart: $("#depart"), arrivee: $("#arrivee") };
  const resultatsItineraire = $("#resultats-itineraire");

  function erreurChamp(nom, message) {
    const champ = champs[nom];
    const p = $(`#${nom}-erreur`);
    champ.setAttribute("aria-invalid", String(Boolean(message)));
    p.hidden = !message;
    p.textContent = message || "";
  }

  function selectionnerStation(nom, station) {
    const s = normaliserStation(station);
    etat.selection[nom] = s;
    champs[nom].value = s ? s.nom : "";
    erreurChamp(nom, "");
    emettre("station", { champ: nom, station: s });
  }

  function resumeOptions() {
    const critere = form.elements.critere.value === "correspondances" ? "Moins de correspondances" : "Le plus rapide";
    const extras = [];
    if (form.elements.pmr.checked) extras.push("PMR");
    if (form.elements.alternatives.checked) extras.push("alternatives");
    if (form.elements.rer.checked) extras.push("RER");
    $("#options-resume").textContent = [critere, ...extras].join(" · ");
  }

  function lireRequete() {
    const requete = {
      version: etat.version,
      depart: etat.selection.depart,
      arrivee: etat.selection.arrivee,
      horaire: null,
      critere: form.elements.critere.value,
      pmr: form.elements.pmr.checked,
      alternatives: form.elements.alternatives.checked,
      rer: form.elements.rer.checked,
    };
    if (etat.version === "3") {
      requete.horaire = { type: form.elements.typeHoraire.value, date: form.elements.date.value, heure: form.elements.heure.value };
    }
    return requete;
  }

  function validerItineraire() {
    let valide = true;
    ["depart", "arrivee"].forEach((nom) => {
      const texte = champs[nom].value.trim();
      if (!etat.selection[nom] && texte) {
        const exact = etat.stations.find((s) => normaliser(s.nom) === normaliser(texte));
        if (exact) etat.selection[nom] = exact;
      }
      if (!texte) {
        erreurChamp(nom, nom === "depart" ? "Choisissez une station de départ." : "Choisissez une station d'arrivée.");
        valide = false;
      } else if (!etat.selection[nom] && etat.stations.length) {
        erreurChamp(nom, "Sélectionnez une station dans la liste proposée.");
        valide = false;
      }
    });
    const { depart, arrivee } = etat.selection;
    if (valide && depart && arrivee && depart.id === arrivee.id) {
      erreurChamp("arrivee", "La station d'arrivée doit être différente du départ.");
      valide = false;
    }
    if (etat.version === "3") {
      ["date", "heure"].forEach((nom) => {
        const champ = form.elements[nom];
        const ok = champ.checkValidity();
        champ.setAttribute("aria-invalid", String(!ok));
        if (!ok) valide = false;
      });
      if (!form.elements.date.checkValidity()) toast("Choisissez une date entre le 27/02/2024 et le 30/03/2024.", { type: "avert" });
    }
    if (!valide) {
      const premier = $('[aria-invalid="true"]', form);
      if (premier) premier.focus();
    }
    return valide;
  }

  function etatResultats(conteneur, nomEtat) {
    $$(":scope > [data-etat]", conteneur).forEach((el) => { el.hidden = el.dataset.etat !== nomEtat; });
  }

  async function lancerCalcul(nom, requete, { bouton, conteneur, afficher, libelle }) {
    if (!aGestionnaire(nom)) {
      toast(`${libelle} : l'algorithme n'est pas encore branché (voir js/main.js).`, { type: "info" });
      return;
    }
    definirChargement(bouton, true);
    if (conteneur) etatResultats(conteneur, "chargement");
    try {
      const debut = performance.now();
      const resultat = await Promise.resolve().then(() => gestionnaires[nom][0](requete));
      const duree = performance.now() - debut;
      await attendre(Math.max(0, 350 - duree)); // évite un flash du squelette
      afficher(resultat, duree);
    } catch (erreur) {
      console.error(erreur);
      if (nom === "itineraire") afficherErreurItineraire(erreur && erreur.message);
      else if (conteneur) etatResultats(conteneur, "vide");
      toast(erreur && erreur.message ? erreur.message : "Le calcul a échoué.", { type: "danger" });
    } finally {
      definirChargement(bouton, false);
    }
  }

  function initialiserFormulaire() {
    ["depart", "arrivee"].forEach((nom) => {
      const champ = champs[nom];
      creerAutocompletion(champ, $(`#${nom}-liste`), (station) => selectionnerStation(nom, station));
      champ.addEventListener("input", () => {
        erreurChamp(nom, "");
        if (etat.selection[nom] && etat.selection[nom].nom !== champ.value) {
          etat.selection[nom] = null;
          emettre("station", { champ: nom, station: null });
        }
      });
    });

    $("#btn-inverser").addEventListener("click", (e) => {
      const { depart, arrivee } = etat.selection;
      const textes = [champs.depart.value, champs.arrivee.value];
      etat.selection = { depart: arrivee, arrivee: depart };
      champs.depart.value = textes[1];
      champs.arrivee.value = textes[0];
      erreurChamp("depart", "");
      erreurChamp("arrivee", "");
      e.currentTarget.classList.toggle("est-tourne");
      emettre("station", { champ: "depart", station: etat.selection.depart });
      emettre("station", { champ: "arrivee", station: etat.selection.arrivee });
    });

    $$("[data-choisir]").forEach((b) => b.addEventListener("click", () => {
      etat.modeSelection === b.dataset.choisir ? terminerSelectionCarte() : demarrerSelectionCarte(b.dataset.choisir);
    }));
    $("#btn-annuler-selection").addEventListener("click", terminerSelectionCarte);

    const btnOptions = $("#btn-options");
    btnOptions.addEventListener("click", () => {
      const ouvert = btnOptions.getAttribute("aria-expanded") !== "true";
      btnOptions.setAttribute("aria-expanded", String(ouvert));
      const region = $("#options-contenu");
      region.classList.toggle("est-ouvert", ouvert);
      region.inert = !ouvert;
    });
    $("#options-contenu").inert = true;
    form.addEventListener("change", (e) => {
      if (["critere", "pmr", "alternatives", "rer"].includes(e.target.name)) resumeOptions();
      if (e.target.name === "date" || e.target.name === "heure") e.target.setAttribute("aria-invalid", "false");
    });
    resumeOptions();

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validerItineraire()) return;
      lancerCalcul("itineraire", lireRequete(), {
        bouton: $("#btn-rechercher"),
        conteneur: resultatsItineraire,
        libelle: "Itinéraire",
        afficher: (resultat) => afficherItineraires(resultat),
      });
    });
  }

  /* Sélection d'une station directement sur la carte */
  const bandeau = $("#bandeau-selection");

  function demarrerSelectionCarte(nom) {
    if (!etat.stations.length) {
      toast("Aucune station n'est encore affichée sur la carte.", { type: "info" });
      return;
    }
    etat.modeSelection = nom;
    corps.classList.add("mode-selection");
    $("#bandeau-selection-texte").textContent = `Cliquez sur une station pour définir ${nom === "depart" ? "le départ" : "l'arrivée"}`;
    bandeau.hidden = false;
    $$("[data-choisir]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.choisir === nom)));
    if (estMobile() && etat.drawerOuvert) {
      etat.drawerFermePourSelection = true;
      basculerDrawer(false);
    }
    emettre("mode-selection", nom);
  }

  function terminerSelectionCarte() {
    if (!etat.modeSelection) return false;
    etat.modeSelection = null;
    corps.classList.remove("mode-selection");
    bandeau.hidden = true;
    $$("[data-choisir]").forEach((b) => b.setAttribute("aria-pressed", "false"));
    if (etat.drawerFermePourSelection) {
      etat.drawerFermePourSelection = false;
      basculerDrawer(true);
    }
    emettre("mode-selection", null);
    return true;
  }

  /** Appelé par la carte lors d'un clic sur une station. Renvoie true si le clic a été consommé. */
  function stationCliquee(station) {
    if (!etat.modeSelection) return false;
    const nom = etat.modeSelection;
    selectionnerStation(nom, station);
    terminerSelectionCarte();
    afficherPanneau("itineraire");
    return true;
  }

  /* ---------------------------------------------------------------------
     Affichage d'un itinéraire
     --------------------------------------------------------------------- */
  function afficherErreurItineraire(message) {
    $("[data-etat='erreur'] [data-message]", resultatsItineraire).textContent =
      message || "Aucun chemin ne relie ces deux stations avec les options choisies.";
    etatResultats(resultatsItineraire, "erreur");
  }

  function afficherItineraires(resultat) {
    const liste = (Array.isArray(resultat) ? resultat : [resultat]).filter(Boolean);
    if (!liste.length) {
      afficherErreurItineraire();
      return;
    }
    etat.itineraires = liste;
    etat.itineraireActif = 0;
    rendreItineraire();
    etatResultats(resultatsItineraire, "resultat");
    emettre("itineraire-affiche", liste[0]);
  }

  function syntheseItineraire(it) {
    const etapes = it.etapes || [];
    const trajets = etapes.filter((e) => e.type === "trajet");
    const correspondances = etapes.filter((e) => e.type === "correspondance");
    return {
      duree: it.duree ?? etapes.reduce((t, e) => t + (e.duree || 0) + (e.attente || 0), 0),
      correspondances: it.correspondances ?? correspondances.length,
      stations: it.stations ?? trajets.reduce((t, e) => t + (e.arrets || []).length + 1, 0) + 1,
      attente: it.attente ?? correspondances.reduce((t, e) => t + (e.attente || 0), 0),
      depart: trajets[0] && trajets[0].depart,
      arrivee: trajets.length ? trajets[trajets.length - 1].arrivee : null,
      lignes: trajets.map((e) => e.ligne),
    };
  }

  function rendreAlternatives() {
    const conteneur = $("#alternatives");
    conteneur.hidden = etat.itineraires.length < 2;
    conteneur.innerHTML = etat.itineraires.map((it, i) => {
      const s = syntheseItineraire(it);
      return `<button class="alternative" type="button" role="tab" aria-selected="${i === etat.itineraireActif}" data-alternative="${i}">
          <strong>${formaterDuree(s.duree)}</strong>
          <span class="pastilles">${s.lignes.map((l) => pastilleLigne(l, "sm")).join("")}</span>
          <small>${s.correspondances} corresp.</small>
        </button>`;
    }).join("");
  }

  function rendreItineraire() {
    rendreAlternatives();
    const it = etat.itineraires[etat.itineraireActif];
    if (!it) return;
    const s = syntheseItineraire(it);
    const v3 = etat.version === "3";
    const avecHeures = v3 && (it.etapes || []).some((e) => e.depart && e.depart.heure);
    const nomStation = (x) => (x && x.station ? x.station.nom ?? x.station : "");

    const resume = `
      <div class="resume-trajet">
        <div class="resume-haut">
          <div class="resume-duree">${dureeGrande(s.duree)}</div>
          ${avecHeures && s.depart && s.arrivee ? `<span class="resume-horaires"><b>${echapper(s.depart.heure)}</b>${icone("i-chevron-droite", "icon icon-xs")}<b>${echapper(s.arrivee.heure)}</b></span>` : ""}
        </div>
        <div class="resume-lignes">${s.lignes.map((l) => pastilleLigne(l, "lg")).join(icone("i-chevron-droite", "icon icon-xs"))}</div>
        <dl class="resume-meta">
          <div><dt>Correspondances</dt><dd>${s.correspondances}</dd></div>
          <div><dt>Stations</dt><dd>${s.stations}</dd></div>
          ${v3 ? `<div><dt>Attente totale</dt><dd>${formaterDuree(s.attente)}</dd></div>` : ""}
        </dl>
      </div>`;

    const etapes = it.etapes || [];
    const items = [];
    etapes.forEach((e, k) => {
      if (e.type === "trajet") {
        const l = ligne(e.ligne);
        const finale = k === etapes.length - 1;
        items.push(itemStation({
          nom: nomStation(e.depart), heure: e.depart && e.depart.heure, sousTitre: k === 0 ? "Départ" : "",
          avant: k > 0 ? "marche" : null, apres: l.couleur, point: l.couleur,
        }, items.length));
        items.push(itemTroncon(e, l, k, items.length));
        items.push(itemStation({
          nom: nomStation(e.arrivee), heure: e.arrivee && e.arrivee.heure,
          sousTitre: finale ? "Arrivée" : "Correspondance", avant: l.couleur, apres: finale ? null : "marche",
          point: l.couleur, classe: finale ? "frise-arrivee" : "",
        }, items.length));
      } else if (e.type === "correspondance") {
        items.push(itemMarche(e, v3, items.length));
      }
    });

    $("#itineraire-detail").innerHTML = `${resume}<ol class="frise${avecHeures ? "" : " sans-heures"}">${items.join("")}</ol>`;
  }

  function dureeGrande(secondes) {
    const texte = formaterDuree(secondes);
    const m = texte.match(/^(\d+) (min|s)$/);
    return m ? `<strong>${m[1]}</strong><span>${m[2]}</span>` : `<strong>${echapper(texte)}</strong>`;
  }

  function itemStation({ nom, heure, sousTitre, avant, apres, point, classe = "" }, i) {
    const classes = ["frise-station", classe, avant === "marche" ? "avant-marche" : "", apres === "marche" ? "apres-marche" : ""].filter(Boolean).join(" ");
    const styles = [
      `--i:${i}`,
      avant && avant !== "marche" ? `--c-avant:${avant}` : "",
      apres && apres !== "marche" ? `--c-apres:${apres}` : "",
      point ? `--c-point:${point}` : "",
    ].filter(Boolean).join(";");
    return `<li class="${classes}" style="${styles}">
        <span class="frise-heure">${echapper(heure || "")}</span>
        <span class="frise-rail"><span class="frise-point"></span></span>
        <div class="frise-contenu"><strong>${echapper(nom)}</strong>${sousTitre ? `<small>${echapper(sousTitre)}</small>` : ""}</div>
      </li>`;
  }

  function itemTroncon(e, l, k, i) {
    const arrets = e.arrets || [];
    const nb = arrets.length + 1;
    const detail = `${nb} arrêt${nb > 1 ? "s" : ""} · ${formaterDuree(e.duree)}`;
    const id = `arrets-${etat.itineraireActif}-${k}`;
    const liste = arrets.length
      ? `<button class="troncon-arrets" type="button" aria-expanded="false" aria-controls="${id}">${icone("i-chevron-droite", "icon icon-xs")}${detail}</button>
         <div class="repliable" id="${id}" inert><div class="repliable-contenu"><ul class="arrets-inter">${arrets.map((a) => `<li>${echapper(a.nom ?? a)}</li>`).join("")}</ul></div></div>`
      : `<span class="troncon-arrets">${detail}</span>`;
    return `<li class="frise-troncon" style="--i:${i};--c:${l.couleur}">
        <span class="frise-heure"></span>
        <span class="frise-rail"></span>
        <div class="frise-contenu">
          <div class="troncon-titre">${pastilleLigne(l.id)}<span>Direction <strong>${echapper(e.direction || "—")}</strong></span></div>
          ${liste}
        </div>
      </li>`;
  }

  function itemMarche(e, v3, i) {
    const attente = v3 && e.attente ? `<span class="pastille-attente">${icone("i-attente", "icon icon-xs")}Attente ${formaterDuree(e.attente)}</span>` : "";
    return `<li class="frise-marche" style="--i:${i}">
        <span class="frise-heure"></span>
        <span class="frise-rail"></span>
        <div class="frise-contenu">${icone("i-correspondance")}<span>Correspondance · ${formaterDuree(e.duree)}</span>${attente}</div>
      </li>`;
  }

  function initialiserResultatsItineraire() {
    resultatsItineraire.addEventListener("click", (e) => {
      const alt = e.target.closest("[data-alternative]");
      if (alt) {
        etat.itineraireActif = Number(alt.dataset.alternative);
        rendreItineraire();
        emettre("itineraire-affiche", etat.itineraires[etat.itineraireActif]);
        return;
      }
      const bouton = e.target.closest("button.troncon-arrets");
      if (bouton) {
        const ouvert = bouton.getAttribute("aria-expanded") !== "true";
        bouton.setAttribute("aria-expanded", String(ouvert));
        const region = document.getElementById(bouton.getAttribute("aria-controls"));
        region.classList.toggle("est-ouvert", ouvert);
        region.inert = !ouvert;
      }
    });
  }

  /* ---------------------------------------------------------------------
     Connexité
     --------------------------------------------------------------------- */
  const resultatsConnexite = $("#resultats-connexite");

  function afficherConnexite(r, dureeMesuree) {
    const composantes = Array.isArray(r.composantes) ? r.composantes : [];
    const nbComposantes = Array.isArray(r.composantes) ? r.composantes.length : (r.composantes ?? (r.connexe ? 1 : "—"));
    const alerte = $("[data-connexite-alerte]", resultatsConnexite);
    alerte.className = `alerte ${r.connexe ? "alerte-succes" : "alerte-danger"}`;
    $("use", alerte).setAttribute("href", r.connexe ? "#i-succes" : "#i-alerte");
    $("[data-connexite-titre]", alerte).textContent = r.connexe ? "Le réseau est connexe" : "Le réseau n'est pas connexe";
    $("[data-connexite-texte]", alerte).textContent = r.connexe
      ? `Les ${nombre(r.totalSommets)} stations sont atteignables depuis n'importe quelle station.`
      : `${nombre(nbComposantes)} composantes connexes : certaines stations sont isolées du reste du réseau.`;

    const valeurs = {
      atteints: `${nombre(r.sommetsAtteints)} / ${nombre(r.totalSommets)}`,
      composantes: nombre(nbComposantes),
      aretes: nombre(r.aretes),
      temps: `${(r.tempsMs ?? dureeMesuree ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ms`,
    };
    Object.entries(valeurs).forEach(([cle, valeur]) => {
      const dd = $(`[data-connexite="${cle}"]`, resultatsConnexite);
      dd.textContent = valeur;
      flash(dd);
    });

    const bloc = $("[data-connexite-composantes]", resultatsConnexite);
    bloc.hidden = composantes.length < 2;
    $("ul", bloc).innerHTML = composantes.map((c, i) => `
      <li><span>Composante ${i + 1}${c.exemple ? ` <span class="texte-discret">· ${echapper(c.exemple)}</span>` : ""}</span>
      <span class="badge badge-neutre">${nombre(c.taille)} station${c.taille > 1 ? "s" : ""}</span></li>`).join("");

    etatResultats(resultatsConnexite, "resultat");
    definirBadge("connexite", r.connexe ? "succes" : "echec", r.connexe ? "connexe" : "non connexe");
    definirStatutNav("connexite", r.connexe ? "succes" : "echec");
    emettre("connexite-affichee", r);
  }

  function initialiserConnexite() {
    $("#btn-connexite").addEventListener("click", () => {
      const algorithme = $('input[name="parcours"]:checked').value;
      definirStatutNav("connexite", "encours");
      lancerCalcul("connexite", { algorithme }, {
        bouton: $("#btn-connexite"),
        conteneur: resultatsConnexite,
        libelle: "Connexité",
        afficher: afficherConnexite,
      }).finally(() => {
        const nav = $('[data-nav-statut="connexite"]');
        if (nav.dataset.statut === "encours") definirStatutNav("connexite", "");
      });
    });
  }

  /* ---------------------------------------------------------------------
     Arbre couvrant de poids minimum + lecteur pas à pas
     --------------------------------------------------------------------- */
  const lecteur = $("#lecteur-acpm");
  const corpsEtapes = $("#acpm-etapes");
  const vitesse = $("#vitesse-acpm");
  const COMPLEXITES = {
    prim: "<code>O(E log V)</code> avec un tas binaire (file de priorité).",
    kruskal: "<code>O(E log E)</code> : tri des arêtes puis union-find quasi linéaire.",
  };

  function afficherACPM(r) {
    arreterLecture();
    const etapes = r.etapes || [];
    const retenues = etapes.filter((e) => !e.rejetee);
    const valeurs = {
      poids: formaterDureePrecise(r.poidsTotal ?? retenues.reduce((t, e) => t + (e.poids || 0), 0)),
      aretes: nombre(retenues.length),
      sommets: nombre(r.sommets),
      examinees: nombre(r.examinees ?? etapes.length),
    };
    Object.entries(valeurs).forEach(([cle, valeur]) => {
      const dd = $(`[data-acpm="${cle}"]`);
      dd.textContent = valeur;
      flash(dd);
    });
    if (r.poidsTotal != null) $('[data-acpm="poids"]').title = `${nombre(r.poidsTotal)} secondes`;

    let cumul = 0;
    etat.acpm.cumuls = [0];
    corpsEtapes.innerHTML = etapes.map((e, i) => {
      if (!e.rejetee) cumul += e.poids || 0;
      etat.acpm.cumuls.push(cumul);
      const nom = (x) => echapper(x && x.nom ? x.nom : x);
      return `<tr data-index="${i}"${e.rejetee ? ' class="est-rejetee"' : ""}>
          <td>${i + 1}</td>
          <td><span class="arete">${e.ligne ? pastilleLigne(e.ligne, "sm") : ""}<span>${nom(e.de)} — ${nom(e.a)}</span></span></td>
          <td class="num">${e.rejetee ? '<span class="texte-discret">cycle</span>' : formaterDureePrecise(e.poids)}</td>
        </tr>`;
    }).join("") || `<tr class="ligne-vide"><td colspan="3">Aucune arête sélectionnée.</td></tr>`;

    etat.acpm.etapes = etapes;
    lecteur.dataset.actif = String(etapes.length > 0);
    vitesse.disabled = !etapes.length;
    allerEtape(etapes.length);
    definirBadge("acpm", "succes", formaterDureePrecise(r.poidsTotal ?? cumul));
    definirStatutNav("acpm", "succes");
  }

  function allerEtape(index) {
    const total = etat.acpm.etapes.length;
    const i = Math.max(0, Math.min(total, index));
    etat.acpm.index = i;

    $('[data-lecteur="index"]', lecteur).textContent = i;
    $('[data-lecteur="total"]', lecteur).textContent = total;
    $('[data-lecteur="cumul"]', lecteur).textContent = total ? formaterDureePrecise((etat.acpm.cumuls || [])[i] ?? 0) : "—";
    const pourcentage = total ? (i / total) * 100 : 0;
    $('[data-lecteur="barre"]', lecteur).style.width = `${pourcentage}%`;
    $(".progression", lecteur).setAttribute("aria-valuenow", String(Math.round(pourcentage)));

    $$("tr[data-index]", corpsEtapes).forEach((tr) => {
      const k = Number(tr.dataset.index);
      tr.classList.toggle("est-courante", k === i - 1);
      tr.classList.toggle("est-future", k >= i);
    });
    const courante = $(`tr[data-index="${i - 1}"]`, corpsEtapes);
    if (courante) {
      const cadre = corpsEtapes.closest(".tableau-cadre");
      const entete = $("thead", cadre).offsetHeight;
      const haut = courante.offsetTop - entete;
      if (haut < cadre.scrollTop || courante.offsetTop + courante.offsetHeight > cadre.scrollTop + cadre.clientHeight) {
        cadre.scrollTo({ top: Math.max(0, haut - cadre.clientHeight / 2 + courante.offsetHeight), behavior: etat.acpm.lecture ? "smooth" : "auto" });
      }
    }

    const vide = total === 0;
    $('[data-lecteur-action="premier"]', lecteur).disabled = vide || i === 0;
    $('[data-lecteur-action="precedent"]', lecteur).disabled = vide || i === 0;
    $('[data-lecteur-action="suivant"]', lecteur).disabled = vide || i === total;
    $('[data-lecteur-action="dernier"]', lecteur).disabled = vide || i === total;
    $('[data-lecteur-action="lecture"]', lecteur).disabled = vide;

    emettre("acpm-etape", { index: i, etapes: etat.acpm.etapes });
  }

  function demarrerLecture() {
    const total = etat.acpm.etapes.length;
    if (!total) return;
    if (etat.acpm.index >= total) allerEtape(0);
    etat.acpm.lecture = true;
    const bouton = $('[data-lecteur-action="lecture"]', lecteur);
    bouton.classList.add("est-lecture");
    bouton.dataset.tooltip = "Pause";
    const pas = () => {
      if (!etat.acpm.lecture) return;
      if (etat.acpm.index >= etat.acpm.etapes.length) { arreterLecture(); return; }
      allerEtape(etat.acpm.index + 1);
      etat.acpm.minuterie = setTimeout(pas, 700 / Number(vitesse.value || 1));
    };
    etat.acpm.minuterie = setTimeout(pas, 250);
  }

  function arreterLecture() {
    clearTimeout(etat.acpm.minuterie);
    etat.acpm.lecture = false;
    const bouton = $('[data-lecteur-action="lecture"]', lecteur);
    bouton.classList.remove("est-lecture");
    bouton.dataset.tooltip = "Lecture";
  }

  const basculerLecture = () => (etat.acpm.lecture ? arreterLecture() : demarrerLecture());

  function initialiserACPM() {
    $$('input[name="algoAcpm"]').forEach((r) => r.addEventListener("change", () => {
      $("#acpm-complexite").innerHTML = COMPLEXITES[r.value];
    }));
    $("#btn-acpm").addEventListener("click", () => {
      const algorithme = $('input[name="algoAcpm"]:checked').value;
      definirStatutNav("acpm", "encours");
      lancerCalcul("acpm", { algorithme }, {
        bouton: $("#btn-acpm"),
        libelle: "Arbre couvrant",
        afficher: afficherACPM,
      }).finally(() => {
        const nav = $('[data-nav-statut="acpm"]');
        if (nav.dataset.statut === "encours") definirStatutNav("acpm", "");
      });
    });
    lecteur.addEventListener("click", (e) => {
      const bouton = e.target.closest("[data-lecteur-action]");
      if (!bouton || bouton.disabled) return;
      const action = bouton.dataset.lecteurAction;
      if (action === "lecture") { basculerLecture(); return; }
      arreterLecture();
      const i = etat.acpm.index;
      allerEtape({ premier: 0, precedent: i - 1, suivant: i + 1, dernier: etat.acpm.etapes.length }[action]);
    });
    corpsEtapes.addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-index]");
      if (!tr) return;
      arreterLecture();
      allerEtape(Number(tr.dataset.index) + 1);
    });
  }

  /* ---------------------------------------------------------------------
     Réseau : lignes, stations, barre de répartition
     --------------------------------------------------------------------- */
  function rendreLignes() {
    $("#liste-lignes").innerHTML = LIGNES.map((l) => {
      const nom = l.id.replace(/B$/, " bis");
      const stations = etat.statsLignes[l.id];
      const visible = etat.lignesVisibles.has(l.id);
      return `<li class="ligne-item${visible ? "" : " est-masquee"}" data-ligne="${l.id}">
          ${pastilleLigne(l.id, "lg")}
          <span class="ligne-infos"><strong>Ligne ${echapper(nom)}</strong>
            <small>${stations != null ? `${nombre(stations)} stations · ` : ""}${echapper(l.terminus)}</small></span>
          <input type="checkbox" class="interrupteur interrupteur-sm" ${visible ? "checked" : ""} aria-label="Afficher la ligne ${echapper(nom)}" />
        </li>`;
    }).join("");
  }

  function rendreBarreLignes() {
    $("#barre-lignes").innerHTML = LIGNES.map((l) => {
      const n = etat.statsLignes[l.id];
      const nom = l.id.replace(/B$/, " bis");
      return `<span style="--c:${l.couleur};--poids:${n || 1}" data-tooltip="Ligne ${echapper(nom)}${n != null ? ` · ${nombre(n)} stations` : ""}"></span>`;
    }).join("");
  }

  function definirVisibiliteLigne(id, visible) {
    if (visible) etat.lignesVisibles.add(id); else etat.lignesVisibles.delete(id);
    const li = $(`.ligne-item[data-ligne="${id}"]`);
    if (li) {
      li.classList.toggle("est-masquee", !visible);
      $("input", li).checked = visible;
    }
    emettre("lignes-visibles", Array.from(etat.lignesVisibles));
  }

  function rendreStations() {
    const filtre = normaliser($("#filtre-stations").value);
    const correspondantes = filtre ? etat.stations.filter((s) => normaliser(s.nom).includes(filtre)) : etat.stations;
    const LIMITE = 150;
    const liste = $("#liste-stations");
    $("#stations-vide").hidden = etat.stations.length > 0;
    liste.innerHTML = correspondantes.slice(0, LIMITE).map((s) => `
      <li class="station-item" data-station="${echapper(s.id)}">
        <span class="station-nom"><strong>${echapper(s.nom)}</strong><span class="pastilles">${s.lignes.map((l) => pastilleLigne(l, "sm")).join("")}</span></span>
        <span class="station-actions">
          <button class="btn btn-defaut btn-sm" type="button" data-definir="depart">Départ</button>
          <button class="btn btn-defaut btn-sm" type="button" data-definir="arrivee">Arrivée</button>
        </span>
      </li>`).join("")
      + (correspondantes.length > LIMITE ? `<li class="liste-plus">${nombre(correspondantes.length - LIMITE)} autres stations — affinez le filtre.</li>` : "")
      + (etat.stations.length && !correspondantes.length ? `<li class="liste-plus">Aucune station ne correspond au filtre.</li>` : "");
  }

  function initialiserReseau() {
    rendreLignes();
    rendreBarreLignes();
    rendreStations();

    $("#liste-lignes").addEventListener("change", (e) => {
      const li = e.target.closest(".ligne-item");
      if (li) definirVisibiliteLigne(li.dataset.ligne, e.target.checked);
    });
    $$("[data-lignes-tout]").forEach((b) => b.addEventListener("click", () => {
      const visible = b.dataset.lignesTout === "true";
      LIGNES.forEach((l) => definirVisibiliteLigne(l.id, visible));
    }));

    const onglets = $$(".onglet");
    onglets.forEach((onglet, i) => {
      onglet.addEventListener("click", () => selectionnerOnglet(onglet));
      onglet.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const suivant = onglets[(i + (e.key === "ArrowRight" ? 1 : -1) + onglets.length) % onglets.length];
        selectionnerOnglet(suivant);
        suivant.focus();
      });
    });

    $("#filtre-stations").addEventListener("input", rendreStations);
    $("#liste-stations").addEventListener("click", (e) => {
      const bouton = e.target.closest("[data-definir]");
      const li = e.target.closest("[data-station]");
      if (!li) return;
      const station = etat.stations.find((s) => s.id === li.dataset.station);
      if (bouton) {
        selectionnerStation(bouton.dataset.definir, station);
        toast(`${station.nom} défini${bouton.dataset.definir === "depart" ? " comme départ" : "e comme arrivée"}.`, { type: "succes" });
      } else {
        emettre("focus-station", station);
      }
    });
  }

  function selectionnerOnglet(onglet) {
    $$(".onglet").forEach((o) => {
      const actif = o === onglet;
      o.setAttribute("aria-selected", String(actif));
      o.tabIndex = actif ? 0 : -1;
      document.getElementById(o.getAttribute("aria-controls")).hidden = !actif;
    });
  }

  /* ---------------------------------------------------------------------
     Données GTFS, pipeline et statuts
     --------------------------------------------------------------------- */
  function rendreFichiers() {
    $("#fichiers-gtfs").innerHTML = FICHIERS_GTFS.map((f) => `
      <tr data-fichier="${f.nom}">
        <td><span class="fichier">${icone("i-fichier")}${f.nom}</span><small class="fichier-detail" data-detail></small></td>
        <td>${f.role}${f.v3 ? '<em class="badge badge-v3">V3</em>' : ""}</td>
        <td class="num"><svg class="statut-icone" data-statut="attente" role="img" aria-label="en attente"><use href="#st-attente"/></svg></td>
      </tr>`).join("");
  }

  function definirBadge(nom, statut, texte) {
    $$(`[data-badge="${nom}"]`).forEach((b) => {
      b.dataset.statut = statut;
      b.textContent = texte || LIBELLES_STATUT[statut] || statut;
    });
  }

  function definirStatutNav(nom, statut) {
    const point = $(`[data-nav-statut="${nom}"]`);
    if (point) point.dataset.statut = statut || "";
  }

  function definirStatutGraphe(statut, texte) {
    const pastille = $("#statut-graphe");
    pastille.dataset.statut = statut;
    majTexte($("#statut-graphe-texte"), texte || { attente: "Graphe non chargé", encours: "Construction du graphe…", succes: "Graphe prêt", echec: "Erreur de chargement" }[statut]);
    definirBadge("graphe", statut, { attente: "en attente", encours: "construction", succes: "prêt", echec: "erreur" }[statut]);
  }

  function definirJob(job, statut) {
    const li = $(`#pipeline [data-job="${job}"]`);
    if (!li) return;
    definirIconeStatut($(".statut-icone", li), statut);
    li.classList.toggle("est-succes", statut === "succes");
    const statuts = $$("#pipeline li")
      .filter((x) => etat.version === "3" || x.dataset.job !== "horaires")
      .map((x) => $(".statut-icone", x).dataset.statut);
    const global = statuts.includes("echec") ? "echec" : statuts.includes("encours") ? "encours" : statuts.every((s) => s === "succes") ? "succes" : "attente";
    definirBadge("pipeline", global, { attente: "en attente", encours: "en cours", succes: "réussi", echec: "échec" }[global]);
  }

  function definirStatutFichier(nom, statut, detail) {
    const tr = $(`#fichiers-gtfs [data-fichier="${nom}"]`);
    if (!tr) return;
    const svg = $(".statut-icone", tr);
    definirIconeStatut(svg, statut);
    svg.setAttribute("aria-label", LIBELLES_STATUT[statut] || statut);
    $("[data-detail]", tr).textContent = detail || "";
  }

  function definirEtapeConstruction(id, statut) {
    definirIconeStatut($(`#etapes-construction [data-etape="${id}"] .statut-icone`), statut);
  }

  /* ---------------------------------------------------------------------
     Recherche globale et raccourcis clavier
     --------------------------------------------------------------------- */
  function initialiserRechercheGlobale() {
    const champ = $("#recherche-globale-champ");
    creerAutocompletion(champ, $("#recherche-globale-liste"), (station) => {
      champ.blur();
      emettre("focus-station", station);
    });
    champ.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { champ.value = ""; champ.blur(); }
    });
  }

  function initialiserClavier() {
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        if (!modale.hidden) fermerAide();
        else if (fermerMenu(true)) { /* menu fermé */ }
        else if (terminerSelectionCarte()) { /* sélection annulée */ }
        else if (etat.sidebarMobile) fermerSidebarMobile();
        return;
      }
      const dansSaisie = e.target.closest("input, textarea, select, [contenteditable='true']");
      const modificateur = e.metaKey || (e.ctrlKey && !e.altKey) || (e.altKey && !e.ctrlKey);
      if (dansSaisie || modificateur || !modale.hidden) return;

      const actions = {
        "/": () => $("#recherche-globale-champ").focus(),
        "[": () => (estMobile() ? (etat.sidebarMobile ? fermerSidebarMobile() : ouvrirSidebarMobile()) : reduireSidebar()),
        "]": () => basculerDrawer(),
        "?": ouvrirAide,
        i: () => { location.hash = "#/itineraire"; },
        c: () => { location.hash = "#/connexite"; },
        a: () => { location.hash = "#/acpm"; },
      };
      if (e.key === " " && etat.panneau === "acpm" && etat.drawerOuvert && !e.target.closest("button, a, [role='tab']")) {
        e.preventDefault();
        basculerLecture();
        return;
      }
      if (actions[e.key]) {
        e.preventDefault();
        actions[e.key]();
      }
    });
  }

  /* ---------------------------------------------------------------------
     Initialisation
     --------------------------------------------------------------------- */
  function initialiser() {
    initialiserPreferences();
    initialiserNavigation();
    initialiserMenus();
    initialiserInfobulles();
    initialiserModale();
    initialiserFormulaire();
    initialiserResultatsItineraire();
    initialiserConnexite();
    initialiserACPM();
    initialiserReseau();
    rendreFichiers();
    initialiserRechercheGlobale();
    initialiserClavier();

    definirVersion(etat.version, { memoriser: false });
    const reduite = prefs.sidebarReduite ?? window.innerWidth < 1200;
    reduireSidebar(reduite, false);
    afficherPanneau(panneauDepuisHash() || "overview", { ouvrir: false });
    basculerDrawer(!estMobile());
    allerEtape(0);

    requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove("preload")));

    if (!localStorage.getItem("med:accueil") && (prefs.guirlande || prefs.neige)) {
      setTimeout(() => {
        toast("Joyeuses fêtes ! Les effets festifs se désactivent depuis l'icône flocon.", { type: "festif", icone: "i-flocon", duree: 6000 });
        try { localStorage.setItem("med:accueil", "1"); } catch (e) { /* stockage indisponible */ }
      }, 1400);
    }
  }

  /* ---------------------------------------------------------------------
     API publique
     --------------------------------------------------------------------- */
  window.UI = {
    LIGNES,
    ligne,
    pastille: pastilleLigne,
    on,
    toast,
    disposition,
    afficherPanneau,
    basculerDrawer,
    definirVersion,
    get version() { return etat.version; },
    get lignesVisibles() { return Array.from(etat.lignesVisibles); },
    get selection() { return { ...etat.selection }; },

    /** Remplace la liste des stations (autocomplétion, onglet Stations, sélection carte). */
    definirStations(liste) {
      etat.stations = (liste || []).map(normaliserStation).filter(Boolean).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
      $$('[data-compte="stations"], #onglet-stations .badge').forEach((el) => { el.textContent = nombre(etat.stations.length); });
      rendreStations();
    },
    /** Statistiques du graphe : { stations, aretes, lignes, correspondances }. */
    definirStatistiques(stats) {
      Object.entries(stats || {}).forEach(([cle, valeur]) => {
        $$(`[data-stat="${cle}"]`).forEach((el) => { el.textContent = nombre(valeur); flash(el); });
      });
    },
    /** Nombre de stations par ligne : { "1": 25, "3B": 4, ... } (barre de répartition + liste). */
    definirStatsLignes(stats) {
      Object.entries(stats || {}).forEach(([id, n]) => { etat.statsLignes[ligne(id).id] = n; });
      rendreLignes();
      rendreBarreLignes();
    },
    selectionnerStation,
    stationCliquee,
    afficherItineraires,
    afficherErreurItineraire,
    afficherConnexite,
    afficherACPM,
    allerEtapeACPM: allerEtape,
    /** statut : "attente" | "encours" | "succes" | "echec" */
    definirStatutGraphe,
    definirEtapeConstruction,
    definirJob,
    definirStatutFichier,
  };

  initialiser();
})();
