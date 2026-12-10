/* =========================================================================
   Effets de saison : guirlande lumineuse (en-tête) et chute de neige (carte).
   Purement décoratif : aucun impact sur la logique de l'application.
   Activation / désactivation : classes `sans-guirlande`, `sans-neige` et
   `mouvement-reduit` posées sur <html> (voir js/ui.js).
   ========================================================================= */
(function () {
  "use strict";

  const html = document.documentElement;
  const requeteMouvement = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mouvementReduit = () => requeteMouvement.matches || html.classList.contains("mouvement-reduit");

  /* ---------------------------------------------------------------------
     Guirlande : un fil en festons et une ampoule au creux de chaque feston.
     Les ampoules existantes ne bougent jamais lors d'un redimensionnement :
     on se contente d'en ajouter ou d'en retirer à droite.
     --------------------------------------------------------------------- */
  const guirlande = document.getElementById("guirlande");
  const COULEURS = ["jaune", "rouge", "vert", "bleu"];
  const ESPACEMENT = 58;
  const ACCROCHE = 1;
  const CREUX = 9;
  const SVG = "http://www.w3.org/2000/svg";

  let fil = null;
  let ampoules = [];
  let premiereConstruction = true;

  function initialiserGuirlande() {
    if (!guirlande) return;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "guirlande-fil");
    svg.setAttribute("aria-hidden", "true");
    fil = document.createElementNS(SVG, "path");
    svg.appendChild(fil);
    guirlande.appendChild(svg);

    construireGuirlande();
    premiereConstruction = false;

    let attente = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(attente);
      attente = requestAnimationFrame(construireGuirlande);
    }).observe(guirlande);
  }

  function construireGuirlande() {
    const largeur = guirlande.clientWidth || window.innerWidth;
    const nombre = Math.ceil(largeur / ESPACEMENT) + 1;

    let d = `M0 ${ACCROCHE}`;
    for (let i = 0; i < nombre; i++) {
      const x = i * ESPACEMENT;
      d += ` Q${x + ESPACEMENT / 2} ${ACCROCHE + CREUX * 2} ${x + ESPACEMENT} ${ACCROCHE}`;
    }
    fil.setAttribute("d", d);

    const fragment = document.createDocumentFragment();
    for (let i = ampoules.length; i < nombre; i++) {
      const ampoule = document.createElement("span");
      ampoule.className = `ampoule ampoule-${COULEURS[i % COULEURS.length]}`;
      ampoule.style.left = `${i * ESPACEMENT + ESPACEMENT / 2}px`;
      ampoule.style.top = `${ACCROCHE + CREUX - 1.5}px`;
      ampoule.style.setProperty("--inclinaison", `${((i * 37) % 11) - 5}deg`);
      // Décalage de phase progressif : une onde lumineuse parcourt la guirlande
      ampoule.style.setProperty("--delai", `${-((i * 0.43) % 3.4).toFixed(2)}s`);
      ampoule.style.setProperty("--delai-allumage", premiereConstruction ? `${250 + i * 28}ms` : "0ms");
      fragment.appendChild(ampoule);
      ampoules.push(ampoule);
    }
    guirlande.appendChild(fragment);

    while (ampoules.length > nombre) ampoules.pop().remove();
  }

  /* ---------------------------------------------------------------------
     Neige : flocons dessinés sur un canvas au-dessus du plan.
     Trois profondeurs (taille, vitesse, opacité) pour un léger parallaxe.
     --------------------------------------------------------------------- */
  const canvas = document.getElementById("neige-chute");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const HAUTEUR_CONGERES = 22;

  let flocons = [];
  let largeur = 0;
  let hauteur = 0;
  let animation = 0;
  let dernierInstant = 0;
  let temps = 0;

  function creerFlocon(nimporteOu) {
    const profondeur = Math.random();
    return {
      x: Math.random() * largeur,
      y: nimporteOu ? Math.random() * hauteur : -6 - Math.random() * 40,
      rayon: 0.9 + profondeur * 2.1,
      vitesse: 12 + profondeur * 30,
      amplitude: 4 + Math.random() * 14,
      frequence: 0.35 + Math.random() * 0.7,
      phase: Math.random() * Math.PI * 2,
      opacite: 0.45 + profondeur * 0.5,
    };
  }

  function dimensionnerCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    largeur = rect.width;
    hauteur = rect.height;
    canvas.width = Math.max(1, Math.round(largeur * ratio));
    canvas.height = Math.max(1, Math.round(hauteur * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const cible = Math.round(Math.min(150, (largeur * hauteur) / 12000));
    while (flocons.length < cible) flocons.push(creerFlocon(true));
    flocons.length = cible;
    if (!animation) dessiner(0);
  }

  function dessiner(dt) {
    ctx.clearRect(0, 0, largeur, hauteur);
    const sombre = html.dataset.theme === "dark";
    const limite = hauteur - HAUTEUR_CONGERES;
    temps += dt;

    for (const f of flocons) {
      f.y += f.vitesse * dt;
      f.x += 5 * dt;
      if (f.y > limite || f.x > largeur + 20) {
        Object.assign(f, creerFlocon(false));
      }
      const x = f.x + Math.sin(temps * f.frequence + f.phase) * f.amplitude;
      // Fondu à l'approche des congères pour que les flocons s'y « posent »
      const fondu = Math.min(1, Math.max(0, (limite - f.y) / 40));

      ctx.globalAlpha = f.opacite * fondu;
      ctx.beginPath();
      ctx.arc(x, f.y, f.rayon, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      if (!sombre) {
        // Contour bleuté discret pour rester lisible sur un fond de carte clair
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = "rgba(96, 120, 160, 0.55)";
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function boucle(instant) {
    const dt = dernierInstant ? Math.min(0.05, (instant - dernierInstant) / 1000) : 0;
    dernierInstant = instant;
    dessiner(dt);
    animation = requestAnimationFrame(boucle);
  }

  function neigeActive() {
    return !html.classList.contains("sans-neige") && !mouvementReduit() && !document.hidden;
  }

  function mettreAJourNeige() {
    if (!ctx) return;
    if (neigeActive()) {
      if (!animation) {
        dernierInstant = 0;
        animation = requestAnimationFrame(boucle);
      }
    } else if (animation) {
      cancelAnimationFrame(animation);
      animation = 0;
      // On laisse le fondu CSS masquer le canvas avant de l'effacer
      setTimeout(() => { if (!animation) ctx.clearRect(0, 0, largeur, hauteur); }, 650);
    }
  }

  function initialiserNeige() {
    if (!ctx) return;
    dimensionnerCanvas();
    new ResizeObserver(dimensionnerCanvas).observe(canvas);
    document.addEventListener("visibilitychange", mettreAJourNeige);
    requeteMouvement.addEventListener("change", mettreAJourNeige);
    new MutationObserver(mettreAJourNeige).observe(html, { attributes: true, attributeFilter: ["class"] });
    mettreAJourNeige();
  }

  initialiserGuirlande();
  initialiserNeige();
})();
