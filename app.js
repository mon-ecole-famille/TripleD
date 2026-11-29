'use strict';
/* =====================================================================
   CALI – Application de calisthénie 100 % hors ligne (version 1)
   Deux profils, arbre de compétences, séances guidées, autorégulation,
   mode mission, longévité, constance, défi duo, coach cantine,
   compléments, export/import et synchro Supabase optionnelle.
   ===================================================================== */

const IS_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined';

/* ---------------------------------------------------------------------
   1. Utilitaires
   --------------------------------------------------------------------- */
const $ = (s, el) => (el || document).querySelector(s);
function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
function dateLocale(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
const auj = () => dateLocale();
const enMs = (d) => new Date(d + 'T12:00:00').getTime();
function joursEntre(a, b) { return Math.round((enMs(b) - enMs(a)) / 86400000); }
function ajouterJours(d, n) { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return dateLocale(x); }
function lundiDe(d) { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dateLocale(x); }
function fmtDate(d) { const [, m, j] = d.split('-'); return `${j}/${m}`; }
function dateLongue() {
  return new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function arrondi(x, p = 1) { const f = 10 ** p; return Math.round(x * f) / f; }
const nf = (x, p = 1) => String(arrondi(x, p)).replace('.', ',');
const somme = (arr) => arr.reduce((a, b) => a + b, 0);
function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/pâtés?(?!\p{L})/gu, 'pateterrine') // distingue le pâté des pâtes
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/* ---------------------------------------------------------------------
   2. Données de référence
   --------------------------------------------------------------------- */
// Paliers : [nom, séries, objectif, unité ('r' = répétitions, 's' = secondes)]
const FAMILLES = [
  { id: 'pompes', nom: 'Pompes', repos: 90, paliers: [
    ['Pompes contre un mur', 3, 15, 'r'],
    ['Pompes inclinées (table, banc)', 3, 12, 'r'],
    ['Pompes sur les genoux', 3, 12, 'r'],
    ['Pompes classiques', 3, 10, 'r'],
    ['Pompes classiques (volume)', 3, 20, 'r'],
    ['Pompes diamant', 3, 12, 'r'],
    ['Pompes déclinées (pieds surélevés)', 3, 15, 'r'],
    ['Pompes archer (par côté)', 3, 8, 'r'],
    ['Pompes pseudo-planche', 3, 10, 'r'],
    ['Pompe à une main assistée', 3, 6, 'r'],
    ['Pompe à une main', 3, 5, 'r'],
  ] },
  { id: 'tractions', nom: 'Tractions', repos: 120, paliers: [
    ['Suspension active à la barre', 3, 30, 's'],
    ['Tractions australiennes (rowing sous table/barre basse)', 3, 12, 'r'],
    ['Tractions négatives (descente 5 s)', 3, 5, 'r'],
    ['Tractions assistées (élastique ou pieds)', 3, 8, 'r'],
    ['Tractions strictes', 3, 5, 'r'],
    ['Tractions strictes (volume)', 3, 10, 'r'],
    ['Tractions lestées (+10 kg)', 3, 6, 'r'],
    ['Tractions archer (par côté)', 3, 5, 'r'],
    ['Traction à une main assistée', 3, 3, 'r'],
  ] },
  { id: 'dips', nom: 'Dips', repos: 90, paliers: [
    ['Dips sur banc, pieds au sol', 3, 12, 'r'],
    ['Dips sur banc, pieds surélevés', 3, 12, 'r'],
    ['Dips négatifs aux barres (5 s)', 3, 5, 'r'],
    ['Dips aux barres parallèles', 3, 8, 'r'],
    ['Dips aux barres (volume)', 3, 15, 'r'],
    ['Dips lestés (+10 kg)', 3, 8, 'r'],
    ['Dips coréens', 3, 5, 'r'],
  ] },
  { id: 'jambes', nom: 'Jambes (squat → pistol)', repos: 90, paliers: [
    ['Squats au poids du corps', 3, 15, 'r'],
    ['Fentes alternées (par jambe)', 3, 12, 'r'],
    ['Squats bulgares (par jambe)', 3, 10, 'r'],
    ['Squats sautés', 3, 12, 'r'],
    ['Pistol squat assisté (support)', 3, 6, 'r'],
    ['Pistol squat sur une boîte', 3, 6, 'r'],
    ['Pistol squat', 3, 5, 'r'],
    ['Pistol squat (volume)', 3, 10, 'r'],
    ['Shrimp squat', 3, 6, 'r'],
  ] },
  { id: 'gainage', nom: 'Gainage → L-sit', repos: 60, paliers: [
    ['Planche sur les genoux', 3, 30, 's'],
    ['Planche', 3, 45, 's'],
    ['Hollow body groupé', 3, 20, 's'],
    ['Hollow body', 3, 30, 's'],
    ['L-sit groupé', 3, 15, 's'],
    ['L-sit une jambe tendue', 3, 15, 's'],
    ['L-sit', 3, 15, 's'],
    ['L-sit (long)', 3, 30, 's'],
    ['V-sit (progression)', 3, 10, 's'],
  ] },
  { id: 'muscleup', nom: 'Muscle-up', repos: 150, prerequis: { fam: 'tractions', niveau: 6 }, paliers: [
    ['Tractions explosives (poitrine à la barre)', 3, 5, 'r'],
    ['Transitions sur barre basse', 3, 5, 'r'],
    ['Muscle-up négatif', 3, 3, 'r'],
    ['Muscle-up assisté (élastique)', 3, 3, 'r'],
    ['Muscle-up strict', 3, 3, 'r'],
    ['Muscle-up (volume)', 3, 6, 'r'],
  ] },
];
const FAM = Object.fromEntries(FAMILLES.map((f) => [f.id, f]));

const ACCESSOIRES = {
  fentes: { nom: 'Fentes marchées', s: 3, cible: 12, u: 'r', note: 'par jambe', repos: 60 },
  pont: { nom: 'Pont fessier une jambe', s: 3, cible: 12, u: 'r', note: 'par jambe', repos: 60 },
  mollets: { nom: 'Mollets debout sur une jambe', s: 3, cible: 15, u: 'r', note: 'par jambe', repos: 45 },
  nordic: { nom: 'Nordic curl négatif', s: 3, cible: 5, u: 'r', note: 'descente en 5 s', repos: 90 },
};

// Contenu des séances
const PROGRAMMES = {
  'Corps entier': ['tractions', 'pompes', 'jambes', 'dips', 'gainage'],
  'Haut': ['tractions', 'muscleup', 'dips', 'pompes', 'gainage'],
  'Bas': ['jambes', 'acc:fentes', 'acc:pont', 'acc:nordic', 'acc:mollets', 'gainage'],
  'Skills': ['muscleup', 'gainage', 'pompes', 'tractions'],
};
const ROTATION_SPLIT = ['Haut', 'Bas', 'Skills'];

const MOBILITE = [
  ["Cercles d'épaules (avant puis arrière)", 40],
  ["Dislocations d'épaules (serviette ou élastique)", 40],
  ['Étirement pectoraux au mur – gauche', 30],
  ['Étirement pectoraux au mur – droite', 30],
  ['Rotations des poignets', 30],
  ['Étirement poignets, doigts vers soi', 30],
  ['Appui sur le dos des mains (à genoux)', 30],
  ['Chat-vache (dos)', 40],
  ['Squat profond tenu', 60],
  ['Fléchisseurs de hanche en fente – gauche', 30],
  ['Fléchisseurs de hanche en fente – droite', 30],
  ['Cercles de genoux et chevilles', 30],
  ['Marche sur les talons (tibias)', 30],
];

// Séance du matin : cardio + abdos + étirements
const MACHINES = {
  tapis: { nom: 'Tapis de course', endurance: 'Marche rapide en pente (8–12 %) ou footing léger : tu dois pouvoir parler.', fort: 'Accélère ou monte la pente à fond', facile: 'Marche tranquille, pente basse' },
  rameur: { nom: 'Rameur', endurance: '20–24 coups/min, pousse d’abord avec les jambes, dos droit.', fort: 'Rame fort : 28–32 coups/min', facile: 'Rame tranquille : 18–20 coups/min' },
  velo: { nom: 'Vélo statique', endurance: 'Résistance moyenne, 80–90 tours/min, souffle contrôlé.', fort: 'Résistance haute, pédale à fond', facile: 'Résistance basse, récupère' },
  skierg: { nom: 'SkiErg', endurance: 'Tire avec le dos et les abdos, pas seulement les bras ; rythme régulier.', fort: 'Tirages puissants à fond', facile: 'Tirages souples, récupère' },
};
const ABDOS_DEBUTANT = ['Crunchs', 'Planche (genoux si besoin)', 'Relevés de genoux allongé', 'Gainage latéral – gauche', 'Gainage latéral – droite', 'Dead bug'];
const ABDOS_AVANCE = ['Relevés de jambes tendues', 'Hollow body', 'Planche', 'Gainage latéral – gauche', 'Gainage latéral – droite', 'Russian twist'];
const ETIREMENTS = [
  ['Ischio-jambiers, jambes tendues', 40],
  ['Quadriceps debout – gauche', 30],
  ['Quadriceps debout – droite', 30],
  ['Fessiers (jambe croisée) – gauche', 30],
  ['Fessiers (jambe croisée) – droite', 30],
  ['Mollets contre le mur', 30],
  ['Pectoraux dans un cadre de porte', 30],
  ['Posture de l’enfant (dos)', 40],
  ['Cobra (abdos et hanches)', 30],
];

/* Mini-animations : silhouettes en 2 positions, interpolées en boucle.
   Points : e épaule, c coude, m main, h hanche, g genou, p pied (+ c2, m2, g2, p2 pour le 2e membre). */
const POSES = {
  pompe: { props: 'sol', a: { e: [90, 44], c: [90, 57], m: [90, 70], h: [55, 55], g: [38, 62], p: [20, 70] }, b: { e: [90, 62], c: [79, 59], m: [90, 70], h: [55, 64], g: [38, 67], p: [20, 70] },
    tips: ['Corps gainé, aligné de la tête aux pieds', 'Coudes à 45°, pas écartés', 'Poitrine près du sol, puis pousse fort'] },
  traction: { props: 'barre', a: { e: [60, 31], c: [52, 21], m: [47, 10], c2: [68, 21], m2: [73, 10], h: [60, 53], g: [57, 63], p: [56, 73], g2: [63, 63], p2: [64, 73] }, b: { e: [60, 20], c: [47, 23], m: [47, 10], c2: [73, 23], m2: [73, 10], h: [60, 42], g: [57, 52], p: [56, 62], g2: [63, 52], p2: [64, 62] },
    tips: ['Pars bras tendus, épaules engagées', 'Tire les coudes vers les hanches', 'Menton au-dessus de la barre, descente contrôlée'] },
  suspension: { props: 'barre', a: { e: [60, 31], c: [52, 21], m: [47, 10], c2: [68, 21], m2: [73, 10], h: [60, 53], g: [57, 63], p: [56, 73], g2: [63, 63], p2: [64, 73] }, b: { e: [60, 29], c: [52, 20], m: [47, 10], c2: [68, 20], m2: [73, 10], h: [60, 51], g: [57, 61], p: [56, 71], g2: [63, 61], p2: [64, 71] }, lent: 1,
    tips: ['Épaules tirées vers le bas, loin des oreilles', 'Abdos serrés, pas de balancier', 'Respire calmement'] },
  australienne: { props: 'barrebasse', a: { e: [85, 53], c: [85, 43], m: [85, 32], h: [52, 62], g: [33, 66], p: [15, 70] }, b: { e: [82, 38], c: [72, 40], m: [85, 32], h: [50, 52], g: [32, 62], p: [15, 70] },
    tips: ['Corps droit comme une planche', 'Tire la poitrine vers la barre', 'Serre les omoplates en haut'] },
  dips: { props: 'paralleles', a: { e: [60, 21], c: [60, 29], m: [60, 37], h: [60, 48], g: [67, 58], p: [60, 67] }, b: { e: [62, 34], c: [48, 31], m: [60, 37], h: [62, 59], g: [69, 68], p: [62, 76] },
    tips: ['Buste légèrement penché en avant', 'Descends jusqu’à 90° aux coudes', 'Pousse jusqu’à bras tendus'] },
  squat: { props: 'sol', a: { e: [60, 24], c: [70, 30], m: [80, 30], h: [60, 46], g: [62, 59], p: [58, 72] }, b: { e: [67, 40], c: [77, 40], m: [87, 40], h: [47, 56], g: [66, 58], p: [58, 72] },
    tips: ['Pieds largeur d’épaules', 'Fesses en arrière, dos droit', 'Genoux dans l’axe des pieds'] },
  fente: { props: 'sol', a: { e: [60, 24], c: [60, 35], m: [60, 45], h: [60, 46], g: [68, 59], p: [70, 72], g2: [52, 59], p2: [45, 72] }, b: { e: [60, 36], c: [60, 47], m: [60, 57], h: [60, 58], g: [74, 58], p: [74, 72], g2: [50, 70], p2: [36, 72] },
    tips: ['Grand pas, buste droit', 'Genou arrière frôle le sol', 'Pousse sur le talon avant pour remonter'] },
  pistol: { props: 'sol', a: { e: [60, 24], c: [70, 30], m: [80, 30], h: [60, 46], g: [62, 59], p: [58, 72], g2: [66, 58], p2: [72, 70] }, b: { e: [67, 44], c: [79, 42], m: [91, 42], h: [52, 62], g: [66, 62], p: [58, 72], g2: [76, 62], p2: [94, 62] },
    tips: ['Talon d’appui collé au sol', 'Bras devant pour l’équilibre', 'Descente lente et contrôlée'] },
  planche: { props: 'sol', a: { e: [88, 60], c: [88, 70], m: [100, 70], h: [55, 60], g: [38, 65], p: [20, 70] }, b: { e: [88, 59], c: [88, 70], m: [100, 70], h: [55, 58], g: [38, 64], p: [20, 70] }, lent: 1,
    tips: ['Fesses alignées, ni hautes ni basses', 'Serre abdos et fessiers', 'Respire sans bloquer'] },
  lateral: { props: 'sol', a: { e: [30, 56], c: [30, 70], m: [40, 70], h: [60, 64], g: [80, 68], p: [100, 70] }, b: { e: [30, 55], c: [30, 70], m: [40, 70], h: [60, 59], g: [80, 66], p: [100, 70] }, lent: 1,
    tips: ['Coude sous l’épaule', 'Hanches hautes, corps aligné', 'Ne laisse pas le bassin tomber'] },
  hollow: { props: 'sol', a: { e: [50, 63], c: [35, 59], m: [22, 56], h: [70, 68], g: [85, 64], p: [100, 60] }, b: { e: [50, 60], c: [35, 55], m: [22, 51], h: [70, 68], g: [85, 61], p: [100, 56] }, lent: 1,
    tips: ['Bas du dos plaqué au sol', 'Épaules et jambes décollées', 'Plie les genoux si c’est trop dur'] },
  lsit: { props: 'sol', a: { e: [50, 40], c: [50, 53], m: [50, 67], h: [50, 61], g: [70, 61], p: [90, 61] }, b: { e: [50, 38], c: [50, 52], m: [50, 67], h: [50, 58], g: [70, 57], p: [90, 56] }, lent: 1,
    tips: ['Bras tendus, épaules basses', 'Pousse fort dans le sol', 'Jambes tendues, pointes de pieds'] },
  crunch: { props: 'sol', a: { e: [40, 66], c: [50, 65], m: [58, 64], h: [62, 69], g: [74, 56], p: [86, 70] }, b: { e: [49, 55], c: [58, 54], m: [67, 53], h: [62, 69], g: [74, 56], p: [86, 70] },
    tips: ['Décolle les épaules, pas la nuque', 'Expire en montant', 'Redescends lentement'] },
  releve: { props: 'sol', a: { e: [40, 68], c: [50, 70], m: [60, 70], h: [62, 69], g: [78, 68], p: [95, 68] }, b: { e: [40, 68], c: [50, 70], m: [60, 70], h: [62, 69], g: [66, 52], p: [70, 35] },
    tips: ['Bas du dos collé au sol', 'Monte les jambes sans élan', 'Descends sans toucher le sol'] },
  deadbug: { props: 'sol', a: { e: [40, 66], c: [42, 53], m: [44, 41], h: [62, 66], g: [66, 52], p: [77, 52] }, b: { e: [40, 66], c: [30, 61], m: [19, 63], h: [62, 66], g: [75, 60], p: [92, 63] },
    tips: ['Dos plaqué au sol en permanence', 'Bras et jambe opposés', 'Mouvement lent, souffle long'] },
  twist: { props: 'sol', a: { e: [52, 44], c: [62, 52], m: [72, 56], h: [60, 64], g: [75, 54], p: [87, 60] }, b: { e: [52, 44], c: [46, 54], m: [42, 60], h: [60, 64], g: [75, 54], p: [87, 60] },
    tips: ['Buste incliné, dos droit', 'Tourne les épaules, pas seulement les bras', 'Pieds décollés si possible'] },
  pont: { props: 'sol', a: { e: [35, 68], c: [45, 70], m: [55, 70], h: [60, 69], g: [72, 56], p: [82, 70] }, b: { e: [35, 68], c: [45, 70], m: [55, 70], h: [60, 56], g: [74, 52], p: [82, 70] },
    tips: ['Pousse dans le talon', 'Serre les fessiers en haut', 'Ne cambre pas le bas du dos'] },
  nordic: { props: 'sol', a: { e: [52, 27], c: [56, 37], m: [60, 46], h: [48, 49], g: [40, 70], p: [20, 70] }, b: { e: [76, 47], c: [80, 57], m: [86, 64], h: [58, 58], g: [40, 70], p: [20, 70] }, lent: 1,
    tips: ['Pieds bloqués sous un support', 'Corps droit des genoux à la tête', 'Freine la chute le plus longtemps possible'] },
  mollets: { props: 'sol', a: { e: [60, 25], c: [60, 36], m: [60, 46], h: [60, 47], g: [60, 60], p: [60, 72] }, b: { e: [60, 20], c: [60, 31], m: [60, 41], h: [60, 42], g: [60, 55], p: [62, 68] },
    tips: ['Monte le plus haut possible', 'Pause 1 seconde en haut', 'Descends talon sous la marche'] },
  climber: { props: 'sol', a: { e: [88, 45], c: [89, 57], m: [90, 70], h: [55, 56], g: [38, 63], p: [20, 70], g2: [72, 60], p2: [64, 69] }, b: { e: [88, 45], c: [89, 57], m: [90, 70], h: [55, 56], g: [70, 60], p: [62, 69], g2: [38, 63], p2: [20, 70] },
    tips: ['Position de pompe, hanches basses', 'Ramène les genoux vite', 'Garde le rythme'] },
  jj: { props: 'sol', a: { e: [60, 26], c: [53, 35], m: [49, 45], c2: [67, 35], m2: [71, 45], h: [60, 47], g: [57, 59], p: [55, 72], g2: [63, 59], p2: [65, 72] }, b: { e: [60, 26], c: [51, 17], m: [47, 7], c2: [69, 17], m2: [73, 7], h: [60, 47], g: [52, 59], p: [45, 72], g2: [68, 59], p2: [75, 72] },
    tips: ['Reste sur l’avant des pieds', 'Bras tendus au-dessus de la tête', 'Rythme régulier'] },
  course: { props: 'sol', a: { e: [60, 24], c: [53, 32], m: [59, 39], c2: [67, 31], m2: [73, 25], h: [60, 46], g: [71, 55], p: [66, 67], g2: [54, 58], p2: [45, 65] }, b: { e: [60, 24], c: [67, 31], m: [73, 25], c2: [53, 32], m2: [59, 39], h: [60, 46], g: [54, 58], p: [45, 65], g2: [71, 55], p2: [66, 67] },
    tips: ['Buste droit, regard devant', 'Pose le pied sous le corps', 'Respire par le nez si tu peux'] },
  rameur: { props: 'rail', a: { e: [64, 42], c: [74, 48], m: [83, 52], h: [52, 62], g: [68, 50], p: [80, 64] }, b: { e: [44, 41], c: [50, 53], m: [62, 52], h: [52, 62], g: [72, 60], p: [92, 64] },
    tips: ['Jambes, puis dos, puis bras', 'Retour : bras, dos, puis jambes', 'Dos droit, poignée au bas des côtes'] },
  velo: { props: 'velo', a: { e: [66, 30], c: [76, 36], m: [84, 41], h: [50, 46], g: [66, 50], p: [62, 66], g2: [60, 58], p2: [70, 70] }, b: { e: [66, 31], c: [76, 37], m: [84, 41], h: [50, 46], g: [60, 58], p: [70, 70], g2: [66, 50], p2: [62, 66] },
    tips: ['Selle à hauteur de hanche', 'Genou presque tendu en bas', 'Buste stable, pas de balancier'] },
  ski: { props: 'sol', a: { e: [60, 24], c: [64, 14], m: [66, 4], h: [60, 46], g: [62, 59], p: [58, 72] }, b: { e: [73, 37], c: [77, 47], m: [75, 59], h: [57, 48], g: [64, 60], p: [58, 72] },
    tips: ['Bras presque tendus en haut', 'Tire avec le dos et les abdos', 'Plie un peu les genoux en bas'] },
  developpe: { props: 'banc', a: { e: [75, 55], c: [75, 41], m: [75, 27], h: [44, 55], g: [30, 50], p: [26, 72] }, b: { e: [75, 55], c: [65, 49], m: [75, 41], h: [44, 55], g: [30, 50], p: [26, 72] },
    tips: ['Omoplates serrées sur le banc', 'Descends contrôlé jusqu’à la poitrine', 'Pousse fort, pieds ancrés au sol'] },
  presse: { props: 'sol', a: { e: [60, 24], c: [67, 30], m: [65, 20], h: [60, 46], g: [61, 59], p: [59, 72] }, b: { e: [60, 24], c: [62, 13], m: [61, 3], h: [60, 46], g: [61, 59], p: [59, 72] },
    tips: ['Fessiers et abdos serrés', 'Pousse au-dessus de la tête', 'Ne cambre pas le bas du dos'] },
  curl: { props: 'sol', a: { e: [60, 24], c: [60, 36], m: [63, 47], h: [60, 46], g: [61, 59], p: [59, 72] }, b: { e: [60, 24], c: [60, 36], m: [67, 27], h: [60, 46], g: [61, 59], p: [59, 72] },
    tips: ['Coudes collés au corps', 'Pas d’élan avec le dos', 'Descente lente, 2 secondes'] },
  rowing: { props: 'sol', a: { e: [74, 32], c: [74, 44], m: [74, 56], h: [48, 44], g: [56, 58], p: [54, 72] }, b: { e: [74, 32], c: [64, 34], m: [70, 45], h: [48, 44], g: [56, 58], p: [54, 72] },
    tips: ['Dos plat, buste penché', 'Tire vers le nombril', 'Serre les omoplates en haut'] },
  souleve: { props: 'sol', a: { e: [66, 40], c: [66, 51], m: [66, 62], h: [46, 50], g: [62, 58], p: [56, 72] }, b: { e: [60, 22], c: [60, 33], m: [61, 44], h: [58, 44], g: [59, 58], p: [56, 72] },
    tips: ['Dos neutre du début à la fin', 'Barre collée aux jambes', 'Pousse le sol, verrouille avec les fessiers'] },
  swing: { props: 'sol', a: { e: [66, 38], c: [62, 48], m: [56, 58], h: [46, 48], g: [60, 58], p: [56, 72] }, b: { e: [60, 22], c: [72, 24], m: [84, 24], h: [58, 44], g: [60, 58], p: [56, 72] },
    tips: ['Mouvement de hanches, pas de squat', 'Bras relâchés, le kettlebell flotte', 'Serre les fessiers en haut'] },
  elevation: { props: 'sol', a: { e: [60, 26], c: [54, 34], m: [50, 44], c2: [66, 34], m2: [70, 44], h: [60, 47], g: [57, 59], p: [56, 72], g2: [63, 59], p2: [64, 72] }, b: { e: [60, 26], c: [48, 27], m: [37, 27], c2: [72, 27], m2: [83, 27], h: [60, 47], g: [57, 59], p: [56, 72], g2: [63, 59], p2: [64, 72] },
    tips: ['Coudes légèrement fléchis', 'Monte jusqu’à l’horizontale', 'Charge légère, contrôle total'] },
  etirement: { props: 'sol', a: { e: [60, 24], c: [58, 14], m: [56, 4], h: [60, 46], g: [60, 59], p: [60, 72] }, b: { e: [56, 25], c: [50, 16], m: [44, 8], h: [60, 46], g: [60, 59], p: [60, 72] }, lent: 1,
    tips: ['Étire sans à-coups', 'Respire profondément', 'Sensation de tension, jamais de douleur'] },
};
function motifExo(nom) {
  const n = norm(nom);
  const regles = [
    [/nordic/, 'nordic'], [/curl|extension triceps|barre au front/, 'curl'],
    [/developpe militaire|developpe halteres assis|kettlebell press/, 'presse'],
    [/developpe|ecarte|pullover/, 'developpe'], [/rowing barre|rowing a la barre|rowing haltere|tirage horizontal|face pull|oiseau/, 'rowing'],
    [/souleve|pull through/, 'souleve'], [/swing/, 'swing'], [/elevation/, 'elevation'], [/tirage poitrine/, 'traction'],
    [/hip thrust/, 'pont'], [/goblet|squat a la barre/, 'squat'], [/corde a sauter/, 'jj'], [/assault/, 'velo'], [/pallof/, 'lateral'],
    [/australienne|rowing/, 'australienne'], [/suspension/, 'suspension'], [/traction|muscle|transition/, 'traction'], [/dips/, 'dips'],
    [/mountain/, 'climber'], [/pompe|appui sur le dos/, 'pompe'], [/pistol|shrimp/, 'pistol'], [/fente|bulgare|flechisseur/, 'fente'],
    [/jumping/, 'jj'], [/burpee|squat saute|squat/, 'squat'], [/gainage lateral/, 'lateral'], [/planche/, 'planche'],
    [/hollow|superman/, 'hollow'], [/l sit|v sit/, 'lsit'], [/crunch/, 'crunch'], [/releve de jambe|releves de jambe|releve de genou|releves de genou/, 'releve'],
    [/dead bug/, 'deadbug'], [/russian/, 'twist'], [/pont fessier/, 'pont'], [/nordic/, 'nordic'], [/mollet/, 'mollets'],
    [/tapis|course|montee de genou|montees de genou|marche/, 'course'], [/rameur/, 'rameur'], [/velo/, 'velo'], [/skierg/, 'ski'],
  ];
  for (const [re, m] of regles) if (re.test(n)) return m;
  return 'etirement';
}
function htmlDemo(nom, avecTips = true) {
  const m = motifExo(nom);
  return `<div class="demo"><svg class="anim" data-pat="${m}" viewBox="0 0 120 80" aria-hidden="true"></svg>
    ${avecTips ? `<ul class="tips">${POSES[m].tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div>`;
}
const PROPS = {
  banc: '<line x1="4" y1="73" x2="116" y2="73" class="pr"/><line x1="22" y1="60" x2="88" y2="60" class="pr fort"/><line x1="30" y1="60" x2="30" y2="73" class="pr"/><line x1="80" y1="60" x2="80" y2="73" class="pr"/>',
  sol: '<line x1="4" y1="73" x2="116" y2="73" class="pr"/>',
  barre: '<line x1="28" y1="9" x2="92" y2="9" class="pr fort"/><line x1="30" y1="9" x2="30" y2="2" class="pr"/><line x1="90" y1="9" x2="90" y2="2" class="pr"/>',
  barrebasse: '<line x1="4" y1="73" x2="116" y2="73" class="pr"/><line x1="70" y1="32" x2="106" y2="32" class="pr fort"/><line x1="104" y1="32" x2="104" y2="73" class="pr"/>',
  paralleles: '<line x1="42" y1="38" x2="78" y2="38" class="pr fort"/><line x1="44" y1="38" x2="44" y2="78" class="pr"/><line x1="76" y1="38" x2="76" y2="78" class="pr"/>',
  rail: '<line x1="10" y1="68" x2="104" y2="68" class="pr fort"/><line x1="96" y1="68" x2="96" y2="50" class="pr"/>',
  velo: '<line x1="4" y1="76" x2="116" y2="76" class="pr"/><line x1="50" y1="48" x2="58" y2="76" class="pr"/><line x1="86" y1="40" x2="74" y2="76" class="pr"/><circle cx="66" cy="62" r="7" class="pr"/>',
};
function dessinerPose(svg, t) {
  const P = POSES[svg.dataset.pat];
  if (!P) return;
  const k = (1 - Math.cos(t * Math.PI * 2)) / 2;
  const pt = (n) => { const a = P.a[n], b = P.b[n] || a; return a ? [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] : null; };
  const e = pt('e'), h = pt('h');
  const dx = e[0] - h[0], dy = e[1] - h[1], l = Math.hypot(dx, dy) || 1;
  const tete = [e[0] + (dx / l) * 8, e[1] + (dy / l) * 8];
  const ligne = (...pts) => pts.every(Boolean) ? `<polyline points="${pts.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ')}" class="mb"/>` : '';
  svg.innerHTML = (PROPS[P.props] || '') +
    ligne(h, pt('g2'), pt('p2')) + ligne(e, pt('c2'), pt('m2')) +
    ligne(e, h) + ligne(h, pt('g'), pt('p')) + ligne(e, pt('c'), pt('m')) +
    `<circle cx="${tete[0].toFixed(1)}" cy="${tete[1].toFixed(1)}" r="6" class="tete"/>`;
}
function boucleAnim(ts) {
  for (const svg of document.querySelectorAll('svg.anim')) {
    const P = POSES[svg.dataset.pat];
    const periode = P && P.lent ? 3600 : 1700;
    dessinerPose(svg, (ts % periode) / periode);
  }
  requestAnimationFrame(boucleAnim);
}

/* Matériel disponible (réglable dans Plus) */
const MATERIEL = {
  barre: 'Barre olympique + disques', banc: 'Banc', halteres: 'Haltères', kb: 'Kettlebells', poulie: 'Machine à poulie',
  traction: 'Barre de traction', paralleles: 'Barres parallèles', corde: 'Corde à sauter', assault: 'Assault bike',
};
/* Banque d'exercices ciblés : [groupe, nom, matériel requis, séries, reps min, reps max, repos (s), chargé, incrément (kg)] */
const BANQUE = [
  ['pecs', 'Développé couché à la barre', ['barre', 'banc'], 4, 6, 10, 150, true, 2.5],
  ['pecs', 'Développé incliné aux haltères', ['halteres', 'banc'], 3, 8, 12, 120, true, 2],
  ['pecs', 'Dips lestés', ['paralleles'], 3, 6, 10, 120, true, 2.5],
  ['pecs', 'Écarté à la poulie vis-à-vis', ['poulie'], 3, 12, 15, 75, true, 2.5],
  ['pecs', 'Développé couché aux haltères', ['halteres', 'banc'], 3, 8, 12, 120, true, 2],
  ['pecs', 'Pullover à l’haltère', ['halteres', 'banc'], 3, 10, 12, 75, true, 2],
  ['pecs', 'Pompes déclinées', [], 3, 12, 20, 60, false, 0],
  ['dos', 'Tractions (lestées si facile)', ['traction'], 4, 6, 10, 150, true, 2.5],
  ['dos', 'Rowing à la barre', ['barre'], 4, 6, 10, 120, true, 2.5],
  ['dos', 'Rowing haltère un bras (par bras)', ['halteres', 'banc'], 3, 8, 12, 90, true, 2],
  ['dos', 'Tirage poitrine à la poulie', ['poulie'], 3, 10, 12, 90, true, 2.5],
  ['dos', 'Tirage horizontal à la poulie', ['poulie'], 3, 10, 12, 90, true, 2.5],
  ['dos', 'Soulevé de terre', ['barre'], 4, 4, 6, 180, true, 5],
  ['dos', 'Face pull à la poulie', ['poulie'], 3, 15, 20, 60, true, 2.5],
  ['epaules', 'Développé militaire à la barre', ['barre'], 4, 6, 10, 150, true, 2.5],
  ['epaules', 'Développé haltères assis', ['halteres', 'banc'], 3, 8, 12, 120, true, 2],
  ['epaules', 'Élévations latérales aux haltères', ['halteres'], 4, 12, 15, 60, true, 1],
  ['epaules', 'Élévations latérales à la poulie (par bras)', ['poulie'], 3, 12, 15, 60, true, 2.5],
  ['epaules', 'Oiseau aux haltères', ['halteres'], 3, 12, 15, 60, true, 1],
  ['epaules', 'Kettlebell press (par bras)', ['kb'], 3, 8, 10, 90, true, 4],
  ['bras', 'Curl à la barre', ['barre'], 3, 8, 12, 90, true, 2.5],
  ['bras', 'Barre au front', ['barre', 'banc'], 3, 8, 12, 90, true, 2.5],
  ['bras', 'Curl marteau aux haltères', ['halteres'], 3, 10, 12, 75, true, 2],
  ['bras', 'Extension triceps à la poulie (corde)', ['poulie'], 3, 12, 15, 60, true, 2.5],
  ['bras', 'Curl incliné aux haltères', ['halteres', 'banc'], 3, 10, 12, 75, true, 1],
  ['bras', 'Développé couché prise serrée', ['barre', 'banc'], 3, 6, 10, 120, true, 2.5],
  ['bras', 'Curl à la poulie', ['poulie'], 3, 12, 15, 60, true, 2.5],
  ['jambes', 'Squat à la barre', ['barre'], 4, 5, 8, 180, true, 2.5],
  ['jambes', 'Squat bulgare aux haltères (par jambe)', ['halteres', 'banc'], 3, 8, 12, 120, true, 2],
  ['jambes', 'Goblet squat au kettlebell', ['kb'], 3, 10, 15, 90, true, 4],
  ['jambes', 'Fentes marchées aux haltères', ['halteres'], 3, 10, 12, 90, true, 2],
  ['jambes', 'Mollets debout avec haltère (par jambe)', ['halteres'], 4, 12, 20, 45, true, 2],
  ['fessiers', 'Soulevé de terre roumain', ['barre'], 4, 6, 10, 150, true, 2.5],
  ['fessiers', 'Hip thrust à la barre', ['barre', 'banc'], 4, 8, 12, 120, true, 5],
  ['fessiers', 'Kettlebell swing', ['kb'], 4, 15, 20, 75, true, 4],
  ['fessiers', 'Pull-through à la poulie', ['poulie'], 3, 12, 15, 75, true, 2.5],
  ['fessiers', 'Nordic curl négatif', [], 3, 4, 6, 90, false, 0],
  ['abdos', 'Relevés de jambes suspendu', ['traction'], 3, 10, 15, 60, false, 0],
  ['abdos', 'Crunch à la poulie', ['poulie'], 3, 12, 15, 60, true, 2.5],
  ['abdos', 'Russian twist au kettlebell', ['kb'], 3, 20, 30, 45, true, 4],
  ['abdos', 'Pallof press à la poulie (par côté)', ['poulie'], 3, 10, 12, 45, true, 2.5],
  ['abdos', 'Planche', [], 3, 40, 60, 45, false, 0, 's'],
];
const GROUPES = { pecs: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', bras: 'Bras', jambes: 'Jambes', fessiers: 'Fessiers / ischios', abdos: 'Abdos' };
const FINISHERS = {
  corde: { nom: 'Finisher : corde à sauter', mat: 'corde', s: 5, cible: 60, u: 's', repos: 30, note: '1 min de sauts, 30 s de repos' },
  assault: { nom: 'Finisher : sprints assault bike', mat: 'assault', s: 6, cible: 20, u: 's', repos: 40, note: '20 s à fond, 40 s tranquille' },
  kb: { nom: 'Finisher : kettlebell swings', mat: 'kb', s: 5, cible: 20, u: 'r', repos: 40, note: '20 swings explosifs' },
};
function materielDispo() {
  try { const m = JSON.parse(localStorage.getItem('cali-materiel') || 'null'); if (Array.isArray(m)) return m; } catch (e) { /* rien */ }
  return Object.keys(MATERIEL);
}
// Dernière charge utilisée sur un exercice et conseil de progression (double progression)
function conseilCharge(p, nom, max, inc) {
  const ss = seancesDe(p);
  for (let i = ss.length - 1; i >= 0; i--) {
    const e = (ss[i].exos || []).find((x) => x.nom === nom && x.charges && x.charges.length);
    if (!e) continue;
    const ch = Math.max(...e.charges);
    if (!ch) continue;
    const toutValide = e.series.length >= e.s && e.series.every((r) => r >= max);
    if (toutValide && inc) return { charge: ch + inc, msg: `Tout validé la dernière fois (${e.series.join('/')} à ${nf(ch, 1)} kg) : +${nf(inc, 1)} kg !` };
    return { charge: ch, msg: `Dernière fois : ${e.series.join('/')} à ${nf(ch, 1)} kg. Vise ${max} reps partout.` };
  }
  return { charge: 0, msg: 'Première fois : choisis une charge où tu fais ' + max + ' reps propres, pas plus.' };
}
function construireCiblee(p, groupes, finisher, ck) {
  const dispo = new Set(materielDispo());
  const ajust = ajustementDuJour(ck, enDecharge(p));
  const parGroupe = groupes.length === 1 ? 5 : groupes.length === 2 ? 3 : 2;
  // Rotation : on décale le choix selon le nombre de séances ciblées déjà faites sur ce groupe
  const nbFaites = (g) => seancesDe(p).filter((s) => (s.groupes || []).includes(g)).length;
  const exos = [];
  for (const g of groupes) {
    const possibles = BANQUE.filter((b) => b[0] === g && b[2].every((m) => dispo.has(m)));
    if (!possibles.length) continue;
    const base = possibles.slice(0, 2); // les mouvements de base passent en premier
    const autres = possibles.slice(2);
    const dec = autres.length ? nbFaites(g) % autres.length : 0;
    const choix = [...base, ...autres.slice(dec), ...autres.slice(0, dec)].slice(0, parGroupe);
    for (const [, nom, , series, min, max, repos, charge, inc, u] of choix) {
      const c = charge ? conseilCharge(p, nom, max, inc) : null;
      exos.push({ cle: 'cib:' + nom, groupe: GROUPES[g], fam: null, palier: null, nom, s: series, min, cible: max, u: u || 'r', repos, note: '',
        charge: !!charge, inc, chargeDepart: c ? c.charge : 0, chargeMsg: c ? c.msg : '' });
    }
  }
  if (finisher && FINISHERS[finisher] && dispo.has(FINISHERS[finisher].mat)) {
    const f = FINISHERS[finisher];
    exos.push({ cle: 'fin:' + finisher, fam: null, palier: null, nom: f.nom, s: f.s, min: f.cible, cible: f.cible, u: f.u, repos: f.repos, note: f.note, charge: false });
  }
  exos.forEach((e, i) => {
    if (ajust.delta < 0) e.s = Math.max(1, e.s + ajust.delta);
    if (ajust.delta > 0 && i === 0) e.s += 1;
  });
  return { genre: 'Ciblée : ' + groupes.map((g) => GROUPES[g]).join(' + '), exos, ajust, decharge: enDecharge(p), groupes };
}

const ZONES_DOULEUR = ['Épaules', 'Coudes', 'Poignets', 'Dos', 'Genoux', 'Autre'];

const PROFILS_DEFAUT = {
  A: { nom: 'Moi', age: 39, taille: 193, poidsDepart: 110, poidsCible: 97, objectif: 'seche', programme: 'split', jours: 5,
    niveaux: { pompes: 7, tractions: 6, dips: 4, jambes: 2, gainage: 3, muscleup: 0 } },
  B: { nom: 'Pat', age: 36, taille: 184, poidsDepart: 83, poidsCible: 80, objectif: 'recompo', programme: 'fullbody', jours: 3,
    niveaux: { pompes: 1, tractions: 1, dips: 0, jambes: 0, gainage: 0, muscleup: 0 } },
};
const OBJECTIFS = { seche: 'Sèche (perdre du gras, garder le muscle)', recompo: 'Recomposition (bases + un peu de gras en moins)', muscle: 'Prise de muscle' };

/* Base cantine : nom|catégorie|qualité|kcal par portion standard|protéines (g)
   Catégories : P protéine, F féculent, L légume, M plat complet, G gras/charcuterie/sauce,
   D laitage/fromage, S sucré/dessert, V fruit, X boisson.
   Qualité : 1 = bon choix, 2 = moyen, 3 = à limiter. */
const PLATS_BRUT = `
poulet|P|1|220|28
poulet rôti|P|1|250|30
blanc de poulet|P|1|180|32
cuisse de poulet|P|2|280|26
pilon de poulet|P|2|240|24
aiguillettes de poulet|P|1|190|30
brochette de poulet|P|1|200|30
poulet basquaise|P|1|260|28
poulet curry|P|2|300|27
poulet tandoori|P|1|240|30
poulet tikka masala|P|2|320|27
poulet yassa|P|1|280|28
poulet à la crème|P|2|340|26
poulet au citron|P|1|240|28
poulet pané|P|3|320|20
nuggets de poulet|P|3|320|16
cordon bleu|P|3|330|18
escalope de dinde|P|1|170|30
dinde|P|1|180|30
dinde rôtie|P|1|190|30
sauté de dinde|P|1|210|27
coq au vin|P|2|330|28
lapin à la moutarde|P|2|300|30
lapin|P|1|220|30
canard|P|2|330|25
magret de canard|P|2|340|30
cuisse de canard confite|P|3|450|30
viande|P|2|260|26
viande hachée|P|2|250|22
bœuf|P|2|250|26
steak|P|1|230|28
steak haché|P|2|250|22
rôti de bœuf|P|1|220|30
bœuf bourguignon|P|2|340|30
bœuf carottes|P|1|280|28
bœuf aux oignons|P|1|260|26
émincé de bœuf|P|1|240|27
bœuf stroganoff|P|2|350|26
daube de bœuf|P|2|320|28
pot-au-feu|P|1|300|28
bavette|P|1|230|28
entrecôte|P|2|320|28
boulettes de bœuf|P|2|300|22
boulettes de viande|P|2|320|22
kefta|P|2|280|22
porc|P|2|260|25
rôti de porc|P|1|240|30
côte de porc|P|2|280|28
filet mignon de porc|P|1|200|30
sauté de porc|P|2|290|26
porc au caramel|P|2|340|24
échine de porc|P|2|320|24
travers de porc|P|3|400|24
jambon|P|1|120|20
jambon blanc|P|1|120|20
jambon braisé|P|1|180|22
jambon cru|P|2|200|20
bacon|P|3|200|12
saucisse|P|3|320|14
saucisse de Toulouse|P|3|340|15
saucisse de Francfort|P|3|280|11
merguez|P|3|330|14
chipolatas|P|3|320|14
andouillette|P|3|380|22
boudin noir|P|3|350|14
boudin blanc|P|3|300|12
veau|P|1|220|28
escalope de veau|P|1|190|30
rôti de veau|P|1|210|30
sauté de veau|P|1|250|28
blanquette de veau|P|2|330|28
paupiette de veau|P|2|280|22
osso buco|P|2|320|30
foie de veau|P|1|200|26
agneau|P|2|300|25
gigot d'agneau|P|2|300|28
côtelettes d'agneau|P|2|320|24
navarin d'agneau|P|2|380|26
sauté d'agneau|P|2|330|25
tajine de poulet|P|1|320|28
tajine d'agneau|P|2|380|26
poisson|P|1|150|25
filet de poisson|P|1|150|25
poisson blanc|P|1|130|25
poisson pané|P|3|280|16
poisson meunière|P|2|230|24
poisson au beurre blanc|P|2|260|24
colin|P|1|130|25
filet de colin|P|1|130|25
cabillaud|P|1|130|27
dos de cabillaud|P|1|140|27
lieu|P|1|130|25
merlu|P|1|130|24
merlan|P|1|120|24
hoki|P|1|130|24
limande|P|1|130|24
sole|P|1|130|25
dorade|P|1|180|28
bar|P|1|170|28
truite|P|1|200|28
saumon|P|2|280|28
pavé de saumon|P|2|280|28
thon|P|1|180|30
sardines|P|2|220|24
maquereau|P|2|260|22
crevettes|P|1|120|24
moules|P|1|170|24
calamars à la romaine|P|3|330|14
surimi|P|2|120|9
œufs|P|1|160|13
œufs durs|P|1|160|13
œufs brouillés|P|1|200|14
œuf au plat|P|1|180|13
œufs mimosa|P|2|220|11
omelette|P|1|220|16
omelette au fromage|P|2|300|20
tofu|P|1|150|16
steak végétal|P|2|200|16
falafels|P|2|330|12
barre protéinée|P|2|200|20
chili con carne|M|1|380|26
chili sin carne|M|1|330|15
hachis parmentier|M|2|400|22
parmentier de poisson|M|2|380|20
lasagnes|M|3|480|24
moussaka|M|2|420|20
couscous|M|2|550|30
paella|M|2|500|28
cassoulet|M|3|550|28
choucroute garnie|M|3|600|28
petit salé aux lentilles|M|2|500|30
tartiflette|M|3|650|24
raclette|M|3|750|30
brandade de morue|M|2|380|20
endives au jambon|M|2|350|20
tomates farcies|M|2|300|16
courgettes farcies|M|2|280|15
poivrons farcis|M|2|280|14
spaghetti bolognaise|M|2|550|26
bolognaise|M|2|550|26
pâtes carbonara|M|3|650|24
carbonara|M|3|650|24
pâtes au thon|M|1|480|26
pâtes au saumon|M|2|550|24
raviolis|M|2|420|16
cannelloni|M|2|450|18
riz cantonais|M|2|450|14
moules frites|M|3|650|26
fish and chips|M|3|700|28
croque-monsieur|M|3|400|20
pizza|M|3|600|24
burger|M|3|550|28
hamburger|M|3|550|28
cheeseburger|M|3|600|30
kebab|M|3|700|32
tacos|M|3|750|30
hot-dog|M|3|400|14
sandwich jambon beurre|M|2|400|20
sandwich poulet crudités|M|1|420|26
sandwich|M|2|420|18
wrap au poulet|M|2|420|26
panini|M|3|500|22
salade niçoise|M|1|300|18
salade composée|M|1|280|12
salade césar|M|2|400|22
plat du jour|M|2|500|25
riz|F|1|200|4
riz blanc|F|1|200|4
riz complet|F|1|200|5
riz basmati|F|1|200|4
riz pilaf|F|2|240|4
pâtes|F|1|220|8
pâtes complètes|F|1|210|9
spaghetti|F|1|220|8
coquillettes|F|1|220|8
penne|F|1|220|8
macaronis|F|1|220|8
tagliatelles|F|1|230|8
tagliatelles à la crème|F|3|450|12
gratin de pâtes|F|3|400|14
gnocchis|F|2|300|6
risotto|F|2|380|10
semoule|F|1|200|6
boulgour|F|1|190|6
quinoa|F|1|180|7
blé|F|1|200|7
polenta|F|1|170|4
lentilles|F|1|180|12
pois chiches|F|1|190|10
haricots rouges|F|1|180|11
haricots blancs|F|1|180|11
flageolets|F|1|170|10
dahl de lentilles|F|1|250|13
pommes de terre|F|1|170|4
pommes de terre vapeur|F|1|160|4
pommes vapeur|F|1|160|4
pommes de terre au four|F|1|190|4
pommes de terre sautées|F|2|250|4
pommes sautées|F|2|250|4
pommes rissolées|F|2|260|4
pommes noisettes|F|3|300|4
potatoes|F|3|300|4
frites|F|3|380|5
purée|F|2|200|4
purée de pommes de terre|F|2|200|4
écrasé de pommes de terre|F|2|200|4
gratin dauphinois|F|3|300|6
röstis|F|3|280|4
croquettes de pommes de terre|F|3|300|4
patates douces|F|1|170|3
purée de patate douce|F|1|180|3
maïs|F|1|100|3
taboulé|F|2|200|4
salade de riz|F|2|230|6
salade de pâtes|F|2|260|7
salade piémontaise|F|2|250|5
salade de lentilles|F|1|200|11
pain|F|2|130|4
baguette|F|2|130|4
pain complet|F|1|125|5
pain aux céréales|F|1|130|5
pain de mie|F|2|140|4
biscottes|F|2|120|3
céréales|F|2|150|3
flocons d'avoine|F|1|150|5
muesli|F|1|180|5
légumes|L|1|50|2
légumes vapeur|L|1|40|2
légumes du jour|L|1|50|2
poêlée de légumes|L|1|80|2
jardinière de légumes|L|1|70|3
haricots verts|L|1|40|2
haricots beurre|L|1|40|2
brocolis|L|1|40|3
chou-fleur|L|1|40|3
chou|L|1|40|2
chou rouge|L|1|40|1
choux de Bruxelles|L|1|50|3
carottes|L|1|45|1
carottes vichy|L|1|60|1
carottes râpées|L|1|60|1
courgettes|L|1|35|2
épinards|L|1|40|3
épinards à la crème|L|2|110|3
ratatouille|L|1|90|2
petits pois|L|1|90|5
petits pois carottes|L|1|80|4
poireaux|L|1|40|2
fondue de poireaux|L|2|100|2
endives|L|1|30|1
fenouil|L|1|35|1
navets|L|1|35|1
butternut|L|1|60|1
potiron|L|1|50|1
potimarron|L|1|60|1
courge|L|1|50|1
aubergines|L|1|60|1
poivrons|L|1|40|1
tomates|L|1|30|1
tomates provençales|L|1|80|1
champignons|L|1|40|3
poêlée de champignons|L|1|70|3
asperges|L|1|35|3
betteraves|L|1|50|2
céleri|L|1|40|1
céleri rémoulade|L|2|150|1
salade|L|1|40|1
salade verte|L|1|20|1
salade de tomates|L|1|60|1
concombre|L|1|20|1
concombre à la crème|L|1|60|2
radis|L|1|20|1
crudités|L|1|60|1
macédoine de légumes|L|2|150|2
coleslaw|L|2|150|1
avocat|L|2|180|2
soupe|L|1|90|3
soupe de légumes|L|1|80|2
potage|L|1|90|3
velouté|L|2|120|3
gaspacho|L|1|70|1
gratin de légumes|L|2|180|7
gratin de courgettes|L|2|170|7
gratin de chou-fleur|L|2|180|8
flan de légumes|L|2|140|6
beignets de légumes|L|3|250|3
tempura|L|3|260|4
sauce tomate|L|1|40|1
quiche|G|3|420|13
quiche lorraine|G|3|450|14
tarte salée|G|3|400|11
feuilleté|G|3|380|8
friand|G|3|380|9
pâté|G|3|250|8
pâté de campagne|G|3|250|8
pâté en croûte|G|3|320|9
terrine|G|3|230|9
rillettes|G|3|300|8
saucisson|G|3|250|11
salami|G|3|220|10
chorizo|G|3|250|11
charcuterie|G|3|250|10
lardons|G|3|200|9
nems|G|3|250|8
samoussas|G|3|250|5
accras|G|3|250|7
chips|G|3|160|2
olives|G|2|80|1
amandes|G|1|170|6
noix|G|1|180|4
beurre|G|2|70|0
crème fraîche|G|3|120|1
sauce|G|2|80|0
sauce à la crème|G|3|120|1
sauce au poivre|G|3|120|1
sauce béarnaise|G|3|150|0
sauce fromagère|G|3|130|3
mayonnaise|G|3|100|0
ketchup|G|2|30|0
vinaigrette|G|2|80|0
laitage|D|1|80|5
fromage|D|2|100|7
camembert|D|2|90|6
brie|D|2|100|6
emmental|D|2|110|8
comté|D|2|120|8
gruyère|D|2|110|8
chèvre|D|2|90|6
roquefort|D|2|110|6
mozzarella|D|2|90|7
feta|D|2|80|5
fromage râpé|D|2|80|6
fromage fondu|D|2|50|2
fromage blanc|D|1|90|10
skyr|D|1|90|15
faisselle|D|1|90|8
yaourt|D|1|70|5
yaourt nature|D|1|60|5
yaourt grec|D|1|130|6
petit suisse|D|1|80|5
lait|D|1|90|6
yaourt aux fruits|S|2|110|4
yaourt sucré|S|2|100|4
dessert|S|2|200|3
pâtisserie|S|3|300|4
crème dessert|S|3|150|4
liégeois|S|3|180|4
flan|S|2|150|4
flan pâtissier|S|3|250|5
crème brûlée|S|3|300|4
crème caramel|S|2|150|4
riz au lait|S|2|170|5
semoule au lait|S|2|160|5
mousse au chocolat|S|3|200|5
île flottante|S|2|180|7
panna cotta|S|3|250|3
tiramisu|S|3|320|5
gâteau|S|3|350|5
gâteau au chocolat|S|3|380|5
fondant au chocolat|S|3|400|5
brownie|S|3|380|5
cake|S|3|350|5
quatre-quarts|S|3|380|5
madeleines|S|3|200|3
cookies|S|3|250|3
biscuits|S|3|200|3
barre chocolatée|S|3|250|4
barre de céréales|S|2|150|2
chocolat|S|3|150|2
chocolat chaud|S|2|180|7
tarte|S|3|300|3
tarte aux pommes|S|3|300|3
tarte aux fruits|S|3|300|3
tarte au citron|S|3|350|4
clafoutis|S|2|220|6
far breton|S|2|250|6
crumble|S|3|320|3
éclair|S|3|280|5
chou à la crème|S|3|250|5
profiteroles|S|3|350|5
mille-feuille|S|3|380|5
beignet|S|3|300|5
donut|S|3|300|4
glace|S|3|200|3
sorbet|S|2|130|0
crêpes|S|2|200|6
pancakes|S|2|230|6
gaufre|S|3|300|5
pain perdu|S|3|300|8
croissant|S|3|250|5
pain au chocolat|S|3|280|5
viennoiserie|S|3|280|5
brioche|S|3|250|6
pain au lait|S|2|150|4
céréales chocolatées|S|3|200|3
confiture|S|2|80|0
pâte à tartiner|S|3|160|2
nutella|S|3|160|2
miel|S|2|60|0
fruit|V|1|80|1
fruit de saison|V|1|80|1
fruits frais|V|1|80|1
salade de fruits|V|1|90|1
compote|V|2|80|0
compote de pommes|V|2|80|0
compote sans sucres ajoutés|V|1|60|0
pomme|V|1|80|0
poire|V|1|90|1
banane|V|1|110|1
orange|V|1|70|1
clémentine|V|1|50|1
mandarine|V|1|50|1
kiwi|V|1|50|1
raisin|V|1|100|1
fraises|V|1|50|1
ananas|V|1|70|1
melon|V|1|60|1
pastèque|V|1|50|1
pêche|V|1|60|1
nectarine|V|1|60|1
abricots|V|1|50|1
prunes|V|1|60|1
cerises|V|1|80|1
mangue|V|1|90|1
fruits secs|V|2|150|3
smoothie|V|2|150|2
eau|X|1|0|0
eau gazeuse|X|1|0|0
café|X|1|5|0
thé|X|1|0|0
jus de fruits|X|2|110|1
jus d'orange|X|2|100|1
soda|X|3|140|0
coca|X|3|140|0
sirop|X|3|80|0
boisson énergisante|X|3|150|0
bière|X|3|150|1
vin|X|3|120|0
`;

const CATEGORIES = {
  P: 'Viande, poisson, œufs', F: 'Féculent', L: 'Légume', M: 'Plat complet', G: 'Gras, charcuterie, sauce',
  D: 'Laitage, fromage', S: 'Dessert sucré', V: 'Fruit', X: 'Boisson',
};
const DEFAUT_CAT = { P: [220, 25], F: [200, 5], L: [50, 2], M: [450, 22], G: [200, 5], D: [90, 6], S: [250, 4], V: [80, 1], X: [50, 0] };
const MOMENTS = ['Petit-déjeuner', 'Déjeuner', 'Dîner'];

/* ---------------------------------------------------------------------
   3. Stockage (IndexedDB) – tout reste sur le téléphone
   --------------------------------------------------------------------- */
const DB = {
  db: null,
  ouvrir() {
    return new Promise((ok, ko) => {
      const r = indexedDB.open('cali', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); };
      r.onsuccess = () => { this.db = r.result; ok(); };
      r.onerror = () => ko(r.error);
    });
  },
  tout() {
    return new Promise((ok, ko) => {
      const r = this.db.transaction('items').objectStore('items').getAll();
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
  },
  mettre(items) {
    return new Promise((ok, ko) => {
      const tx = this.db.transaction('items', 'readwrite');
      const st = tx.objectStore('items');
      for (const it of items) st.put(it);
      tx.oncomplete = () => ok(); tx.onerror = () => ko(tx.error);
    });
  },
};

const store = {
  items: new Map(),
  async charger() { for (const i of await DB.tout()) this.items.set(i.id, i); },
  liste(type, profil) {
    const r = [];
    for (const i of this.items.values()) if (i.type === type && !i.deleted && (!profil || i.profil === profil)) r.push(i);
    return r;
  },
  get(id) { const i = this.items.get(id); return i && !i.deleted ? i : null; },
  async sauver(item) {
    if (!item.id) item.id = uuid();
    const ancien = this.items.get(item.id);
    let t = new Date().toISOString();
    if (ancien && ancien.updated_at >= t) t = new Date(new Date(ancien.updated_at).getTime() + 1).toISOString();
    item.updated_at = t;
    this.items.set(item.id, item);
    if (DB.db) await DB.mettre([item]);
    return item;
  },
  async supprimer(item) { item.deleted = true; return this.sauver(item); },
  // Fusion : pour chaque élément, la version la plus récente gagne.
  async fusionner(entrants) {
    const aEcrire = [];
    for (const it of entrants) {
      if (!it || !it.id || !it.type || !it.updated_at) continue;
      const cur = this.items.get(it.id);
      if (!cur || cur.updated_at < it.updated_at) { this.items.set(it.id, it); aEcrire.push(it); }
    }
    if (aEcrire.length && DB.db) await DB.mettre(aEcrire);
    return aEcrire.length;
  },
};

/* ---------------------------------------------------------------------
   4. Profils, compétences, journées
   --------------------------------------------------------------------- */
function profilDe(p) {
  const it = store.get('profil-' + p);
  const d = PROFILS_DEFAUT[p];
  const base = { nom: d.nom, age: d.age, taille: d.taille, poidsDepart: d.poidsDepart, poidsCible: d.poidsCible,
    objectif: d.objectif, programme: d.programme, jours: d.jours, debut: auj() };
  return Object.assign(base, it || {});
}
async function sauverProfil(p, champs) {
  const it = store.get('profil-' + p) || { id: 'profil-' + p, type: 'profil', profil: p, debut: auj() };
  Object.assign(it, champs);
  await store.sauver(it);
}
function niveaux(p) {
  const it = store.get('comp-' + p);
  return Object.assign({}, PROFILS_DEFAUT[p].niveaux, it ? it.niveaux : {});
}
async function sauverNiveaux(p, niv) {
  const it = store.get('comp-' + p) || { id: 'comp-' + p, type: 'comp', profil: p };
  it.niveaux = niv;
  await store.sauver(it);
}
function familleDispo(fam, niv) {
  const f = FAM[fam];
  return !f.prerequis || niv[f.prerequis.fam] >= f.prerequis.niveau;
}
function jourDe(p, d) {
  const it = store.get(`jour-${p}-${d}`);
  if (it) return it;
  const prof = profilDe(p);
  const seanceFaite = store.liste('seance', p).some((s) => s.date === d && s.genre !== 'Mobilité' && s.genre !== 'Matin');
  const jsem = new Date(d + 'T12:00:00').getDay();
  const entrainement = seanceFaite || prof.programme === 'split' ? jsem !== 0 || seanceFaite : [1, 3, 5].includes(jsem);
  return { id: `jour-${p}-${d}`, type: 'jour', profil: p, date: d, creatine: false, omega3: false, magnesium: false, eau: 0, shakers: 0, entrainement };
}
async function majJour(p, d, champs) {
  const j = Object.assign({}, jourDe(p, d), champs);
  await store.sauver(j);
  return j;
}

/* ---------------------------------------------------------------------
   5. Moteur d'entraînement
   --------------------------------------------------------------------- */
function seancesDe(p) { return store.liste('seance', p).sort((a, b) => (a.date + (a.heure || '') < b.date + (b.heure || '') ? -1 : 1)); }
function semaineNo(p) { return Math.floor(Math.max(0, joursEntre(profilDe(p).debut, auj())) / 7) + 1; }
function enDecharge(p) { return semaineNo(p) % 6 === 0; }

function genresPour(p) {
  return profilDe(p).programme === 'split' ? ['Haut', 'Bas', 'Skills', 'Corps entier'] : ['Corps entier', 'Haut', 'Bas'];
}
function prochainGenre(p) {
  if (profilDe(p).programme !== 'split') return 'Corps entier';
  const passees = seancesDe(p).filter((s) => ROTATION_SPLIT.includes(s.genre));
  if (!passees.length) return 'Haut';
  const der = passees[passees.length - 1].genre;
  return ROTATION_SPLIT[(ROTATION_SPLIT.indexOf(der) + 1) % ROTATION_SPLIT.length];
}

function ajustementDuJour(ck, decharge) {
  const score = ck.sommeil + (6 - ck.courb) + ck.energie;
  let delta = 0;
  let msg = 'Forme normale : séance complète.';
  if (score <= 5) { delta = -2; msg = "Grosse fatigue : séance très allégée. Une séance de mobilité est aussi un bon choix aujourd'hui."; }
  else if (score <= 7) { delta = -1; msg = 'Fatigue : une série de moins par exercice.'; }
  else if (score >= 12) { delta = 1; msg = 'Grosse forme : une série en plus sur le premier exercice.'; }
  if (decharge) { delta = Math.min(delta, 0) - 1; msg += ' Semaine de décharge : une série de moins partout.'; }
  return { score, delta, msg };
}

function exoDepuisFamille(fam, niv, prof) {
  const f = FAM[fam];
  const n = Math.min(niv[fam], f.paliers.length - 1);
  const [nom, s, cible, u] = f.paliers[n];
  let repos = f.repos;
  if (prof.programme !== 'split') repos = Math.min(repos, 90);
  return { cle: fam, fam, palier: n, nom, s, cible, min: Math.max(1, Math.round(cible * 0.6)), u, repos, note: '' };
}

function construireSeance(p, genre, ck) {
  const prof = profilDe(p);
  const niv = niveaux(p);
  const decharge = enDecharge(p);
  const ajust = ajustementDuJour(ck, decharge);
  const exos = [];
  for (const cle of PROGRAMMES[genre]) {
    if (cle.startsWith('acc:')) {
      const a = ACCESSOIRES[cle.slice(4)];
      exos.push({ cle, fam: null, palier: null, nom: a.nom, s: a.s, cible: a.cible, min: Math.max(1, Math.round(a.cible * 0.6)), u: a.u, repos: a.repos, note: a.note });
    } else if (familleDispo(cle, niv)) {
      exos.push(exoDepuisFamille(cle, niv, prof));
    }
  }
  exos.forEach((e, i) => {
    if (ajust.delta < 0) e.s = Math.max(1, e.s + ajust.delta);
    if (ajust.delta > 0 && i === 0) e.s += 1;
  });
  return { genre, exos, ajust, decharge };
}

function genererMission(p, minutes) {
  const niv = niveaux(p);
  const prof = profilDe(p);
  const debutant = niv.pompes <= 2;
  const pompes = FAM.pompes.paliers[niv.pompes][0];
  const jambes = niv.jambes >= 4 ? 'Squats bulgares sur chaise' : FAM.jambes.paliers[niv.jambes][0];
  const gainage = niv.gainage >= 4 ? 'Hollow body' : FAM.gainage.paliers[niv.gainage][0];
  const exos = [pompes, jambes, debutant ? 'Montées de genoux' : 'Burpees', gainage, 'Fentes alternées', debutant ? 'Superman (dos)' : 'Mountain climbers'];
  const travail = prof.programme === 'split' && !debutant ? 40 : 30;
  const repos = 60 - travail;
  const tours = minutes <= 15 ? 2 : minutes <= 20 ? 3 : 4;
  const etapes = [
    { nom: 'Échauffement : jumping jacks', sec: 60, phase: 'travail' },
    { nom: 'Échauffement : rotations bras et hanches', sec: 60, phase: 'travail' },
  ];
  for (let t = 1; t <= tours; t++) {
    exos.forEach((nom, i) => {
      etapes.push({ nom, sec: travail, phase: 'travail', tour: t });
      if (!(t === tours && i === exos.length - 1)) etapes.push({ nom: 'Repos', sec: repos, phase: 'repos', tour: t });
    });
    if (t < tours) etapes.push({ nom: 'Récupération', sec: 45, phase: 'repos', tour: t });
  }
  return etapes;
}

function genererMatin(p, o) {
  const niv = niveaux(p);
  const etapes = [];
  const cardios = (o.cardios || []).filter((c) => c.minutes > 0 && MACHINES[c.machine]);
  cardios.forEach((c, idx) => {
    const m = MACHINES[c.machine];
    if (idx > 0) etapes.push({ nom: 'Change de machine : ' + m.nom, sec: 60, phase: 'repos' });
    if (o.mode === 'fractionne' && c.minutes >= 8) {
      etapes.push({ nom: m.nom + ' : échauffement', sec: 120, phase: 'repos', note: m.facile });
      const blocs = Math.max(2, Math.floor((c.minutes * 60 - 210) / 120));
      for (let k = 1; k <= blocs; k++) {
        etapes.push({ nom: m.nom + ' : fort', sec: 30, phase: 'travail', bloc: k, note: m.fort });
        etapes.push({ nom: m.nom + ' : facile', sec: 90, phase: 'repos', bloc: k, note: m.facile });
      }
      etapes.push({ nom: m.nom + ' : retour au calme', sec: 90, phase: 'repos', note: m.facile });
    } else {
      etapes.push({ nom: m.nom, sec: c.minutes * 60, phase: 'travail', note: m.endurance });
    }
  });
  if (o.abdos && o.tours > 0) {
    const liste = niv.gainage >= 3 ? ABDOS_AVANCE : ABDOS_DEBUTANT;
    const travail = o.travail || (niv.gainage >= 3 ? 40 : 30);
    const repos = Math.max(15, 60 - travail);
    if (cardios.length) etapes.push({ nom: 'Place-toi pour les abdos', sec: 45, phase: 'repos' });
    for (let t = 1; t <= o.tours; t++) {
      liste.forEach((nom, i) => {
        etapes.push({ nom: 'Abdos : ' + nom, sec: travail, phase: 'travail', tour: t, tours: o.tours });
        if (i < liste.length - 1) etapes.push({ nom: 'Repos', sec: repos, phase: 'repos', tour: t, tours: o.tours });
      });
      if (t < o.tours) etapes.push({ nom: 'Récupération, tour ' + (t + 1) + ' ensuite', sec: 60, phase: 'repos', tour: t, tours: o.tours });
    }
  }
  if (o.etirements) for (const [nom, sec] of ETIREMENTS) etapes.push({ nom: 'Étirement : ' + nom, sec, phase: 'travail' });
  return etapes;
}
const cardiosDe = (s) => s.cardios || (s.cardio ? [s.cardio] : []);
function optionsMatinDefaut(p) {
  try {
    const m = JSON.parse(localStorage.getItem('cali-matin-' + p) || 'null');
    if (m && Array.isArray(m.cardios)) return m;
  } catch (e) { /* rien */ }
  const minutes = profilDe(p).objectif === 'seche' ? 15 : 10;
  return { cardios: [{ machine: 'tapis', minutes }, { machine: 'rameur', minutes }], mode: 'endurance', abdos: true, tours: 3, travail: niveaux(p).gainage >= 3 ? 40 : 30, etirements: true };
}
const poidsSeance = (s) => (s.genre === 'Mobilité' || s.genre === 'Matin' ? 0.5 : 1);
const estPrincipale = (s) => s.genre !== 'Mobilité' && s.genre !== 'Matin';

// Valide les paliers atteints pendant une séance
function validerPaliers(seance, niv) {
  const valides = [];
  for (const e of seance.exos) {
    if (!e.fam || e.palier == null || e.palier !== niv[e.fam]) continue;
    const [nom, s, cible] = FAM[e.fam].paliers[e.palier];
    if (e.series.length >= s && e.series.slice(0, s).every((v) => v >= cible) && e.series.length >= s) {
      if (niv[e.fam] < FAM[e.fam].paliers.length - 1) {
        niv[e.fam] += 1;
        valides.push({ fam: e.fam, ancien: nom, nouveau: FAM[e.fam].paliers[niv[e.fam]][0] });
      } else {
        valides.push({ fam: e.fam, ancien: nom, nouveau: null });
      }
    }
  }
  return valides;
}

function volumeSeance(s) {
  return somme((s.exos || []).filter((e) => e.u === 'r').map((e) => somme(e.series || [])));
}

function constance(p) {
  const prof = profilDe(p);
  const fin = auj();
  let debut = ajouterJours(fin, -27);
  if (prof.debut > debut) debut = prof.debut;
  const jours = joursEntre(debut, fin) + 1;
  const prevu = Math.max(1, (prof.jours * jours) / 7);
  const toutes = seancesDe(p);
  let fait = 0;
  for (const s of toutes) if (s.date >= debut && s.date <= fin) fait += poidsSeance(s);
  const score = Math.min(100, Math.round((fait / prevu) * 100));
  // Semaines actives : au moins la moitié du prévu. Une semaine en cours non terminée ne casse rien.
  const seuil = Math.ceil(prof.jours / 2);
  const compte = (l) => toutes.filter((s) => s.date >= l && s.date <= ajouterJours(l, 6) && estPrincipale(s)).length;
  let semaines = 0;
  let l = lundiDe(fin);
  if (compte(l) >= seuil) semaines++;
  l = ajouterJours(l, -7);
  const premier = lundiDe(prof.debut);
  while (l >= premier && compte(l) >= seuil && semaines < 1000) { semaines++; l = ajouterJours(l, -7); }
  return { score, fait, prevu: Math.round(prevu), semaines };
}

// Défi duo : progression du volume vs la même période de la semaine précédente
function progressionSemaine(p) {
  const d = auj();
  const l = lundiDe(d);
  const n = joursEntre(l, d);
  const lPrec = ajouterJours(l, -7);
  const toutes = seancesDe(p);
  const vol = (a, b) => somme(toutes.filter((s) => s.date >= a && s.date <= b).map(volumeSeance));
  const cette = vol(l, d);
  const avant = vol(lPrec, ajouterJours(lPrec, n));
  let pct = 0;
  if (avant > 0) pct = Math.round(((cette - avant) / avant) * 100);
  else if (cette > 0) pct = 100;
  return { cette, avant, pct, aDesDonnees: toutes.length > 0 };
}

function alertesDouleur(p) {
  const depuis = ajouterJours(auj(), -21);
  const compte = {};
  for (const s of seancesDe(p)) if (s.date >= depuis && s.douleur && s.douleur !== 'Aucune') compte[s.douleur] = (compte[s.douleur] || 0) + 1;
  return Object.entries(compte).filter(([, n]) => n >= 2).map(([zone, n]) => ({ zone, n }));
}

/* ---------------------------------------------------------------------
   6. Mesures et poids
   --------------------------------------------------------------------- */
function mesuresDe(p) { return store.liste('mesure', p).sort((a, b) => (a.date < b.date ? -1 : 1)); }
function poidsActuel(p) {
  const m = mesuresDe(p).filter((x) => x.poids);
  return m.length ? m[m.length - 1].poids : profilDe(p).poidsDepart;
}
function moyenne7(mesures, cle) {
  const pts = mesures.filter((m) => m[cle] != null && m[cle] !== '');
  return pts.map((m) => {
    const fen = pts.filter((x) => x.date <= m.date && x.date >= ajouterJours(m.date, -6));
    return { date: m.date, v: somme(fen.map((x) => +x[cle])) / fen.length };
  });
}
function tendancePoids(p) {
  const moy = moyenne7(mesuresDe(p), 'poids');
  if (moy.length < 2) return null;
  const der = moy[moy.length - 1];
  const ref = [...moy].reverse().find((x) => joursEntre(x.date, der.date) >= 7);
  if (!ref) return { moy: der.v, parSemaine: null };
  const parSemaine = ((der.v - ref.v) / joursEntre(ref.date, der.date)) * 7;
  return { moy: der.v, parSemaine };
}
function conseilTendance(p, t) {
  if (!t || t.parSemaine == null) return 'Pèse-toi chaque matin à jeun : la moyenne sur 7 jours lisse les variations.';
  const prof = profilDe(p);
  const v = t.parSemaine;
  if (prof.objectif === 'seche') {
    if (v < -1) return 'Tu perds trop vite : ajoute un poing de féculent par jour pour protéger tes muscles.';
    if (v > -0.3) return 'La perte stagne : retire la moitié des féculents le soir et évite les desserts sucrés.';
    return 'Rythme idéal pour une sèche. Ne change rien.';
  }
  if (prof.objectif === 'recompo') {
    if (v < -0.7) return 'Tu perds un peu vite : mange un peu plus de féculents les jours de séance.';
    if (v > 0.4) return 'Le poids monte : surveille les desserts et les sauces.';
    return 'Poids stable ou en légère baisse : parfait, regarde surtout ton tour de ventre.';
  }
  if (v < 0.1) return 'Pour prendre du muscle, ajoute une portion de féculent par jour.';
  return 'Prise de poids maîtrisée.';
}

/* ---------------------------------------------------------------------
   7. Coach cantine
   --------------------------------------------------------------------- */
const MOTS_VIDES = new Set('de du des la le les au aux a l d en un une sa son ses et ou avec facon maison bio frais fraiche fraiches jour sur notre nos chef'.split(' '));
function racine(t) { return t.length > 3 && /[sx]$/.test(t) ? t.slice(0, -1) : t; }
function jetons(s) { return norm(s).split(' ').filter((t) => t && !MOTS_VIDES.has(t)).map(racine); }

let BASE_PLATS = null;
function basePlats() {
  if (!BASE_PLATS) {
    BASE_PLATS = PLATS_BRUT.trim().split('\n').map((l) => {
      const [nom, cat, q, kcal, prot] = l.split('|');
      return { nom, cat, q: +q, kcal: +kcal, prot: +prot, tok: jetons(nom) };
    });
  }
  const perso = (IS_BROWSER ? store.liste('plat') : []).map((p) => ({ ...p, perso: true, tok: jetons(p.nom) }));
  return [...perso, ...BASE_PLATS];
}

function reconnaitre(fragment, plats) {
  let reste = jetons(fragment);
  const trouves = [];
  while (reste.length) {
    const ens = new Set(reste);
    let best = null, bm = 0, br = 0;
    for (const p of plats) {
      if (!p.tok.length) continue;
      let m = 0;
      for (const t of p.tok) if (ens.has(t)) m++;
      if (!m) continue;
      const r = m / p.tok.length;
      if (r < 1 && m < 2) continue; // un seul mot commun ne suffit pas pour un nom composé
      if (m > bm || (m === bm && r > br)) { best = p; bm = m; br = r; }
    }
    if (!best) break;
    trouves.push(best);
    const utilises = new Set(best.tok);
    reste = reste.filter((t) => !utilises.has(t));
  }
  return { trouves, reste };
}

function poings(m) {
  if (m <= 0) return '0';
  if (m <= 0.35) return 'quelques bouchées';
  if (m <= 0.6) return '½ poing';
  if (m <= 1.1) return '1 poing';
  if (m <= 1.6) return '1 poing et demi';
  return '2 poings';
}

// Verdict pour un plat, selon le profil et le type de journée
function verdict(plat, prof, entrainement) {
  const seche = prof.objectif === 'seche';
  const muscle = prof.objectif === 'muscle';
  const V = (v, portion, mult, conseil) => ({ v, portion, mult, conseil });
  const q = plat.q;
  switch (plat.cat) {
    case 'P':
      if (q === 1) return V('vert', '2 paumes', 2, 'Base du repas : demande double portion si possible.');
      if (q === 2) return seche ? V('orange', '1 paume et demie', 1.5, 'Retire la peau, le gras visible et laisse la sauce.') : V('vert', '2 paumes', 2, 'Retire le gras visible.');
      return seche ? V('rouge', '1 paume, sans la panure', 1, 'Pané, frit ou très gras : enlève la panure et double les légumes.') : V('orange', '1 paume', 1, 'Frit ou gras : complète avec un laitage pour les protéines.');
    case 'F': {
      let m = seche ? (entrainement ? 1 : 0.5) : muscle ? (entrainement ? 2 : 1.5) : (entrainement ? 1.75 : 1);
      if (q === 3) {
        if (seche) return V('rouge', 'quelques bouchées', 0.3, 'Remplace par riz, pâtes ou pommes vapeur si dispo.');
        return V('orange', poings(m * 0.5), m * 0.5, 'Version grasse : prends-en moins, complète avec du pain.');
      }
      if (q === 2) { m *= 0.75; return V('orange', poings(m), m, seche ? 'Moyen pour la sèche : reste sur cette quantité.' : 'Correct, sans rab.'); }
      return V('vert', poings(m), m, entrainement ? "Jour d'entraînement : les féculents nourrissent ta séance." : 'Jour de repos : portion réduite.');
    }
    case 'L':
      if (q === 1) return V('vert', 'à volonté (2 poings mini)', 2, 'Remplis la moitié de ton assiette.');
      if (q === 2) return V('orange', '1 poing', 1, 'Version grasse (crème, fromage, mayo).');
      return V(seche ? 'rouge' : 'orange', '½ poing', 0.5, 'Frit : prends plutôt une crudité.');
    case 'M':
      if (q === 1) return V('vert', '1 assiette + légumes', 1, 'Plat complet correct.');
      if (q === 2) return seche ? V('orange', '1 assiette, sans rab', 1, 'Ajoute des légumes à côté.') : V('vert', '1 assiette', 1.2, 'Bon pour recharger.');
      return seche ? V('rouge', '½ assiette + double légumes', 0.5, 'Très calorique : petite part, beaucoup de légumes.') : V('orange', '1 assiette, sans rab', 1, 'Calorique : pas de dessert sucré derrière.');
    case 'G':
      if (q === 1) return V('orange', '1 petite poignée', 1, 'Bon gras, mais très calorique.');
      if (q === 2) return V('orange', seche ? '1 cuillère' : '2 cuillères', seche ? 0.5 : 1, 'Prends la sauce à part.');
      return seche ? V('rouge', 'évite', 0, 'Très gras : laisse-le.') : V('orange', '½ portion', 0.5, 'Très gras : petite part.');
    case 'D':
      if (q === 1) return V('vert', '1 pot', 1, 'Bonne source de protéines.');
      return seche ? V('orange', '1 part fine (pouce)', 0.5, 'Fromage : riche en gras, une petite part.') : V('vert', '1 part', 1, 'Apporte protéines et calcium.');
    case 'S':
      if (q === 2) return seche ? V('orange', '½ portion, ou un fruit', 0.5, 'Remplace par un fruit ou un yaourt nature si possible.') : V(entrainement ? 'vert' : 'orange', '1 portion', 1, entrainement ? 'OK après la séance.' : 'Jour de repos : plutôt un fruit.');
      if (seche) return V('rouge', 'évite', 0, 'Remplace par un fruit, un yaourt nature ou du fromage blanc.');
      return entrainement ? V('orange', '½ part', 0.5, 'Petite part, idéalement après la séance.') : V('rouge', 'évite', 0, 'Jour de repos : prends un fruit à la place.');
    case 'V':
      return q === 1 ? V('vert', '1 fruit', 1, 'Parfait en dessert.') : V('orange', '1 portion', 1, 'Plus sucré qu’un fruit frais.');
    case 'X':
      if (q === 1) return V('vert', 'à volonté', 1, '');
      if (q === 2) return V('orange', '1 verre', 1, 'Sucré : un verre maximum.');
      return V('rouge', 'évite', 0, 'Calories vides : prends de l’eau.');
    default:
      return V('orange', '1 portion', 1, '');
  }
}
const RANG = { vert: 0, orange: 1, rouge: 2 };

function decouperMenu(texte) {
  const lignes = String(texte).split(/[\n,;+•\/]|\s[-–]\s/).map((s) => s.trim()).filter(Boolean);
  return lignes.map((l) => l.split(/\s+ou\s+/i).map((o) => o.trim()).filter(Boolean)
    .map((o) => o.split(/\s+(?:et|avec|accompagnée? de|garnie? de)\s+/i).map((x) => x.trim()).filter(Boolean)));
}

function analyserMenu(texte, prof, entrainement) {
  const plats = basePlats();
  const groupes = [];
  for (const options of decouperMenu(texte)) {
    const opts = options.map((parties) => {
      const items = [];
      const inconnus = [];
      for (const part of parties) {
        const { trouves } = reconnaitre(part, plats);
        if (!trouves.length) { if (jetons(part).length) inconnus.push(part); continue; }
        for (const pl of trouves) items.push({ plat: pl, v: verdict(pl, prof, entrainement) });
      }
      const pire = items.length ? Math.max(...items.map((x) => RANG[x.v.v])) : 1;
      const prot = somme(items.map((x) => x.plat.prot * x.v.mult));
      return { texte: parties.join(' et '), items, inconnus, pire, prot, total: somme(items.map((x) => RANG[x.v.v])) };
    });
    let choix = 0;
    if (opts.length > 1) {
      opts.forEach((o, i) => {
        const b = opts[choix];
        if (!o.items.length) return;
        if (!b.items.length || o.pire < b.pire || (o.pire === b.pire && o.total < b.total) || (o.pire === b.pire && o.total === b.total && o.prot > b.prot)) choix = i;
      });
    }
    groupes.push({ options: opts, choix });
  }
  const retenus = groupes.flatMap((g) => g.options[g.choix].items);
  const prot = Math.round(somme(retenus.map((x) => x.plat.prot * x.v.mult)));
  const kcal = Math.round(somme(retenus.map((x) => x.plat.kcal * x.v.mult)));
  return { groupes, retenus, prot, kcal, conseils: conseilsRepas(retenus, prof, entrainement) };
}

function conseilsRepas(items, prof, entrainement) {
  if (!items.length) return [];
  const c = [];
  const cats = items.map((x) => x.plat.cat);
  const protOk = items.some((x) => (x.plat.cat === 'P' || x.plat.cat === 'M') && x.v.mult > 0 && x.plat.prot >= 14) ||
    items.some((x) => x.plat.cat === 'D' && x.plat.prot >= 8);
  if (!protOk) c.push('Pas de vraie source de protéines : prends un laitage (fromage blanc, skyr) ou un shaker après.');
  if (!cats.includes('L') && !cats.includes('M')) c.push("Pas de légumes : prends une crudité ou une salade s'il y en a.");
  if (items.some((x) => x.v.v === 'rouge')) c.push('Les plats en rouge freinent ' + (prof.objectif === 'seche' ? 'la sèche' : 'tes progrès') + ' : laisse-les ou prends-en très peu.');
  if (items.some((x) => x.plat.cat === 'G' && /sauce|mayo|vinaigrette|beurre|creme/.test(norm(x.plat.nom)))) c.push('Sauce : demande-la à part ou laisse-la.');
  if (prof.objectif !== 'seche' && entrainement && !cats.includes('F') && !cats.includes('M')) c.push("Jour d'entraînement : ajoute du pain ou un féculent pour avoir de l'énergie.");
  if (prof.objectif === 'seche' && !entrainement && cats.includes('F')) c.push('Jour de repos : garde les féculents à ½ poing.');
  return c;
}

function besoins(p, entrainement) {
  const prof = profilDe(p);
  const w = poidsActuel(p);
  const bmr = 10 * w + 6.25 * prof.taille - 5 * prof.age + 5;
  let kcal = bmr * (entrainement ? 1.6 : 1.4);
  kcal += prof.objectif === 'seche' ? -500 : prof.objectif === 'recompo' ? -200 : 250;
  const prot = Math.round(1.8 * (prof.objectif === 'seche' ? prof.poidsCible : w));
  return { kcal: Math.round(kcal / 50) * 50, prot, eau: w > 95 || prof.objectif === 'seche' ? 3000 : 2500 };
}

function bilanNutrition(p, d) {
  const repas = store.liste('repas', p).filter((r) => r.date === d);
  const jour = jourDe(p, d);
  const b = besoins(p, jour.entrainement);
  const prot = Math.round(somme(repas.map((r) => r.prot)) + jour.shakers * 25);
  const kcal = Math.round(somme(repas.map((r) => r.kcal)) + jour.shakers * 120);
  const pdj = repas.some((r) => r.moment === 'Petit-déjeuner') ? 0 : 20; // petit-déj non saisi : estimé
  const manque = Math.max(0, b.prot - prot - pdj);
  let reco = manque > 40 ? 2 : manque > 12 ? 1 : 0;
  return { repas, jour, b, prot, kcal, pdj, manque: Math.round(manque), reco };
}

/* ---------------------------------------------------------------------
   8. Synchro : export / import fichier et Supabase
   --------------------------------------------------------------------- */
async function exporter() {
  const contenu = JSON.stringify({ app: 'cali', version: 1, exporte_le: new Date().toISOString(), items: [...store.items.values()] });
  const nom = `cali-${S.profil}-${auj()}.txt`;
  if (window.CaliAndroid) { window.CaliAndroid.partager(nom, contenu); return; }
  const fichier = new File([contenu], nom, { type: 'text/plain' });
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier], title: 'Données Cali' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier); a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Fichier enregistré dans tes téléchargements');
}
async function importer(fichier) {
  try {
    const j = JSON.parse(await fichier.text());
    if (j.app !== 'cali' || !Array.isArray(j.items)) throw new Error('format');
    const n = await store.fusionner(j.items);
    toast(n ? `${n} élément(s) ajouté(s) ou mis à jour` : 'Déjà à jour');
    rendre();
  } catch (e) { toast("Ce fichier n'est pas une sauvegarde Cali"); }
}

const Sync = {
  conf() { try { return JSON.parse(localStorage.getItem('cali-sb') || '{}'); } catch (e) { return {}; } },
  garder(c) { localStorage.setItem('cali-sb', JSON.stringify(c)); },
  async connexion(url, key, email, password) {
    url = url.replace(/\/+$/, '');
    const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || 'Connexion refusée');
    const ancien = this.conf();
    const c = { url, key, email, access: j.access_token, refresh: j.refresh_token, exp: Date.now() + j.expires_in * 1000, uid: j.user.id,
      lastPull: ancien.uid === j.user.id ? ancien.lastPull : null, lastPush: ancien.uid === j.user.id ? ancien.lastPush : null };
    this.garder(c);
    return c;
  },
  async jeton() {
    const c = this.conf();
    if (!c.access) throw new Error("Connecte-toi d'abord");
    if (Date.now() > c.exp - 60000) {
      const r = await fetch(`${c.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: c.refresh }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('Session expirée : reconnecte-toi');
      c.access = j.access_token; c.refresh = j.refresh_token; c.exp = Date.now() + j.expires_in * 1000;
      this.garder(c);
    }
    return c;
  },
  async synchroniser() {
    if (!navigator.onLine) throw new Error('Pas de réseau');
    const c = await this.jeton();
    const h = { apikey: c.key, Authorization: 'Bearer ' + c.access, 'Content-Type': 'application/json' };
    // 1) Récupérer ce qui a changé sur le serveur
    let recus = 0;
    let curseur = c.lastPull || '1970-01-01T00:00:00Z';
    for (;;) {
      const r = await fetch(`${c.url}/rest/v1/sync_items?select=data,updated_at&updated_at=gt.${encodeURIComponent(curseur)}&order=updated_at.asc&limit=500`, { headers: h });
      if (!r.ok) throw new Error('Lecture : ' + (await r.text()));
      const lignes = await r.json();
      if (!lignes.length) break;
      recus += await store.fusionner(lignes.map((x) => x.data));
      curseur = lignes[lignes.length - 1].updated_at;
      if (lignes.length < 500) break;
    }
    // 2) Envoyer ce qui a changé sur le téléphone
    const debutEnvoi = new Date().toISOString();
    const depuis = c.lastPush || '';
    const aEnvoyer = [...store.items.values()].filter((i) => i.updated_at > depuis);
    for (let k = 0; k < aEnvoyer.length; k += 200) {
      const lot = aEnvoyer.slice(k, k + 200).map((i) => ({ user_id: c.uid, id: i.id, type: i.type, data: i, updated_at: i.updated_at, deleted: !!i.deleted }));
      const r = await fetch(`${c.url}/rest/v1/sync_items?on_conflict=user_id,id`, {
        method: 'POST', headers: { ...h, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(lot),
      });
      if (!r.ok) throw new Error('Envoi : ' + (await r.text()));
    }
    const c2 = this.conf();
    c2.lastPull = curseur; c2.lastPush = debutEnvoi; c2.lastSync = new Date().toISOString();
    this.garder(c2);
    return { recus, envoyes: aEnvoyer.length };
  },
};
// Projet Supabase de la famille (« mes-applis ») : déjà préparé, il ne reste qu'à se connecter.
const SB_DEFAUT = { url: 'https://xdxrbcgomzrqfuebgnnv.supabase.co', key: 'sb_publishable_NqC4VFUK2CQgmuEE6QZbxg_htM5PQAk' };
const SQL_SUPABASE = `create table sync_items (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  type text not null,
  data jsonb not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  primary key (user_id, id)
);
create index on sync_items (user_id, updated_at);
alter table sync_items enable row level security;
create policy "mes_donnees" on sync_items for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- La version la plus récente gagne toujours
create or replace function garder_plus_recent() returns trigger as $$
begin
  if new.updated_at < old.updated_at then return null; end if;
  return new;
end; $$ language plpgsql;
create trigger t_plus_recent before update on sync_items
  for each row execute function garder_plus_recent();`;

/* ---------------------------------------------------------------------
   8 bis. Garmin : lecture via Health Connect (appli Android uniquement)
   --------------------------------------------------------------------- */
const Garmin = {
  dispo() { return !!(IS_BROWSER && window.CaliAndroid && window.CaliAndroid.garmin); },
  attentes: {},
  messages: {}, choix: {},
  async associer(s, debut, fin) {
    const r = await this.lire(debut, fin);
    if (r.erreur || !r.n) { this.messages[s.id] = r.erreur || 'Aucune fréquence cardiaque dans cette activité.'; return null; }
    s.garmin = { fcMoy: r.fcMoy, fcMax: r.fcMax, fcMin: r.fcMin, kcal: r.kcalActives || r.kcalTotales || null, courbe: r.courbe || [], lu_le: new Date().toISOString() };
    this.messages[s.id] = ''; delete this.choix[s.id];
    await store.sauver(s);
    Voix.dire(`Données Garmin récupérées. Fréquence cardiaque moyenne ${r.fcMoy}, maximum ${r.fcMax}.`, false);
    return s.garmin;
  },
  appel(fn) {
    return new Promise((ok) => {
      const id = 'g' + Date.now();
      this.attentes[id] = ok;
      try { fn(id); }
      catch (e) { delete this.attentes[id]; ok({ erreur: 'Fonction indisponible : réinstalle la dernière version de Cali' }); }
      setTimeout(() => { if (this.attentes[id]) { delete this.attentes[id]; ok({ erreur: 'Pas de réponse de Health Connect' }); } }, 120000);
    });
  },
  lire(debutMs, finMs) { return this.appel((id) => window.CaliAndroid.garmin(String(Math.round(debutMs)), String(Math.round(finMs)), id)); },
  diag() { return this.appel((id) => window.CaliAndroid.garminDiag(id)); },
  async pourSeance(s) {
    const debut = s.debut_ms || new Date(`${s.date}T${s.heure || '12:00'}:00`).getTime();
    const fin = s.fin_ms || debut + (s.duree_min || 60) * 60000;
    const r = await this.lire(debut - 5 * 60000, fin + 10 * 60000);
    if (r.erreur) { this.messages[s.id] = r.erreur; return null; }
    if (!r.n) {
      // Secours : proposer les activités de la montre pour les associer à la main
      const d = await this.diag();
      this.choix[s.id] = (d.activites || []).filter((a) => Math.abs(a.debut - debut) < 20 * 3600000);
      this.messages[s.id] = "Aucune fréquence cardiaque de ta montre pour cette séance dans Health Connect. 1) Ouvre Garmin Connect et synchronise la montre. 2) Attends une minute. 3) Réessaie. Si rien ne vient, fais « Tester la connexion Garmin » dans Plus.";
      return null;
    }
    this.messages[s.id] = r.ajuste || '';
    s.garmin = { fcMoy: r.fcMoy, fcMax: r.fcMax, fcMin: r.fcMin, kcal: r.kcalActives || r.kcalTotales || null, courbe: r.courbe || [], lu_le: new Date().toISOString() };
    await store.sauver(s);
    Voix.dire(`Données Garmin récupérées. Fréquence cardiaque moyenne ${r.fcMoy}, maximum ${r.fcMax}.`, false);
    return s.garmin;
  },
};
if (IS_BROWSER) window.caliGarmin = (id, json) => {
  const ok = Garmin.attentes[id];
  if (!ok) return;
  delete Garmin.attentes[id];
  try { ok(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { ok({ erreur: 'Réponse illisible' }); }
};
const NOMS_APPLIS = { 'com.garmin.android.apps.connectmobile': 'Garmin Connect', 'com.google.android.apps.fitness': 'Google Fit', 'com.sec.android.app.shealth': 'Samsung Health', 'com.google.android.apps.healthdata': 'Health Connect' };
function ilYa(ms) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < -5) return `dans ${String(Math.round(-min / 60 * 10) / 10).replace('.', ',')} h ⚠️ (heure de la montre en avance)`;
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `il y a ${h} h ${String(min % 60).padStart(2, '0')}` : `il y a ${Math.floor(h / 24)} jours`;
}
function htmlDiagGarmin() {
  const d = S.garminDiag;
  if (!d) return '';
  if (d.enCours) return '<p class="muted">Lecture de Health Connect…</p>';
  if (d.erreur) return `<div class="alerte rouge" style="margin-top:10px">${esc(d.erreur)}</div>`;
  const hm = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const jour = (ms) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
  const sources = (d.sources || []).map((x) => NOMS_APPLIS[x] || x);
  const garminOk = (d.sources || []).includes('com.garmin.android.apps.connectmobile');
  const lignes = [
    `<li><span>Health Connect</span><b class="ok">✔ autorisé</b></li>`,
    `<li><span>Fréquence cardiaque (48 h)</span><b class="${d.fcEchantillons ? 'ok' : 'ko'}">${d.fcEchantillons ? d.fcEchantillons + ' mesures' : 'aucune'}</b></li>`,
    d.derniereFc ? `<li><span>Dernière mesure reçue</span><b>${d.derniereValeur} bpm, ${ilYa(d.derniereFc)}</b></li>` : '',
    `<li><span>Envoyée par</span><b class="${garminOk ? 'ok' : 'ko'}">${sources.length ? esc(sources.join(', ')) : 'personne'}</b></li>`,
    d.kcal24h ? `<li><span>Calories (24 h)</span><b>${d.kcal24h} kcal</b></li>` : '',
  ].join('');
  const acts = (d.activites || []).map((a) => `<li><span>${esc(a.titre || 'Activité')} · ${jour(a.debut)}</span><b>${hm(a.debut)}–${hm(a.fin)}</b></li>`).join('');
  let conseil = '';
  if (!d.fcEchantillons || !garminOk) conseil = "Garmin Connect n'envoie rien à Health Connect. Dans Garmin Connect : Plus (☰) › Paramètres › Applications connectées › Health Connect › active toutes les données. Puis synchronise ta montre et refais le test.";
  else if (d.derniereFc - Date.now() > 5 * 60000) conseil = "Ta montre enregistre avec une heure en avance sur le téléphone. Règle-la : MENU › Système › Heure › Auto, puis synchronise. En attendant, Cali te laisse choisir l'activité à associer à ta séance.";
  else if (Date.now() - d.derniereFc > 3 * 3600000) conseil = 'Les données arrivent, mais la dernière date de plusieurs heures : synchronise ta montre dans Garmin Connect avant de récupérer une séance.';
  else if (!(d.activites || []).length) conseil = "La fréquence cardiaque arrive bien. Pour des séances plus précises, lance aussi une activité sur la montre pendant l'entraînement.";
  else conseil = 'Tout fonctionne : après chaque séance, synchronise la montre puis touche « Récupérer les données Garmin ».';
  return `<ul class="liste diag">${lignes}</ul>${acts ? `<div class="label" style="margin-top:10px">Activités de la montre (48 h)</div><ul class="liste diag">${acts}</ul>` : ''}
    <div class="alerte ${conseil.startsWith('Tout') ? 'vert' : 'orange'}" style="margin-top:10px">${esc(conseil)}</div>`;
}
function htmlGarmin(s) {
  if (s.garmin) {
    const g = s.garmin;
    const c = g.courbe && g.courbe.length > 2 ? g.courbe : null;
    let spark = '';
    if (c) {
      const mn = Math.min(...c), mx = Math.max(...c), W = 300, H = 50;
      const pts = c.map((v, i) => `${(i / (c.length - 1)) * W},${H - ((v - mn) / (mx - mn || 1)) * (H - 6) - 3}`).join(' ');
      spark = `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}"/></svg>`;
    }
    const note = Garmin.messages[s.id] ? `<div class="muted" style="font-size:12px">${esc(Garmin.messages[s.id])}</div>` : '';
    return `<div class="garmin">${note}<div class="row entre"><b>♥ Garmin</b><span>moy <b>${g.fcMoy}</b> · max <b>${g.fcMax}</b> bpm${g.kcal ? ` · ${Math.round(g.kcal)} kcal` : ''}</span></div>${spark}</div>`;
  }
  const msg = Garmin.messages[s.id];
  const choix = Garmin.choix[s.id] || [];
  const hm = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const jr = (ms) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
  return Garmin.dispo() ? `<button class="btn petit garmin-btn" data-a="garmin" data-id="${s.id}">♥ ${msg ? 'Réessayer' : 'Récupérer les données Garmin'}</button>
    ${choix.length ? `<div class="garmin-choix"><div class="muted" style="font-size:13px">Choisis l'activité de ta montre qui correspond à cette séance :</div>
      ${choix.map((a) => `<button class="btn petit" data-a="garmin-act" data-id="${s.id}" data-d="${a.debut}" data-f="${a.fin}">⌚ ${esc(a.titre || 'Activité')} · ${jr(a.debut)} ${hm(a.debut)}–${hm(a.fin)}</button>`).join('')}</div>`
      : msg ? `<div class="alerte orange garmin-msg">${esc(msg)}</div>` : ''}` : '';
}

/* Lecture du menu en photo (appli Android : reconnaissance de texte sur le téléphone) */
const Ocr = { attentes: {} };
if (IS_BROWSER) window.caliOcr = (id, json) => {
  const ok = Ocr.attentes[id];
  if (!ok) return;
  delete Ocr.attentes[id];
  try { ok(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { ok({ erreur: 'Lecture illisible' }); }
};
const ENTETES = new Set(['entree', 'entrees', 'plat', 'plats', 'plat principal', 'plats principaux', 'garniture', 'garnitures', 'accompagnement',
  'accompagnements', 'dessert', 'desserts', 'menu', 'menus', 'midi', 'soir', 'dejeuner', 'diner', 'petit dejeuner', 'lundi', 'mardi', 'mercredi',
  'jeudi', 'vendredi', 'samedi', 'dimanche', 'ou', 'et', 'au choix', 'laitage', 'laitages', 'produit laitier', 'produits laitiers', 'bon appetit']);
// Garde seulement les lignes de la photo qui ressemblent à des plats
function nettoyerOcr(brut) {
  const plats = basePlats();
  const gardees = [];
  for (let l of String(brut).split(/\n+/)) {
    l = l.replace(/\d+[,.]?\d*\s*(€|eur|euros?)/gi, '').replace(/[|*_#=~]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    const n = norm(l);
    if (n.length < 3 || ENTETES.has(n) || /^\d[\d\s]*$/.test(n)) continue;
    if (reconnaitre(l, plats).trouves.length) gardees.push(l);
  }
  return { texte: gardees.join('\n'), nb: gardees.length };
}

/* ---------------------------------------------------------------------
   9. Interface
   --------------------------------------------------------------------- */
const S = {
  profil: 'A', vue: 'accueil', genreChoisi: null,
  checkin: { sommeil: 3, courb: 3, energie: 3 },
  metrique: 'poids', ciblee: { groupes: [], finisher: '' }, cantine: { texte: '', moment: 'Déjeuner', analyse: false },
  run: null, iv: null, fin: null, timer: null, wakeLock: null,
};

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { t.hidden = true; }, 2800);
}

let actx = null, sortieSon = null;
// Bip puissant : deux oscillateurs + compresseur pour sortir le maximum du haut-parleur
function bip(n = 2, freq = 880) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    if (!sortieSon) {
      const comp = actx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.1;
      const gain = actx.createGain(); gain.gain.value = 1.6;
      comp.connect(gain); gain.connect(actx.destination);
      sortieSon = comp;
    }
    for (let k = 0; k < n; k++) {
      const t = actx.currentTime + k * 0.28;
      const g = actx.createGain();
      g.connect(sortieSon);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1, t + 0.01);
      g.gain.setValueAtTime(1, t + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      for (const [type, f] of [['square', freq], ['triangle', freq * 2]]) {
        const o = actx.createOscillator();
        o.type = type; o.frequency.value = f; o.connect(g);
        o.start(t); o.stop(t + 0.24);
      }
    }
  } catch (e) { /* pas de son */ }
  if (navigator.vibrate) navigator.vibrate(n > 1 ? [220, 80, 220] : 120);
}
/* ----- Coach vocal ----- */
const MOTIV = {
  go: ["Allez, c'est parti !", 'Go, go, go !', 'Concentre-toi, mouvement propre.', 'On y va, à fond !', "C'est maintenant que ça se joue !", 'Respire et envoie !'],
  moitie: ['Moitié ! Tiens bon.', "Moitié du chemin, ne lâche rien !", 'La moitié est faite, continue comme ça !', 'Moitié ! Garde le rythme.'],
  fin: ['Terminé ! Respire.', 'Et stop ! Bien joué.', 'Stop ! Excellent travail.', "C'est fini, bravo !"],
  serie: ['Série validée, propre !', 'Belle série !', "C'est du solide !", 'Très bien, continue comme ça !', 'Excellent !'],
  repart: ["C'est reparti !", 'On y retourne !', 'Allez, en place !'],
};
const hasard = (a) => a[Math.floor(Math.random() * a.length)];
const parle = (t) => String(t).replace(/\+/g, 'plus ').replace(/\bkg\b/g, 'kilos').replace(/[()]/g, '').replace(/[–—]/g, ', ').replace(/ : /g, ', ').replace(/\bS(\d)/g, 'série $1');
function dureeParlee(sec) {
  if (sec < 60) return sec + ' secondes';
  const m = Math.floor(sec / 60), r = sec % 60;
  return (m === 1 ? '1 minute' : m + ' minutes') + (r ? ' ' + r : '');
}
const Voix = {
  actif() { try { return localStorage.getItem('cali-voix') !== 'off'; } catch (e) { return true; } },
  _v: undefined,
  voixFr() {
    if (this._v !== undefined || !('speechSynthesis' in window)) return this._v || null;
    const vs = speechSynthesis.getVoices().filter((v) => /^fr/i.test(v.lang));
    if (!vs.length) return null;
    this._v = vs.find((v) => /google|premium|enhanced|natural|neural/i.test(v.name) && /fr-FR/i.test(v.lang)) || vs.find((v) => /fr-FR/i.test(v.lang)) || vs[0];
    return this._v;
  },
  dire(txt, prio = true) {
    if (!this.actif() || !txt) return;
    if (window.CaliAndroid && window.CaliAndroid.parler) { try { window.CaliAndroid.parler(parle(txt), prio); } catch (e) { /* rien */ } return; }
    if (!('speechSynthesis' in window)) return;
    try {
      if (prio) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(parle(txt));
      u.lang = 'fr-FR'; u.rate = 1.05; u.pitch = 1; u.volume = 1;
      const v = this.voixFr(); if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* rien */ }
  },
};
if (IS_BROWSER && 'speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { Voix._v = undefined; };

async function garderEcran(on) {
  if (window.CaliAndroid) { window.CaliAndroid.ecran(!!on); return; }
  try {
    if (on && 'wakeLock' in navigator && !S.wakeLock) S.wakeLock = await navigator.wakeLock.request('screen');
    if (!on && S.wakeLock) { await S.wakeLock.release(); S.wakeLock = null; }
  } catch (e) { /* non supporté */ }
}

function anneau(pct, couleur = 'var(--accent)') {
  const r = 40, c = 2 * Math.PI * r;
  return `<div class="anneau"><svg width="92" height="92" viewBox="0 0 92 92">
    <circle cx="46" cy="46" r="${r}" fill="none" stroke="var(--ligne)" stroke-width="9"/>
    <circle cx="46" cy="46" r="${r}" fill="none" stroke="${couleur}" stroke-width="9" stroke-linecap="round"
      stroke-dasharray="${(c * Math.min(100, pct)) / 100} ${c}"/></svg><b>${pct}</b></div>`;
}
const unite = (u) => (u === 's' ? 's' : 'reps');
const echelle = (cle, val, gauche, droite) => `
  <div class="echelle">${[1, 2, 3, 4, 5].map((n) => `<button data-a="ck" data-k="${cle}" data-n="${n}" class="${val === n ? 'actif' : ''}">${n}</button>`).join('')}</div>
  <div class="echelle-legende"><span>${gauche}</span><span>${droite}</span></div>`;

function rendreSwitch() {
  $('#switch').innerHTML = ['A', 'B'].map((p) =>
    `<button data-a="profil" data-p="${p}" class="${S.profil === p ? 'actif' : ''}">${esc(profilDe(p).nom)}</button>`).join('');
}

function rendre() {
  rendreSwitch();
  for (const v of ['accueil', 'seance', 'progres', 'cantine', 'plus']) $('#v-' + v).hidden = v !== S.vue;
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('actif', b.dataset.v === S.vue));
  const vues = { accueil: vueAccueil, seance: vueSeance, progres: vueProgres, cantine: vueCantine, plus: vuePlus };
  $('#v-' + S.vue).innerHTML = vues[S.vue]();
  if (S.vue === 'progres') requestAnimationFrame(dessinerGraph);
  rendreOverlay();
}

/* ----- Accueil ----- */
function vueAccueil() {
  const p = S.profil;
  const prof = profilDe(p);
  const genre = prochainGenre(p);
  const plan = construireSeance(p, genre, S.checkin);
  const c = constance(p);
  const alertes = alertesDouleur(p);
  const jour = jourDe(p, auj());
  const nut = bilanNutrition(p, auj());
  const tend = tendancePoids(p);
  const faitAuj = seancesDe(p).some((s) => s.date === auj() && estPrincipale(s));
  const matinAuj = seancesDe(p).some((s) => s.date === auj() && s.genre === 'Matin');
  const eauPct = Math.min(100, Math.round((jour.eau / nut.b.eau) * 100));
  const dernMesure = mesuresDe(p).filter((m) => m.poids).pop();

  return `
  <div class="hello"><div class="muted">${esc(dateLongue())} · semaine ${semaineNo(p)}</div><h1>Salut ${esc(prof.nom)}</h1></div>
  ${alertes.map((a) => `<div class="alerte rouge"><b>Douleur aux ${esc(a.zone.toLowerCase())} signalée ${a.n} fois en 3 semaines.</b> Allège les exercices qui sollicitent cette zone, fais la routine mobilité et consulte si ça persiste.</div>`).join('')}
  ${enDecharge(p) ? `<div class="alerte orange"><b>Semaine de décharge.</b> Le volume est réduit automatiquement : c'est pendant la récupération que le corps se renforce.</div>` : ''}

  <div class="card">
    <div class="row entre"><div><div class="label">${matinAuj ? 'Matin fait ✔' : 'Séance du matin'}</div><b>Cardio + abdos + étirements</b></div></div>
    <button class="btn ${matinAuj ? '' : 'primaire'}" data-a="matin-choix">${matinAuj ? 'Refaire une séance du matin' : 'Lancer la séance du matin'}</button>
  </div>

  <div class="card hero">
    <div class="label">${faitAuj ? 'Séance du jour faite ✔' : 'Séance du jour'}</div>
    <h2>${esc(genre)}</h2>
    <div class="muted">${plan.exos.map((e) => esc(e.nom)).join(' · ')}</div>
    <button class="btn primaire xl" data-a="vue" data-v="seance">${faitAuj ? 'Voir les séances' : 'Préparer la séance'}</button>
    <div class="row2"><button class="btn" data-a="mission-choix">Mode mission</button><button class="btn" data-a="mobilite">Mobilité 8 min</button></div>
  </div>

  <div class="card"><div class="row">
    ${anneau(c.score)}
    <div><div class="label">Score de constance (28 jours)</div>
      <div><b>${nf(c.fait, 1)}</b> séances sur ${c.prevu} prévues</div>
      <div class="muted">${c.semaines} semaine(s) active(s) d'affilée</div></div>
  </div></div>

  <div class="card">
    <div class="label">Compléments et eau</div>
    <button class="btn ${jour.creatine ? '' : 'primaire'}" data-a="creatine">${jour.creatine ? '✔ Créatine prise (3–5 g)' : 'Prendre la créatine (3–5 g)'}</button>
    <div class="row2">
      <button class="btn ${jour.omega3 ? '' : 'primaire'}" data-a="complement" data-c="omega3">${jour.omega3 ? '✔ Oméga-3' : 'Oméga-3'}<small class="sous">pendant un repas</small></button>
      <button class="btn ${jour.magnesium ? '' : 'primaire'}" data-a="complement" data-c="magnesium">${jour.magnesium ? '✔ Magnésium' : 'Magnésium'}<small class="sous">le soir</small></button>
    </div>
    <p class="muted" style="font-size:12px;margin-bottom:0">Doses : suis l'étiquette de tes produits.</p>
    <div class="row entre" style="margin-top:14px"><b>Eau</b><span>${nf(jour.eau / 1000, 2)} L / ${nf(nut.b.eau / 1000, 1)} L</span></div>
    <div class="barre bleu"><i style="width:${eauPct}%"></i></div>
    <div class="row3"><button class="btn petit" data-a="eau" data-ml="-250">−25 cl</button><button class="btn petit" data-a="eau" data-ml="250">+25 cl</button><button class="btn petit" data-a="eau" data-ml="500">+50 cl</button></div>
    <div class="sep"></div>
    <div class="row entre"><b>Shakers protéinés</b><span>${jour.shakers} pris</span></div>
    <div class="muted">${nut.repas.length ? `Conseil du jour : <b>${nut.reco}</b> shaker(s) (~25 g chacun). Protéines : ${nut.prot} / ${nut.b.prot} g.` : 'Saisis tes repas dans Cantine pour savoir combien en prendre.'}</div>
    <div class="row2"><button class="btn petit" data-a="shaker" data-d="-1">−1</button><button class="btn petit" data-a="shaker" data-d="1">+1 shaker</button></div>
  </div>

  <div class="card">
    <div class="label">Poids</div>
    <div class="row entre"><span class="gros">${tend ? nf(tend.moy, 1) : nf(dernMesure ? dernMesure.poids : prof.poidsDepart, 1)} kg</span>
      <span class="muted">${tend && tend.parSemaine != null ? `${tend.parSemaine > 0 ? '+' : ''}${nf(tend.parSemaine, 2)} kg/sem.` : 'moyenne 7 j'}</span></div>
    <p class="muted">${esc(conseilTendance(p, tend))}</p>
    <div class="row" style="margin-top:8px"><input id="poids-rapide" type="number" inputmode="decimal" step="0.1" placeholder="Poids du matin (kg)"><button class="btn petit" data-a="poids-rapide">OK</button></div>
  </div>`;
}

/* ----- Séance ----- */
/* ---------- Mes séances : préparer (modèle) ou noter après coup (journal) ---------- */
function nomsExercicesConnus() {
  const n = new Set();
  FAMILLES.forEach((f) => f.paliers.forEach((pa) => n.add(pa[0])));
  BANQUE.forEach((b) => n.add(b[1]));
  Object.values(ACCESSOIRES).forEach((a) => n.add(a.nom));
  [...ABDOS_DEBUTANT, ...ABDOS_AVANCE].forEach((a) => n.add(a));
  Object.values(MACHINES).forEach((m) => n.add(m.nom));
  ['Burpees', 'Mountain climbers', 'Corde à sauter', 'Assault bike', 'Kettlebell swing', 'Pompes', 'Tractions', 'Dips'].forEach((x) => n.add(x));
  store.liste('modele').forEach((m) => (m.exos || []).forEach((e) => n.add(e.nom)));
  return [...n].sort((a, b) => a.localeCompare(b, 'fr'));
}
function exoVide(nom) {
  const b = BANQUE.find((x) => x[1] === nom);
  if (b) return { nom, s: b[3], cible: b[5], u: b[9] || 'r', repos: b[6], kg: '', series: [], charges: [] };
  for (const f of FAMILLES) { const pa = f.paliers.find((x) => x[0] === nom); if (pa) return { nom, s: pa[1], cible: pa[2], u: pa[3], repos: f.repos, kg: '', series: [], charges: [] }; }
  const machine = Object.values(MACHINES).find((m) => m.nom === nom);
  if (machine) return { nom, s: 1, cible: 900, u: 's', repos: 60, kg: '', series: [], charges: [] };
  return { nom, s: 3, cible: 10, u: 'r', repos: 90, kg: '', series: [], charges: [] };
}
function htmlMesSeances() {
  const modeles = store.liste('modele', S.profil).sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr'));
  return `<div class="card">
    <div class="label">Mes séances</div>
    ${modeles.length ? `<ul class="liste">${modeles.map((m) => `<li><div><b>${esc(m.nom)}</b><div class="muted">${(m.exos || []).length} exercices · ${esc((m.exos || []).map((e) => e.nom).slice(0, 3).join(', '))}${(m.exos || []).length > 3 ? '…' : ''}</div></div>
      <div class="col-ic"><button class="btn petit primaire" data-a="ed-lancer" data-id="${m.id}">▶</button><button class="x" data-a="ed-modele" data-id="${m.id}" aria-label="Modifier">✎</button></div></li>`).join('')}</ul>`
      : '<p class="muted" style="margin-top:0">Prépare tes propres séances, avec tes exercices, tes séries et tes charges, puis lance-les avec le minuteur et la voix.</p>'}
    <div class="row2"><button class="btn" data-a="ed-nouveau-modele">＋ Créer une séance</button><button class="btn" data-a="ed-nouveau-journal">✎ Noter une séance faite</button></div>
  </div>`;
}
function ouvrirEditeur(mode, src) {
  const base = { mode, id: src ? src.id : null, nom: src ? (src.nom || src.genre || '') : '', date: src && src.date ? src.date : auj(),
    heure: src && src.heure ? src.heure : new Date().toTimeString().slice(0, 5), duree: src && src.duree_min ? src.duree_min : 60,
    ressenti: src && src.ressenti ? src.ressenti : 'Bien', exos: [] };
  if (src && src.exos) {
    base.exos = src.exos.map((e) => ({ nom: e.nom, s: e.s || (e.series ? e.series.length : 3), cible: e.cible || 10, u: e.u || 'r', repos: e.repos || 90,
      kg: e.kg != null ? e.kg : '', series: (e.series || []).slice(), charges: (e.charges || []).slice() }));
  }
  if (mode === 'journal') base.exos.forEach((e) => { while (e.series.length < e.s) e.series.push(''); });
  S.editeur = base;
  rendreOverlay();
}
// Relit le formulaire affiché dans l'état de l'éditeur
function lireEditeur() {
  const E = S.editeur;
  if (!E) return;
  const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : null; };
  const n = (id) => { const x = v(id); if (x == null || x === '') return ''; const f = +x.replace(',', '.'); return isFinite(f) ? f : ''; };
  if (v('ed-nom') != null) E.nom = v('ed-nom');
  if (v('ed-date')) E.date = v('ed-date');
  if (v('ed-heure')) E.heure = v('ed-heure');
  if (n('ed-duree') !== '') E.duree = n('ed-duree');
  E.exos.forEach((e, i) => {
    if (v(`ed-${i}-u`)) e.u = v(`ed-${i}-u`);
    if (E.mode === 'modele') {
      if (n(`ed-${i}-s`) !== '') e.s = Math.max(1, Math.round(n(`ed-${i}-s`)));
      if (n(`ed-${i}-c`) !== '') e.cible = Math.max(1, Math.round(n(`ed-${i}-c`)));
      if (n(`ed-${i}-r`) !== '') e.repos = Math.max(0, Math.round(n(`ed-${i}-r`)));
      e.kg = n(`ed-${i}-kg`);
    } else {
      e.series = e.series.map((_, k) => n(`ed-${i}-r${k}`));
      e.charges = e.series.map((_, k) => n(`ed-${i}-k${k}`));
    }
  });
}
function htmlEditeur() {
  const E = S.editeur;
  const journal = E.mode === 'journal';
  const noms = nomsExercicesConnus();
  const exoHtml = (e, i) => `<div class="ed-exo">
    <div class="row entre"><b>${i + 1}. ${esc(e.nom)}</b>
      <div class="col-ic"><button class="x" data-a="ed-monter" data-i="${i}" aria-label="Monter">↑</button><button class="x" data-a="ed-retirer" data-i="${i}" aria-label="Retirer">×</button></div></div>
    <div class="chips" style="margin:6px 0">
      <button class="chip ${e.u === 'r' ? 'actif' : ''}" data-a="ed-unite" data-i="${i}" data-u="r">Répétitions</button>
      <button class="chip ${e.u === 's' ? 'actif' : ''}" data-a="ed-unite" data-i="${i}" data-u="s">Secondes</button></div>
    ${journal ? `<div class="ed-series">${e.series.map((r, k) => `<div class="ed-serie"><span class="muted">S${k + 1}</span>
        <input id="ed-${i}-r${k}" type="number" inputmode="numeric" placeholder="${e.u === 's' ? 'sec' : 'reps'}" value="${r === '' || r == null ? '' : r}">
        <input id="ed-${i}-k${k}" type="number" inputmode="decimal" step="0.5" placeholder="kg" value="${e.charges[k] === '' || e.charges[k] == null || e.charges[k] === 0 ? '' : e.charges[k]}"></div>`).join('')}</div>
      <button class="btn petit" data-a="ed-serie" data-i="${i}">＋ Série</button>`
    : `<div class="grille4">
        <div><label class="champ">Séries</label><input id="ed-${i}-s" type="number" inputmode="numeric" value="${e.s}"></div>
        <div><label class="champ">${e.u === 's' ? 'Secondes' : 'Reps'}</label><input id="ed-${i}-c" type="number" inputmode="numeric" value="${e.cible}"></div>
        <div><label class="champ">Charge kg</label><input id="ed-${i}-kg" type="number" inputmode="decimal" step="0.5" placeholder="—" value="${e.kg === '' || e.kg == null ? '' : e.kg}"></div>
        <div><label class="champ">Repos s</label><input id="ed-${i}-r" type="number" inputmode="numeric" value="${e.repos}"></div>
      </div>`}
  </div>`;
  return `<div class="run-top"><button class="btn-ic" data-a="ed-fermer">✕</button><div>${journal ? (E.id ? 'Modifier la séance' : 'Noter une séance faite') : (E.id ? 'Modifier ma séance' : 'Créer ma séance')}</div><span style="width:48px"></span></div>
  <div style="padding:12px 0 8px">
    <label class="champ">Nom de la séance</label><input id="ed-nom" placeholder="${journal ? 'Ex : Pecs-dos salle' : 'Ex : Push lourd'}" value="${esc(E.nom)}">
    ${journal ? `<div class="grille3">
      <div><label class="champ">Date</label><input id="ed-date" type="date" value="${E.date}"></div>
      <div><label class="champ">Heure</label><input id="ed-heure" type="time" value="${E.heure}"></div>
      <div><label class="champ">Durée (min)</label><input id="ed-duree" type="number" inputmode="numeric" value="${E.duree}"></div></div>` : ''}
    <div class="label" style="margin-top:16px">Exercices</div>
    ${E.exos.map(exoHtml).join('') || '<p class="muted">Ajoute ton premier exercice ci-dessous.</p>'}
    <label class="champ">Ajouter un exercice (choisis ou écris le tien)</label>
    <div class="row"><input id="ed-ajout" list="ed-liste" placeholder="Ex : Développé couché à la barre"><button class="btn petit primaire" data-a="ed-ajouter">＋</button></div>
    <datalist id="ed-liste">${noms.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    ${journal ? `<div class="label" style="margin-top:16px">Ressenti</div>
      <div class="chips">${['Facile', 'Bien', 'Dur', 'Très dur'].map((z) => `<button class="chip ${E.ressenti === z ? 'actif' : ''}" data-a="ed-ressenti" data-z="${z}">${z}</button>`).join('')}</div>` : ''}
  </div>
  <button class="btn primaire xl" data-a="ed-sauver">${journal ? 'Enregistrer dans mon historique' : 'Enregistrer ma séance'}</button>
  ${!journal ? '<button class="btn" data-a="ed-sauver-lancer">Enregistrer et lancer maintenant</button>' : ''}
  ${E.id ? `<button class="btn danger" data-a="ed-supprimer">Supprimer</button>` : ''}`;
}
async function sauverEditeur() {
  lireEditeur();
  const E = S.editeur;
  if (!E.exos.length) { toast('Ajoute au moins un exercice'); return null; }
  if (E.mode === 'modele') {
    const it = (E.id && store.get(E.id)) || { type: 'modele', profil: S.profil };
    it.nom = E.nom || 'Ma séance';
    it.exos = E.exos.map((e) => ({ nom: e.nom, s: e.s, cible: e.cible, u: e.u, repos: e.repos, kg: e.kg === '' ? null : e.kg }));
    await store.sauver(it);
    toast('Séance enregistrée');
    return it;
  }
  const it = (E.id && store.get(E.id)) || { type: 'seance', profil: S.profil, douleur: 'Aucune', manuel: true };
  const exos = E.exos.map((e) => {
    const series = [], charges = [];
    e.series.forEach((r, k) => { if (r !== '' && r != null) { series.push(r); charges.push(e.charges[k] === '' || e.charges[k] == null ? 0 : e.charges[k]); } });
    const o = { nom: e.nom, s: series.length, cible: e.cible, u: e.u, series };
    if (charges.some((c) => c > 0)) o.charges = charges;
    return o;
  }).filter((e) => e.series.length);
  if (!exos.length) { toast('Remplis au moins une série'); return null; }
  Object.assign(it, { genre: E.nom || 'Séance libre', date: E.date || auj(), heure: E.heure, duree_min: E.duree || null, ressenti: E.ressenti, exos });
  const debut = new Date(`${it.date}T${it.heure || '12:00'}:00`).getTime();
  it.debut_ms = debut; it.fin_ms = debut + (it.duree_min || 60) * 60000;
  await store.sauver(it);
  toast('Séance ajoutée à ton historique');
  return it;
}
function lancerModele(m) {
  const exos = (m.exos || []).map((e) => {
    const charge = e.kg != null && e.kg !== '';
    const c = charge ? conseilCharge(S.profil, e.nom, e.cible, 2.5) : null;
    return { cle: 'perso:' + e.nom, fam: null, palier: null, nom: e.nom, s: e.s, min: e.u === 's' ? e.cible : Math.max(1, Math.round(e.cible * 0.75)), cible: e.cible,
      u: e.u, repos: e.repos, note: '', charge, inc: 2.5,
      chargeDepart: charge ? (c && c.charge ? Math.max(c.charge, 0) : e.kg) : 0, chargeMsg: charge ? (c && c.charge ? c.msg : `Charge prévue : ${nf(e.kg, 1)} kg`) : '' };
  });
  if (!exos.length) return toast('Cette séance est vide');
  demarrerSeance({ genre: m.nom || 'Ma séance', exos, ajust: { delta: 0, msg: '' }, decharge: false });
}

function htmlCiblee() {
  const C = S.ciblee;
  const sess = C.groupes.length ? construireCiblee(S.profil, C.groupes, C.finisher, S.checkin) : null;
  const dispo = new Set(materielDispo());
  return `<div class="card">
    <div class="label">Séance ciblée (muscles + matériel)</div>
    <p class="muted" style="margin-top:0">Choisis un ou plusieurs groupes. L'appli compose la séance avec ton matériel et te propose la charge à utiliser.</p>
    <div class="chips">${Object.entries(GROUPES).map(([k, v]) => `<button class="chip ${C.groupes.includes(k) ? 'actif' : ''}" data-a="cib-groupe" data-g="${k}">${v}</button>`).join('')}</div>
    <div class="muted" style="margin-top:12px">Finisher cardio</div>
    <div class="chips">${[['', 'Aucun'], ...Object.entries(FINISHERS).filter(([, f]) => dispo.has(f.mat)).map(([k, f]) => [k, f.nom.replace('Finisher : ', '')])].map(([k, v]) => `<button class="chip ${C.finisher === k ? 'actif' : ''}" data-a="cib-fin" data-f="${k}">${esc(v)}</button>`).join('')}</div>
    ${sess ? `<ul class="liste" style="margin-top:12px">${sess.exos.map((e) => `<li><div><b>${esc(e.nom)}</b>${e.charge ? `<div class="muted">${e.chargeDepart ? 'Charge proposée : ' + nf(e.chargeDepart, 1) + ' kg' : 'Charge à choisir'}</div>` : e.note ? `<div class="muted">${esc(e.note)}</div>` : ''}</div><span class="muted" style="white-space:nowrap">${e.s} × ${e.min === e.cible ? e.cible : e.min + '–' + e.cible} ${unite(e.u)}</span></li>`).join('')}</ul>
    ${sess.exos.length ? `<button class="btn primaire xl" data-a="cib-go">Commencer la séance ciblée</button>` : '<p class="muted">Aucun exercice possible avec ton matériel : vérifie « Mon matériel » dans Plus.</p>'}` : ''}
  </div>`;
}

function vueSeance() {
  const p = S.profil;
  const genre = S.genreChoisi || prochainGenre(p);
  const sess = construireSeance(p, genre, S.checkin);
  const hist = seancesDe(p).slice(-6).reverse();
  return `
  <div class="card">
    <div class="label">Type de séance</div>
    <div class="chips">${genresPour(p).map((g) => `<button class="chip ${g === genre ? 'actif' : ''}" data-a="genre" data-g="${g}">${g}</button>`).join('')}</div>
  </div>
  <div class="card">
    <div class="label">Comment tu te sens ?</div>
    <b>Sommeil</b>${echelle('sommeil', S.checkin.sommeil, 'très mauvais', 'excellent')}
    <b>Courbatures</b>${echelle('courb', S.checkin.courb, 'aucune', 'très fortes')}
    <b>Énergie</b>${echelle('energie', S.checkin.energie, 'à plat', 'au top')}
    <div class="alerte ${sess.ajust.delta < 0 ? 'orange' : sess.ajust.delta > 0 ? 'vert' : 'info'}">${esc(sess.ajust.msg)}</div>
  </div>
  <div class="card">
    <div class="label">Au programme</div>
    <ul class="liste">${sess.exos.map((e) => `<li><div><b>${esc(e.nom)}</b>${e.note ? `<div class="muted">${esc(e.note)}</div>` : ''}</div><span class="muted" style="white-space:nowrap">${e.s} × ${e.min}–${e.cible} ${unite(e.u)}</span></li>`).join('')}</ul>
    <button class="btn primaire xl" data-a="demarrer">Commencer</button>
    <button class="btn" data-a="matin-choix">Séance du matin (cardio, abdos, étirements)</button>
    <div class="row2"><button class="btn" data-a="mission-choix">Mode mission</button><button class="btn" data-a="mobilite">Mobilité</button></div>
  </div>
  ${htmlMesSeances()}
  ${htmlCiblee()}
  <div class="card">
    <div class="label">Dernières séances</div>
    ${hist.length ? `<ul class="liste">${hist.map((s) => `<li><div><b>${esc(s.genre)}</b> <span class="muted">${fmtDate(s.date)}</span>
      <div class="muted">${s.duree_min ? s.duree_min + ' min · ' : ''}${cardiosDe(s).length || s.abdosTours ? [...cardiosDe(s).map((c) => esc(MACHINES[c.machine].nom) + ' ' + c.minutes + ' min' + (c.distance ? ' (' + nf(c.distance, 2) + ' km)' : '') + (c.kcal ? ' ' + c.kcal + ' kcal' : '')), s.abdosTours ? 'abdos ×' + s.abdosTours : ''].filter(Boolean).join(' + ') : volumeSeance(s) + ' reps'}${s.douleur && s.douleur !== 'Aucune' ? ' · douleur ' + esc(s.douleur.toLowerCase()) : ''}</div>
      ${htmlGarmin(s)}</div>
      <div class="col-ic"><button class="x" data-a="ed-modifier" data-id="${s.id}" aria-label="Modifier">✎</button><button class="x" data-a="suppr" data-id="${s.id}" aria-label="Supprimer">×</button></div></li>`).join('')}</ul>` : '<p class="muted">Aucune séance pour l’instant. La première est la plus importante.</p>'}
  </div>`;
}

/* ----- Progrès ----- */
function vueProgres() {
  const p = S.profil;
  const niv = niveaux(p);
  const prof = profilDe(p);
  const mes = mesuresDe(p);
  const metriques = { poids: 'Poids', ventre: 'Ventre', poitrine: 'Poitrine', bras: 'Bras', cuisse: 'Cuisse' };
  const arbre = FAMILLES.map((f) => {
    const n = niv[f.id];
    const dispo = familleDispo(f.id, niv);
    const pct = Math.round((n / (f.paliers.length - 1)) * 100);
    const [nom, s, cible, u] = f.paliers[n];
    return `<div class="card">
      <div class="row entre"><h3>${esc(f.nom)}</h3><span class="muted">${n + 1}/${f.paliers.length}</span></div>
      ${dispo ? `<div><b>${esc(nom)}</b> <span class="muted">· objectif ${s} × ${cible} ${unite(u)}</span></div>`
        : `<div class="muted">Se débloque au palier « ${esc(FAM[f.prerequis.fam].paliers[f.prerequis.niveau][0])} » des ${esc(FAM[f.prerequis.fam].nom.toLowerCase())}.</div>`}
      <div class="barre"><i style="width:${pct}%"></i></div>
      <details><summary>Voir tous les paliers</summary>
        ${f.paliers.map((pa, i) => `<div class="palier ${i < n ? 'fait' : i === n ? 'cours' : 'bloque'}"><span class="pt">${i < n ? '✓' : i + 1}</span><span>${esc(pa[0])}</span><span class="obj">${pa[1]}×${pa[2]} ${unite(pa[3])}</span></div>`).join('')}
        <div class="row2"><button class="btn petit" data-a="niv" data-f="${f.id}" data-d="-1">◀ Palier précédent</button><button class="btn petit" data-a="niv" data-f="${f.id}" data-d="1">Palier suivant ▶</button></div>
      </details>
    </div>`;
  }).join('');
  const der = mes[mes.length - 1] || {};
  return `
  <div class="card">
    <div class="label">Mesures</div>
    <div class="chips">${Object.entries(metriques).map(([k, v]) => `<button class="chip ${S.metrique === k ? 'actif' : ''}" data-a="metrique" data-m="${k}">${v}</button>`).join('')}</div>
    <canvas class="graph" id="graph"></canvas>
    <div class="legende"><span><i style="background:var(--doux)"></i>mesures</span><span><i style="background:var(--accent)"></i>moyenne 7 jours</span>${S.metrique === 'poids' ? '<span><i style="background:rgba(198,244,50,.5)"></i>cible</span>' : ''}</div>
    <details><summary>Ajouter une mesure</summary>
      <label class="champ">Date</label><input id="m-date" type="date" value="${auj()}">
      <div class="grille2">
        <div><label class="champ">Poids (kg)</label><input id="m-poids" type="number" inputmode="decimal" step="0.1" placeholder="${der.poids || prof.poidsDepart}"></div>
        <div><label class="champ">Ventre, au nombril (cm)</label><input id="m-ventre" type="number" inputmode="decimal" step="0.5" placeholder="${der.ventre || ''}"></div>
        <div><label class="champ">Poitrine (cm)</label><input id="m-poitrine" type="number" inputmode="decimal" step="0.5" placeholder="${der.poitrine || ''}"></div>
        <div><label class="champ">Bras contracté (cm)</label><input id="m-bras" type="number" inputmode="decimal" step="0.5" placeholder="${der.bras || ''}"></div>
        <div><label class="champ">Cuisse (cm)</label><input id="m-cuisse" type="number" inputmode="decimal" step="0.5" placeholder="${der.cuisse || ''}"></div>
      </div>
      <button class="btn primaire" data-a="mesure">Enregistrer la mesure</button>
    </details>
    <details><summary>Historique</summary>
      <ul class="liste">${mes.slice(-15).reverse().map((m) => `<li><div><b>${fmtDate(m.date)}</b> <span class="muted">${[m.poids && m.poids + ' kg', m.ventre && 'ventre ' + m.ventre, m.poitrine && 'poitrine ' + m.poitrine, m.bras && 'bras ' + m.bras, m.cuisse && 'cuisse ' + m.cuisse].filter(Boolean).join(' · ')}</span></div><button class="x" data-a="suppr" data-id="${m.id}">×</button></li>`).join('') || '<li class="muted">Rien pour l’instant.</li>'}</ul>
    </details>
  </div>
  <div class="label" style="margin-top:18px">Arbre de compétences</div>
  <p class="muted" style="margin-top:0">Un palier se valide quand toutes les séries atteignent l'objectif. Le suivant se débloque automatiquement.</p>
  ${arbre}`;
}

function dessinerGraph() {
  const cv = $('#graph');
  if (!cv) return;
  const p = S.profil;
  const k = S.metrique;
  const mes = mesuresDe(p).filter((m) => m[k] != null && m[k] !== '');
  const brut = mes.map((m) => ({ x: enMs(m.date), y: +m[k] }));
  const moy = moyenne7(mes, k).map((m) => ({ x: enMs(m.date), y: m.v }));
  dessinerCourbe(cv, [
    { pts: brut, couleur: 'rgba(138,151,166,.8)', epais: 1.5, points: true },
    { pts: moy, couleur: '#c6f432', epais: 3 },
  ], { cible: k === 'poids' ? profilDe(p).poidsCible : null });
}
function dessinerCourbe(canvas, series, opt = {}) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
  const pts = series.flatMap((s) => s.pts);
  g.font = '12px system-ui'; g.fillStyle = '#8a97a6';
  if (!pts.length) { g.textAlign = 'center'; g.fillText('Ajoute une mesure pour voir ta courbe', w / 2, h / 2); return; }
  let x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x));
  if (x0 === x1) { x0 -= 3 * 86400000; x1 += 3 * 86400000; }
  let y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y));
  if (opt.cible != null) { y0 = Math.min(y0, opt.cible); y1 = Math.max(y1, opt.cible); }
  const pad = (y1 - y0) * 0.15 || 1; y0 -= pad; y1 += pad;
  const L = 40, R = 10, T = 10, B = 22;
  const X = (x) => L + ((x - x0) / (x1 - x0)) * (w - L - R);
  const Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (h - T - B);
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let k = 0; k <= 3; k++) {
    const v = y0 + ((y1 - y0) * k) / 3, yy = Y(v);
    g.beginPath(); g.moveTo(L, yy); g.lineTo(w - R, yy); g.stroke();
    g.fillText(nf(v, 1), L - 6, yy);
  }
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillText(fmtDate(dateLocale(new Date(x0))), L, h - 5);
  g.textAlign = 'right'; g.fillText(fmtDate(dateLocale(new Date(x1))), w - R, h - 5);
  if (opt.cible != null) {
    g.setLineDash([5, 5]); g.strokeStyle = 'rgba(198,244,50,.5)';
    g.beginPath(); g.moveTo(L, Y(opt.cible)); g.lineTo(w - R, Y(opt.cible)); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(198,244,50,.85)'; g.textAlign = 'left'; g.fillText('cible ' + nf(opt.cible, 1), L + 4, Y(opt.cible) - 5);
  }
  for (const s of series) {
    if (!s.pts.length) continue;
    g.strokeStyle = s.couleur; g.lineWidth = s.epais || 2; g.lineJoin = 'round';
    g.beginPath(); s.pts.forEach((q, i) => (i ? g.lineTo(X(q.x), Y(q.y)) : g.moveTo(X(q.x), Y(q.y)))); g.stroke();
    if (s.points) { g.fillStyle = s.couleur; for (const q of s.pts) { g.beginPath(); g.arc(X(q.x), Y(q.y), 2.5, 0, 7); g.fill(); } }
  }
}

/* ----- Cantine ----- */
function vueCantine() {
  const p = S.profil;
  const prof = profilDe(p);
  const nut = bilanNutrition(p, auj());
  const C = S.cantine;
  const protPct = Math.min(100, Math.round((nut.prot / nut.b.prot) * 100));
  const kcalPct = Math.min(100, Math.round((nut.kcal / nut.b.kcal) * 100));
  let resultat = '';
  if (C.analyse && C.texte.trim()) {
    const a = analyserMenu(C.texte, prof, nut.jour.entrainement);
    const ligneItem = (x) => `<div class="plat"><span class="pastille ${x.v.v}"></span><div>
      <div class="nom">${esc(x.plat.nom)} <span class="muted" style="font-weight:400">· ${esc(CATEGORIES[x.plat.cat])}${x.plat.perso ? ' · perso' : ''}</span></div>
      <div class="portion">${esc(x.v.portion)}</div>${x.v.conseil ? `<div class="conseil">${esc(x.v.conseil)}</div>` : ''}</div></div>`;
    const blocInconnus = (o) => o.inconnus.map((t) => `<div class="inconnu"><b>« ${esc(t)} »</b> <span class="muted">non reconnu</span>
      <div class="grille2" style="margin-top:8px">
        <select data-inc-cat="${esc(t)}">${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
        <select data-inc-q="${esc(t)}"><option value="1">Bon choix</option><option value="2" selected>Moyen</option><option value="3">Gras / frit / sucré</option></select>
      </div><button class="btn petit" style="margin-top:8px;width:100%" data-a="classer" data-t="${esc(t)}">Classer et retenir ce plat</button></div>`).join('');
    resultat = `<div class="card">
      <div class="label">Analyse pour ${esc(prof.nom)} · ${nut.jour.entrainement ? 'jour d’entraînement' : 'jour de repos'}</div>
      ${a.groupes.map((g) => g.options.length === 1
        ? g.options[0].items.map(ligneItem).join('') + blocInconnus(g.options[0])
        : g.options.map((o, i) => `<div class="choix ${i === g.choix ? 'meilleur' : 'autre'}"><div class="tag">${i === g.choix ? '✔ Meilleur choix' : 'Autre choix'}</div>${o.items.map(ligneItem).join('')}${blocInconnus(o)}</div>`).join('')
      ).join('')}
      ${a.retenus.length ? `<div class="sep"></div><div class="row entre"><b>Ce repas</b><span>≈ ${a.prot} g protéines · ${a.kcal} kcal</span></div>` : ''}
      ${a.conseils.map((c) => `<div class="alerte info" style="margin-top:8px">${esc(c)}</div>`).join('')}
      ${a.retenus.length ? `<button class="btn primaire" data-a="sauver-repas">Enregistrer ce repas (${esc(C.moment.toLowerCase())})</button>` : ''}
    </div>`;
  }
  return `
  <div class="card">
    <div class="label">Bilan du jour · ${esc(prof.nom)}</div>
    <div class="row entre"><b>Protéines</b><span>${nut.prot} / ${nut.b.prot} g</span></div>
    <div class="barre"><i style="width:${protPct}%"></i></div>
    <div class="row entre"><b>Calories estimées</b><span>${nut.kcal} / ${nut.b.kcal} kcal</span></div>
    <div class="barre bleu"><i style="width:${kcalPct}%"></i></div>
    ${nut.repas.length ? `<div class="alerte ${nut.reco ? 'orange' : 'vert'}" style="margin-top:10px">${nut.reco ? `Il manque environ ${nut.manque} g de protéines${nut.pdj ? ' (petit-déj non saisi compté 20 g)' : ''} : prends <b>${nut.reco} shaker(s)</b>, de préférence après la séance ou au goûter.` : 'Protéines couvertes : pas besoin de shaker aujourd’hui.'}</div>` : ''}
    <ul class="liste">${nut.repas.map((r) => `<li><div><b>${esc(r.moment)}</b><div class="muted">${esc(r.texte.slice(0, 70))}</div></div><span class="muted">${Math.round(r.prot)} g</span><button class="x" data-a="suppr" data-id="${r.id}">×</button></li>`).join('')}</ul>
  </div>
  <div class="card">
    <div class="label">Menu du jour</div>
    <div class="chips">${MOMENTS.map((m) => `<button class="chip ${C.moment === m ? 'actif' : ''}" data-a="moment" data-m="${m}">${m}</button>`).join('')}</div>
    <div class="chips" style="margin-top:8px">
      <button class="chip ${nut.jour.entrainement ? 'actif' : ''}" data-a="type-jour" data-e="1">Jour d'entraînement</button>
      <button class="chip ${!nut.jour.entrainement ? 'actif' : ''}" data-a="type-jour" data-e="0">Jour de repos</button>
    </div>
    ${window.CaliAndroid && window.CaliAndroid.photoMenu ? `<div class="row2"><button class="btn primaire" data-a="photo-menu" data-s="camera">📷 Photo du menu</button><button class="btn" data-a="photo-menu" data-s="galerie">🖼 Depuis la galerie</button></div>
    <p class="muted" style="font-size:12px">Lecture faite sur le téléphone, sans Internet. Prends le menu bien à plat, en entier et bien éclairé.</p>` : ''}
    <label class="champ">Écris ou dicte le menu (sépare par des virgules, « ou » pour les choix)</label>
    <textarea id="menu" placeholder="Ex : carottes râpées, sauté de porc ou colin, frites ou haricots verts, yaourt ou tarte aux pommes">${esc(C.texte)}</textarea>
    <button class="btn primaire xl" data-a="analyser">Analyser le menu</button>
  </div>
  ${resultat}
  <p class="muted" style="font-size:13px">Quantités repères : 1 paume = une portion de viande/poisson de la taille de ta paume ; 1 poing = une portion de féculents ou légumes de la taille de ton poing.</p>`;
}

/* ----- Plus : profils, duo, données, synchro ----- */
function vuePlus() {
  const p = S.profil;
  const prof = profilDe(p);
  const conf = Sync.conf();
  const duo = ['A', 'B'].map((x) => ({ x, prof: profilDe(x), c: constance(x), pr: progressionSemaine(x), niv: somme(Object.values(niveaux(x))) }));
  const avecDonnees = duo.filter((d) => d.pr.aDesDonnees);
  let gagnant = null;
  if (avecDonnees.length === 2) gagnant = duo[0].pr.pct === duo[1].pr.pct ? null : duo[0].pr.pct > duo[1].pr.pct ? 'A' : 'B';
  const autre = duo.find((d) => !d.pr.aDesDonnees);
  const cl = (x) => (gagnant === x ? 'gagnant' : '');
  return `
  <div class="card">
    <div class="label">Défi duo de la semaine</div>
    <p>Progresser en volume (répétitions) par rapport à la même période la semaine dernière. Le plus fort pourcentage gagne : le débutant peut battre l'expert.</p>
    <table class="duo"><thead><tr><th></th>${duo.map((d) => `<th class="${cl(d.x)}">${esc(d.prof.nom)}${gagnant === d.x ? ' 🏆' : ''}</th>`).join('')}</tr></thead><tbody>
      <tr><td>Progression</td>${duo.map((d) => `<td class="${cl(d.x)}">${d.pr.pct > 0 ? '+' : ''}${d.pr.pct} %</td>`).join('')}</tr>
      <tr><td>Reps cette semaine</td>${duo.map((d) => `<td>${d.pr.cette}</td>`).join('')}</tr>
      <tr><td>Constance</td>${duo.map((d) => `<td>${d.c.score}</td>`).join('')}</tr>
      <tr><td>Semaines actives</td>${duo.map((d) => `<td>${d.c.semaines}</td>`).join('')}</tr>
      <tr><td>Paliers atteints</td>${duo.map((d) => `<td>${d.niv}</td>`).join('')}</tr>
    </tbody></table>
    ${autre ? `<div class="alerte info" style="margin-top:10px">Pas encore de séances de ${esc(autre.prof.nom)} sur ce téléphone : importez vos fichiers l'un chez l'autre ou synchronisez.</div>` : ''}
  </div>

  <div class="card">
    <div class="label">Profil : ${esc(prof.nom)}</div>
    <label class="champ">Prénom</label><input id="pf-nom" value="${esc(prof.nom)}">
    <div class="grille2">
      <div><label class="champ">Âge</label><input id="pf-age" type="number" inputmode="numeric" value="${prof.age}"></div>
      <div><label class="champ">Taille (cm)</label><input id="pf-taille" type="number" inputmode="numeric" value="${prof.taille}"></div>
      <div><label class="champ">Poids de départ (kg)</label><input id="pf-depart" type="number" inputmode="decimal" step="0.1" value="${prof.poidsDepart}"></div>
      <div><label class="champ">Poids cible (kg)</label><input id="pf-cible" type="number" inputmode="decimal" step="0.1" value="${prof.poidsCible}"></div>
    </div>
    <label class="champ">Objectif</label><select id="pf-objectif">${Object.entries(OBJECTIFS).map(([k, v]) => `<option value="${k}" ${prof.objectif === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <label class="champ">Programme</label><select id="pf-programme">
      <option value="fullbody" ${prof.programme === 'fullbody' ? 'selected' : ''}>Corps entier, 3 séances/semaine</option>
      <option value="split" ${prof.programme === 'split' ? 'selected' : ''}>Haut / Bas / Skills, 5–6 séances/semaine</option></select>
    <div class="grille2">
      <div><label class="champ">Séances par semaine</label><input id="pf-jours" type="number" inputmode="numeric" min="2" max="7" value="${prof.jours}"></div>
      <div><label class="champ">Début du programme</label><input id="pf-debut" type="date" value="${prof.debut}"></div>
    </div>
    <button class="btn primaire" data-a="sauver-profil">Enregistrer le profil</button>
    <p class="muted" style="font-size:13px">La date de début sert à placer la semaine de décharge (toutes les 6 semaines). Le profil actif reste mémorisé sur ce téléphone.</p>
  </div>

  <div class="card">
    <div class="label">Échanger les données sans Internet</div>
    <p class="muted">Envoie le fichier à ton binôme par Bluetooth, AirDrop, Partage à proximité ou messagerie. Il l'importe : l'appli fusionne, la version la plus récente de chaque élément gagne.</p>
    <button class="btn" data-a="exporter">Envoyer mes données (fichier)</button>
    <label class="btn" for="fichier-import">Importer un fichier reçu</label>
    <input id="fichier-import" type="file" accept=".txt,.json,text/plain,application/json" hidden>
  </div>

  <div class="card">
    <div class="label">Synchro Supabase (quand le réseau revient)</div>
    <p class="muted">Facultatif. Créez un seul compte pour vous deux. La synchro se lance seule quand le téléphone retrouve le réseau.</p>
    <label class="champ">URL du projet</label><input id="sb-url" placeholder="https://xxxx.supabase.co" value="${esc(conf.url || SB_DEFAUT.url)}">
    <label class="champ">Clé publique (anon key)</label><input id="sb-key" value="${esc(conf.key || SB_DEFAUT.key)}">
    <label class="champ">E-mail</label><input id="sb-email" type="email" value="${esc(conf.email || '')}">
    <label class="champ">Mot de passe</label><input id="sb-pass" type="password" placeholder="${conf.access ? '••••••• (connecté)' : ''}">
    <div class="row2"><button class="btn" data-a="sb-connexion">Se connecter</button><button class="btn primaire" data-a="sb-sync">Synchroniser</button></div>
    <p class="muted" style="font-size:13px">${conf.lastSync ? 'Dernière synchro : ' + new Date(conf.lastSync).toLocaleString('fr-FR') : conf.access ? 'Connecté, jamais synchronisé.' : 'Non connecté.'}</p>
    <details><summary>Script SQL à coller dans Supabase</summary><pre class="code">${esc(SQL_SUPABASE)}</pre>
      <button class="btn petit" data-a="copier-sql">Copier le script</button></details>
  </div>

  <div class="card">
    <div class="label">Mon matériel</div>
    <p class="muted" style="margin-top:0">Les séances ciblées n'utilisent que ce qui est coché.</p>
    <div class="chips">${Object.entries(MATERIEL).map(([k, v]) => `<button class="chip ${materielDispo().includes(k) ? 'actif' : ''}" data-a="materiel" data-m="${k}">${esc(v)}</button>`).join('')}</div>
  </div>

  <div class="card">
    <div class="label">Coach vocal</div>
    <p class="muted">Annonce chaque exercice, la moitié, le compte à rebours et la fin, avec des encouragements. Monte le volume média du téléphone.</p>
    <div class="row2"><button class="btn ${Voix.actif() ? 'primaire' : ''}" data-a="voix">${Voix.actif() ? '🔊 Voix activée' : '🔇 Voix coupée'}</button><button class="btn" data-a="voix-test">Tester</button></div>
    ${window.CaliAndroid ? '<p class="muted" style="font-size:13px">Pour une voix plus naturelle : Paramètres Android › Synthèse vocale › moteur Google, puis télécharge la voix française haute qualité.</p>' : ''}
  </div>
  ${Garmin.dispo() ? `<div class="card">
    <div class="label">Garmin</div>
    <p class="muted">Cali lit ta fréquence cardiaque et tes calories enregistrées par ta montre, via Health Connect. Une seule fois : dans Garmin Connect, Paramètres › Applications connectées › Health Connect, active le partage. Après chaque séance : lance aussi une activité « Musculation » ou « Cardio » sur la montre, synchronise, puis touche « Récupérer les données Garmin ».</p>
    <button class="btn" data-a="garmin-diag">🔎 Tester la connexion Garmin</button>
    ${htmlDiagGarmin()}
  </div>` : ''}
  ${window.CaliAndroid ? '' : `<div class="card">
    <div class="label">Rappels</div>
    <p class="muted">Rappel créatine à l’ouverture de l’appli après midi si elle n’est pas cochée.</p>
    <button class="btn" data-a="notifs">${typeof Notification !== 'undefined' && Notification.permission === 'granted' ? '✔ Notifications activées' : 'Activer les notifications'}</button>
  </div>`}
  <p class="muted" style="text-align:center;font-size:13px">Cali v2.5 · 100 % hors ligne · données stockées sur ce téléphone</p>`;
}

/* ----- Écrans plein écran : séance guidée, intervalles, fin ----- */
function rendreOverlay() {
  const ov = $('#overlay');
  if (S.run) { ov.hidden = false; ov.innerHTML = htmlRun(); return; }
  if (S.iv) { ov.hidden = false; ov.innerHTML = htmlIntervalles(); majIntervalles(); return; }
  if (S.fin) { ov.hidden = false; ov.innerHTML = htmlFin(); return; }
  if (S.choixMission) { ov.hidden = false; ov.innerHTML = htmlChoixMission(); return; }
  if (S.choixMatin) { ov.hidden = false; ov.innerHTML = htmlChoixMatin(); return; }
  if (S.editeur) { const y = ov.scrollTop; ov.hidden = false; ov.innerHTML = htmlEditeur(); ov.scrollTop = y; return; }
  ov.hidden = true; ov.innerHTML = '';
}

const RING_C = 2 * Math.PI * 100;
function htmlAnneauCompte(id, txt, phase = 'travail') {
  return `<div class="ring ${phase}"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="100" class="ring-bg"/>
    <circle cx="110" cy="110" r="100" class="ring-fg" id="${id}-ring" stroke-dasharray="${RING_C}" stroke-dashoffset="0"/></svg>
    <div class="compte" id="${id}">${txt}</div></div>`;
}
function majAnneau(id, frac) {
  const r = document.getElementById(id + '-ring');
  if (r) r.setAttribute('stroke-dashoffset', String(RING_C * (1 - Math.max(0, Math.min(1, frac)))));
}

function htmlChoixMission() {
  return `<div class="run-top"><button class="btn-ic" data-a="fermer-mission">✕</button><div>Mode mission</div><span style="width:48px"></span></div>
  <div class="run-corps">
    <h2 class="run-nom">Sans matériel, petit espace</h2>
    <p class="run-obj">Circuit chronométré adapté à ton niveau. Fonctionne sans réseau.</p>
    ${[15, 20, 25].map((m) => `<button class="btn xl ${m === 20 ? 'primaire' : ''}" data-a="mission" data-min="${m}">${m} minutes <small style="opacity:.7">(≈ ${Math.round(somme(genererMission(S.profil, m).map((e) => e.sec)) / 60)} min réelles)</small></button>`).join('')}
  </div>`;
}

function htmlChoixMatin() {
  const o = S.choixMatin;
  const etapes = genererMatin(S.profil, o);
  const total = Math.round(somme(etapes.map((e) => e.sec)) / 60);
  const chip = (k, v, txt) => `<button class="chip ${o[k] === v ? 'actif' : ''}" data-a="matin-opt" data-k="${k}" data-v="${v}">${txt}</button>`;
  const rang = (k) => o.cardios.findIndex((c) => c.machine === k);
  return `<div class="run-top"><button class="btn-ic" data-a="fermer-matin">✕</button><div>Séance du matin</div><span style="width:48px"></span></div>
  <div style="padding:14px 0">
    <div class="label">Machines (dans l'ordre où tu les touches)</div>
    <div class="chips">${Object.entries(MACHINES).map(([k, m]) => { const r = rang(k); return `<button class="chip ${r >= 0 ? 'actif' : ''}" data-a="matin-machine" data-m="${k}">${r >= 0 ? (r + 1) + '. ' : ''}${m.nom}</button>`; }).join('')}</div>
    ${o.cardios.map((c) => `<div class="machine-ligne"><b>${esc(MACHINES[c.machine].nom)}</b>
      <div class="chips">${[5, 10, 15, 20, 30, 45].map((m) => `<button class="chip ${c.minutes === m ? 'actif' : ''}" data-a="matin-duree" data-m="${c.machine}" data-v="${m}">${m} min</button>`).join('')}</div></div>`).join('')}
    ${o.cardios.length ? `<div class="label" style="margin-top:14px">Type de cardio</div>
    <div class="chips">${chip('mode', 'endurance', 'Endurance (brûle les graisses)')}${chip('mode', 'fractionne', 'Fractionné 30 s / 90 s')}</div>` : '<p class="muted">Aucune machine : la séance commence directement par les abdos.</p>'}

    <div class="label" style="margin-top:18px">Abdos</div>
    <div class="chips"><button class="chip ${o.abdos ? 'actif' : ''}" data-a="matin-bascule" data-k="abdos">${o.abdos ? 'Abdos : oui' : 'Abdos : non'}</button></div>
    ${o.abdos ? `<div class="muted" style="margin-top:10px">Nombre de tours (6 exercices par tour)</div>
    <div class="chips">${[1, 2, 3, 4, 5].map((t) => chip('tours', t, t + (t === 1 ? ' tour' : ' tours'))).join('')}</div>
    <div class="muted" style="margin-top:10px">Temps par exercice</div>
    <div class="chips">${[30, 40, 45].map((t) => chip('travail', t, t + ' s')).join('')}</div>` : ''}

    <div class="label" style="margin-top:18px">Pour finir</div>
    <div class="chips"><button class="chip ${o.etirements ? 'actif' : ''}" data-a="matin-bascule" data-k="etirements">Étirements (5 min)</button></div>
  </div>
  <button class="btn primaire xl" data-a="matin-go" ${etapes.length ? '' : 'disabled'}>C'est parti · ≈ ${total} min</button>`;
}

function htmlRun() {
  const r = S.run;
  const e = r.seance.exos[r.i];
  const faites = e.series.length;
  const chronoActif = r.chrono != null;
  return `
  <div class="run-top"><button class="btn-ic" data-a="run-quitter" aria-label="Quitter">✕</button>
    <div>${esc(r.seance.genre)} · ${r.i + 1}/${r.seance.exos.length}</div>
    <button class="btn-ic" data-a="run-passer" aria-label="Exercice suivant">⇥</button></div>
  <div class="run-corps">
    <div class="label">${e.fam ? `${esc(FAM[e.fam].nom)} · palier ${e.palier + 1}` : e.groupe ? esc(e.groupe) + (e.charge ? ' · avec charge' : '') : 'Complément'}</div>
    <h2 class="run-nom">${esc(e.nom)}</h2>
    <div class="run-obj">${e.s} séries × ${e.min}–${e.cible} ${unite(e.u)}</div>
    ${e.note ? `<div class="run-note">${esc(e.note)}</div>` : ''}
    ${htmlDemo(e.nom)}
    ${e.charge && e.chargeMsg ? `<div class="charge-msg">${esc(e.chargeMsg)}</div>` : ''}
    <div class="series">${Array.from({ length: e.s }, (_, k) => `<span class="serie ${k < faites ? 'faite' : k === faites ? 'cours' : ''}">${k < faites ? e.series[k] + (e.charges && e.charges[k] ? `<small>${nf(e.charges[k], 1)}kg</small>` : '') : 'S' + (k + 1)}</span>`).join('')}</div>
    <div class="stepper"><button data-a="run-pas" data-d="-1">−</button>
      <div class="val"><span id="run-val">${r.valeur}</span><small>${unite(e.u)}</small></div>
      <button data-a="run-pas" data-d="1">+</button></div>
    ${e.charge ? `<div class="stepper charge"><button data-a="run-charge" data-d="-1">−</button>
      <div class="val"><span id="run-charge">${nf(r.charge || 0, 1)}</span><small>kg</small></div>
      <button data-a="run-charge" data-d="1">+</button></div>` : ''}
    ${e.u === 's' ? `<button class="btn" data-a="run-chrono">${chronoActif ? '■ Arrêter le chrono' : '▶ Lancer le chrono'}</button>` : ''}
  </div>
  <button class="btn primaire xl" data-a="run-valider">Valider la série ${Math.min(faites + 1, e.s)}</button>`;
}

function demarrerSeance(sessImposee) {
  const p = S.profil;
  const sess = sessImposee || construireSeance(p, S.genreChoisi || prochainGenre(p), S.checkin);
  if (!sess.exos.length) return toast('Aucun exercice disponible');
  const e0 = sess.exos[0];
  Voix.dire(`C'est parti ! Premier exercice : ${e0.nom}. ${e0.s} séries de ${e0.min} à ${e0.cible} ${e0.u === 's' ? 'secondes' : 'répétitions'}.`);
  S.run = {
    debut: Date.now(), i: 0, chrono: null,
    seance: { type: 'seance', profil: p, date: auj(), heure: new Date().toTimeString().slice(0, 5), genre: sess.genre,
      checkin: { ...S.checkin }, ajustement: sess.ajust.delta, decharge: sess.decharge, groupes: sess.groupes,
      exos: sess.exos.map((e) => ({ ...e, series: [], charges: e.charge ? [] : undefined })) },
    valeur: sess.exos[0].cible, charge: sess.exos[0].chargeDepart || 0,
  };
  if (!S.run.seance.groupes) delete S.run.seance.groupes;
  garderEcran(true);
  rendreOverlay();
}
function runSuivant(annoncer = true) {
  const r = S.run;
  if (r.i < r.seance.exos.length - 1) {
    r.i++;
    r.valeur = r.seance.exos[r.i].cible;
    r.charge = r.seance.exos[r.i].chargeDepart || 0;
    const e = r.seance.exos[r.i];
    if (annoncer) Voix.dire(`${e.nom}. ${e.s} séries de ${e.min} à ${e.cible} ${e.u === 's' ? 'secondes' : 'répétitions'}.`);
    rendreOverlay();
  } else terminerRun();
}
function terminerRun() {
  const r = S.run;
  S.run = null;
  stopChrono(r);
  arreterTimer();
  Voix.dire('Séance terminée. Énorme travail, bravo !');
  S.fin = { seance: r.seance, debutMs: r.debut, finMs: Date.now(), duree: Math.max(1, Math.round((Date.now() - r.debut) / 60000)), douleur: 'Aucune', ressenti: 'Bien', enregistre: false };
  rendreOverlay();
}
function stopChrono(r) { if (r && r.chronoInt) { clearInterval(r.chronoInt); r.chronoInt = null; } }

function lancerRepos(sec, ensuite) {
  arreterTimer();
  S.timer = { fin: Date.now() + sec * 1000, total: sec, ensuite };
  const t = $('#timer');
  t.hidden = false;
  const r = S.run;
  const e = r ? r.seance.exos[r.i] : null;
  t.innerHTML = `<div class="label">Repos</div>${htmlAnneauCompte('t-val', mmss(sec), 'repos')}
    ${e ? htmlDemo(e.nom, false) : ''}
    <div class="etape-suiv">${e ? `Ensuite : ${esc(e.nom)} · série ${Math.min(e.series.length + 1, e.s)}/${e.s}` : ''}</div>
    <div class="row2"><button class="btn" data-a="t-plus">+15 s</button><button class="btn primaire" data-a="t-passer">Passer</button></div>`;
  S.timer.int = setInterval(tickRepos, 250);
}
function tickRepos() {
  if (!S.timer) return;
  const reste = Math.max(0, Math.ceil((S.timer.fin - Date.now()) / 1000));
  const el = $('#t-val');
  if (el) el.textContent = mmss(reste);
  majAnneau('t-val', (S.timer.fin - Date.now()) / 1000 / S.timer.total);
  if (reste === 10 && !S.timer.dix && S.timer.total > 15) { S.timer.dix = true; Voix.dire('Dix secondes. Prépare-toi.'); }
  if (reste <= 3 && reste > 0 && S.timer.dernierBip !== reste) { S.timer.dernierBip = reste; bip(1, 660); }
  if (reste <= 0) {
    bip(3);
    const r = S.run;
    if (r) { const e = r.seance.exos[r.i]; Voix.dire(e.series.length ? `${hasard(MOTIV.repart)} Série ${e.series.length + 1}.` : `${hasard(MOTIV.repart)} ${e.nom}.`); }
    finRepos();
  }
}
function finRepos() {
  const ensuite = S.timer && S.timer.ensuite;
  arreterTimer();
  if (ensuite) ensuite();
}
function arreterTimer() {
  if (S.timer && S.timer.int) clearInterval(S.timer.int);
  S.timer = null;
  const t = $('#timer');
  if (t) { t.hidden = true; t.innerHTML = ''; }
}

// Séances par intervalles (mode mission, mobilité)
const mmss = (sec) => (sec >= 100 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : String(sec));
function demarrerIntervalles(genre, etapes, meta) {
  S.choixMission = false;
  S.choixMatin = null;
  S.iv = { genre, etapes, meta: meta || null, i: 0, debut: Date.now(), fin: Date.now() + etapes[0].sec * 1000, pause: null };
  garderEcran(true);
  rendreOverlay();
  bip(1);
  annoncerEtape();
  S.iv.int = setInterval(tickIntervalles, 250);
}
function htmlIntervalles() {
  const v = S.iv;
  const e = v.etapes[v.i];
  const suiv = v.etapes[v.i + 1];
  const totalRestant = Math.round(somme(v.etapes.slice(v.i + 1).map((x) => x.sec)) / 60);
  return `<div class="run-top"><button class="btn-ic" data-a="iv-stop">✕</button><div>${esc(v.genre)} · ${v.i + 1}/${v.etapes.length}</div><span style="width:48px"></span></div>
  <div class="run-corps">
    <div><span class="phase ${e.phase}">${e.phase === 'travail' ? (e.tour ? 'Tour ' + e.tour + (e.tours ? '/' + e.tours : '') : e.bloc ? 'Bloc ' + e.bloc : 'Go') : 'Repos'}</span></div>
    <h2 class="run-nom">${esc(e.nom)}</h2>
    ${e.note ? `<div class="run-obj">${esc(e.note)}</div>` : ''}
    ${htmlAnneauCompte('iv-val', mmss(e.sec), e.phase)}
    ${e.phase === 'travail' ? htmlDemo(e.nom, false) : suiv ? `<div class="label" style="margin-top:6px">Prochain</div>${htmlDemo(suiv.nom, false)}` : ''}
    <div class="etape-suiv">${suiv ? 'Ensuite : ' + esc(suiv.nom) : 'Dernière étape'} · encore ~${totalRestant} min</div>
  </div>
  <div class="row2"><button class="btn xl" data-a="iv-pause">${v.pause != null ? '▶ Reprendre' : '❚❚ Pause'}</button><button class="btn xl" data-a="iv-passer">Passer ⇥</button></div>`;
}
function majIntervalles() {
  const v = S.iv;
  if (!v) return;
  const reste = v.pause != null ? Math.ceil(v.pause / 1000) : Math.max(0, Math.ceil((v.fin - Date.now()) / 1000));
  const el = $('#iv-val');
  if (el) el.textContent = mmss(reste);
  const e = v.etapes[v.i];
  majAnneau('iv-val', (v.pause != null ? v.pause : v.fin - Date.now()) / 1000 / e.sec);
  return reste;
}
function tickIntervalles() {
  const v = S.iv;
  if (!v || v.pause != null) return;
  const reste = majIntervalles();
  const e = v.etapes[v.i];
  if (e.sec >= 20 && reste === Math.floor(e.sec / 2) && v.moitie !== v.i) { v.moitie = v.i; if (e.phase === 'travail') Voix.dire(hasard(MOTIV.moitie)); }
  if (e.sec >= 300 && reste > 0 && reste < e.sec - 30 && reste % 300 === 0 && v.cinq !== reste) { v.cinq = reste; Voix.dire(`Encore ${reste / 60} minutes. Garde le rythme.`); }
  if (reste === 3 && v.trois !== v.i) { v.trois = v.i; Voix.dire('3, 2, 1'); }
  if (reste <= 3 && reste > 0 && v.dernierBip !== reste + '-' + v.i) { v.dernierBip = reste + '-' + v.i; bip(1, 660); }
  if (reste <= 0) etapeSuivante();
}
function etapeSuivante() {
  const v = S.iv;
  if (v.i >= v.etapes.length - 1) return finIntervalles(true);
  v.i++;
  v.fin = Date.now() + v.etapes[v.i].sec * 1000;
  bip(v.etapes[v.i].phase === 'travail' ? 2 : 1);
  annoncerEtape();
  rendreOverlay();
}
function annoncerEtape() {
  const v = S.iv;
  const e = v.etapes[v.i], suiv = v.etapes[v.i + 1];
  if (e.phase === 'travail') Voix.dire(`${e.nom}. ${dureeParlee(e.sec)}. ${hasard(MOTIV.go)}`);
  else if (/repos|récupération/i.test(e.nom)) Voix.dire(`${hasard(MOTIV.fin)} Repos ${dureeParlee(e.sec)}.${suiv ? ' Ensuite : ' + suiv.nom + '.' : ''}`);
  else Voix.dire(`${e.nom}. ${dureeParlee(e.sec)}.`);
}
function finIntervalles(complet) {
  const v = S.iv;
  Voix.dire(complet ? 'Séance terminée. Bravo, tu as tout donné !' : 'Séance arrêtée. Chaque minute compte.');
  clearInterval(v.int);
  S.iv = null;
  const faites = v.etapes.slice(0, complet ? v.etapes.length : v.i).filter((e) => e.phase === 'travail');
  const tours = Math.max(0, ...faites.map((e) => e.tour || 0));
  S.fin = {
    seance: { type: 'seance', profil: S.profil, date: auj(), heure: new Date().toTimeString().slice(0, 5), genre: v.genre, exos: [], tours, complet,
      cardios: v.meta && v.meta.cardios && v.meta.cardios.length ? v.meta.cardios.map((c) => ({ machine: c.machine, minutes: c.minutes, mode: v.meta.mode })) : undefined,
      abdosTours: v.meta && v.meta.abdos ? v.meta.tours : undefined },
    debutMs: v.debut, finMs: Date.now(), duree: Math.max(1, Math.round((Date.now() - v.debut) / 60000)), douleur: 'Aucune', ressenti: 'Bien', enregistre: false,
  };
  rendreOverlay();
}

function htmlFin() {
  const f = S.fin;
  const s = f.seance;
  if (f.enregistre) {
    return `<div class="run-corps">
      <h2 class="run-nom">Bien joué 💪</h2>
      ${f.validations && f.validations.length ? f.validations.map((v) => `<div class="alerte vert" style="margin-top:10px;text-align:left"><b>Palier validé : ${esc(v.ancien)}</b><br>${v.nouveau ? 'Prochain palier : ' + esc(v.nouveau) : 'Dernier palier de la famille atteint : garde le niveau.'}</div>`).join('') : '<p class="run-obj">Séance enregistrée. Chaque séance compte dans ton score de constance.</p>'}
      ${f.alerte ? `<div class="alerte rouge" style="margin-top:10px;text-align:left">${esc(f.alerte)}</div>` : ''}
      ${Garmin.dispo() || s.garmin ? `<div style="margin-top:14px;text-align:left">${htmlGarmin(s)}${s.garmin ? '' : '<p class="muted" style="font-size:13px">Arrête l’activité sur ta montre et synchronise-la dans Garmin Connect, puis touche le bouton.</p>'}</div>` : ''}
    </div><button class="btn primaire xl" data-a="fin-fermer">Fermer</button>`;
  }
  const vol = volumeSeance(s);
  return `<div class="run-top"><span></span><div>${esc(s.genre)} terminé</div><span></span></div>
  <div style="padding:16px 0">
    <h2>Séance terminée</h2>
    <p class="muted">${f.duree} min${vol ? ' · ' + vol + ' répétitions' : ''}${s.tours ? ' · ' + s.tours + ' tour(s)' : ''}</p>
    ${s.exos.length ? `<ul class="liste">${s.exos.map((e) => `<li><span>${esc(e.nom)}</span><span class="muted">${e.series.length ? e.series.map((v, k) => v + (e.charges && e.charges[k] ? '×' + nf(e.charges[k], 1) + 'kg' : '')).join(' · ') + (e.charges ? '' : ' ' + unite(e.u)) : 'passé'}</span></li>`).join('')}</ul>` : ''}
    ${cardiosDe(s).map((c, i) => `<div class="label" style="margin-top:12px">${esc(MACHINES[c.machine].nom)} · ${c.minutes} min</div><div class="grille2">
      <div><label class="champ">Distance (km, facultatif)</label><input id="fin-dist-${i}" type="number" inputmode="decimal" step="0.01"></div>
      <div><label class="champ">Calories machine</label><input id="fin-kcal-${i}" type="number" inputmode="numeric"></div></div>`).join('')}
    <div class="sep"></div>
    <div class="label">Une douleur pendant la séance ?</div>
    <div class="chips">${['Aucune', ...ZONES_DOULEUR].map((z) => `<button class="chip ${f.douleur === z ? 'actif' : ''}" data-a="fin-douleur" data-z="${z}">${z}</button>`).join('')}</div>
    <div class="label" style="margin-top:14px">Ressenti</div>
    <div class="chips">${['Facile', 'Bien', 'Dur', 'Très dur'].map((z) => `<button class="chip ${f.ressenti === z ? 'actif' : ''}" data-a="fin-ressenti" data-z="${z}">${z}</button>`).join('')}</div>
  </div>
  <button class="btn primaire xl" data-a="fin-sauver">Enregistrer la séance</button>
  <button class="btn danger" data-a="fin-annuler">Ne pas enregistrer</button>`;
}

async function sauverFin() {
  const f = S.fin;
  const s = f.seance;
  s.duree_min = f.duree; s.douleur = f.douleur; s.ressenti = f.ressenti;
  (s.cardios || []).forEach((c, i) => { const d = num('fin-dist-' + i), k = num('fin-kcal-' + i); if (d) c.distance = d; if (k) c.kcal = Math.round(k); });
  if (!s.cardios) delete s.cardios;
  if (!s.abdosTours) delete s.abdosTours;
  s.exos = (s.exos || []).filter((e) => e.series.length);
  s.exos.forEach((e) => { delete e.repos; delete e.chargeMsg; delete e.chargeDepart; if (!e.charges) delete e.charges; });
  let validations = [];
  if (s.exos.some((e) => e.fam)) {
    const niv = niveaux(s.profil);
    validations = validerPaliers(s, niv);
    if (validations.some((v) => v.nouveau)) await sauverNiveaux(s.profil, niv);
  }
  s.validations = validations.map((v) => v.ancien);
  await store.sauver(s);
  f.enregistre = true;
  f.validations = validations;
  const al = alertesDouleur(s.profil).find((a) => a.zone === f.douleur);
  if (al) f.alerte = `Deuxième douleur aux ${al.zone.toLowerCase()} en 3 semaines : allège, fais la mobilité, et consulte si ça continue.`;
  if (validations.some((v) => v.nouveau)) {
    bip(3, 1040);
    Voix.dire(validations.filter((v) => v.nouveau).map((v) => `Palier validé : ${v.ancien}. Prochain palier : ${v.nouveau}.`).join(' ') + ' Tu progresses !');
  }
  f.debutMs = f.debutMs || Date.now() - f.duree * 60000;
  s.debut_ms = f.debutMs; s.fin_ms = f.finMs || Date.now();
  await store.sauver(s);
  garderEcran(false);
  rendreOverlay();
}

/* ---------------------------------------------------------------------
   10. Actions (un seul gestionnaire de clics)
   --------------------------------------------------------------------- */
const val = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
const num = (id) => { const v = val(id).replace(',', '.'); return v === '' ? null : +v; };

const ACTIONS = {
  vue: (d) => { S.vue = d.v; window.scrollTo(0, 0); rendre(); },
  profil: (d) => { S.profil = d.p; localStorage.setItem('cali-profil', d.p); S.genreChoisi = null; rendre(); },
  genre: (d) => { S.genreChoisi = d.g; rendre(); },
  ck: (d) => { S.checkin[d.k] = +d.n; rendre(); },
  demarrer: () => demarrerSeance(),
  'run-pas': (d) => {
    const r = S.run; const e = r.seance.exos[r.i];
    r.valeur = Math.max(0, r.valeur + (+d.d) * (e.u === 's' ? 5 : 1));
    $('#run-val').textContent = r.valeur;
  },
  'run-charge': (d) => {
    const r = S.run; const e = r.seance.exos[r.i];
    r.charge = Math.max(0, arrondi((r.charge || 0) + (+d.d) * (e.inc || 2.5), 2));
    $('#run-charge').textContent = nf(r.charge, 1);
  },
  'run-chrono': () => {
    const r = S.run;
    if (r.chrono == null) {
      r.chrono = Date.now(); r.valeur = 0;
      Voix.dire('Top chrono, tiens !');
      const cible = r.seance.exos[r.i].cible;
      r.chronoInt = setInterval(() => {
        r.valeur = Math.floor((Date.now() - r.chrono) / 1000);
        const el = $('#run-val'); if (el) el.textContent = r.valeur;
        if (r.valeur === Math.floor(cible / 2) && r.annonce !== 'm') { r.annonce = 'm'; Voix.dire(hasard(MOTIV.moitie)); }
        if (r.valeur === cible && r.annonce !== 'c') { r.annonce = 'c'; bip(2, 1040); Voix.dire('Objectif atteint ! Tiens encore si tu peux.'); }
      }, 250);
    } else { stopChrono(r); r.valeur = Math.floor((Date.now() - r.chrono) / 1000); r.chrono = null; bip(1); }
    rendreOverlay();
  },
  'run-valider': () => {
    const r = S.run; const e = r.seance.exos[r.i];
    if (r.chrono != null) { stopChrono(r); r.valeur = Math.floor((Date.now() - r.chrono) / 1000); r.chrono = null; }
    e.series.push(r.valeur);
    if (e.charge) e.charges.push(r.charge || 0);
    if (e.series.length < e.s) {
      Voix.dire(`${hasard(MOTIV.serie)} Repos ${dureeParlee(e.repos)}.`);
      rendreOverlay(); lancerRepos(e.repos, () => rendreOverlay());
    } else if (r.i < r.seance.exos.length - 1) {
      const suiv = r.seance.exos[r.i + 1];
      Voix.dire(`Exercice terminé, bravo ! Repos. Ensuite : ${suiv.nom}, ${suiv.s} séries.`);
      runSuivant(false); lancerRepos(Math.min(90, e.repos), () => rendreOverlay());
    } else terminerRun();
  },
  'ed-nouveau-modele': () => ouvrirEditeur('modele'),
  'ed-nouveau-journal': () => ouvrirEditeur('journal'),
  'ed-modele': (d) => { const m = store.get(d.id); if (m) ouvrirEditeur('modele', m); },
  'ed-modifier': (d) => { const s = store.get(d.id); if (s) ouvrirEditeur('journal', s); },
  'ed-lancer': (d) => { const m = store.get(d.id); if (m) lancerModele(m); },
  'ed-fermer': () => { S.editeur = null; rendreOverlay(); },
  'ed-ajouter': () => {
    lireEditeur();
    const nom = val('ed-ajout');
    if (!nom) return toast("Écris ou choisis un exercice");
    const e = exoVide(nom);
    if (S.editeur.mode === 'journal') e.series = Array(e.s).fill('');
    S.editeur.exos.push(e); rendreOverlay();
    const champ = document.getElementById('ed-ajout'); if (champ) champ.scrollIntoView({ block: 'center' });
  },
  'ed-retirer': (d) => { lireEditeur(); S.editeur.exos.splice(+d.i, 1); rendreOverlay(); },
  'ed-monter': (d) => { lireEditeur(); const i = +d.i; if (i > 0) { const x = S.editeur.exos; [x[i - 1], x[i]] = [x[i], x[i - 1]]; } rendreOverlay(); },
  'ed-unite': (d) => { lireEditeur(); S.editeur.exos[+d.i].u = d.u; rendreOverlay(); },
  'ed-serie': (d) => { lireEditeur(); const e = S.editeur.exos[+d.i]; e.series.push(''); e.charges.push(e.charges.length ? e.charges[e.charges.length - 1] : ''); rendreOverlay(); },
  'ed-ressenti': (d) => { lireEditeur(); S.editeur.ressenti = d.z; rendreOverlay(); },
  'ed-sauver': async () => { const r = await sauverEditeur(); if (r) { S.editeur = null; rendre(); } },
  'ed-sauver-lancer': async () => { const r = await sauverEditeur(); if (r) { S.editeur = null; rendre(); lancerModele(r); } },
  'ed-supprimer': async () => {
    const it = S.editeur.id && store.get(S.editeur.id);
    if (it && confirm('Supprimer définitivement ?')) { await store.supprimer(it); S.editeur = null; rendre(); }
  },
  'cib-groupe': (d) => { const g = S.ciblee.groupes; const i = g.indexOf(d.g); if (i >= 0) g.splice(i, 1); else g.push(d.g); rendre(); },
  'cib-fin': (d) => { S.ciblee.finisher = d.f; rendre(); },
  'cib-go': () => {
    const sess = construireCiblee(S.profil, S.ciblee.groupes, S.ciblee.finisher, S.checkin);
    if (!sess.exos.length) return toast('Aucun exercice possible');
    demarrerSeance(sess);
  },
  'materiel': (d) => {
    const m = materielDispo(); const i = m.indexOf(d.m);
    if (i >= 0) m.splice(i, 1); else m.push(d.m);
    try { localStorage.setItem('cali-materiel', JSON.stringify(m)); } catch (e) { /* rien */ }
    rendre();
  },
  'run-passer': () => { stopChrono(S.run); S.run.chrono = null; S.run.annonce = null; runSuivant(); },
  'run-quitter': () => {
    const fait = S.run.seance.exos.some((e) => e.series.length);
    if (!fait) { if (confirm('Quitter la séance ?')) { stopChrono(S.run); S.run = null; garderEcran(false); rendreOverlay(); } return; }
    if (confirm('Terminer la séance maintenant ? Les séries faites seront gardées.')) terminerRun();
  },
  't-plus': () => { if (S.timer) S.timer.fin += 15000; },
  't-passer': () => finRepos(),
  'mission-choix': () => { S.choixMission = true; rendreOverlay(); },
  'fermer-mission': () => { S.choixMission = false; rendreOverlay(); },
  'matin-choix': () => { S.choixMatin = optionsMatinDefaut(S.profil); rendreOverlay(); },
  'fermer-matin': () => { S.choixMatin = null; rendreOverlay(); },
  'matin-opt': (d) => { const o = S.choixMatin; o[d.k] = ['tours', 'travail'].includes(d.k) ? +d.v : d.v; rendreOverlay(); },
  'matin-machine': (d) => {
    const o = S.choixMatin; const i = o.cardios.findIndex((c) => c.machine === d.m);
    if (i >= 0) o.cardios.splice(i, 1);
    else o.cardios.push({ machine: d.m, minutes: o.cardios.length ? o.cardios[o.cardios.length - 1].minutes : 10 });
    rendreOverlay();
  },
  'matin-duree': (d) => { const c = S.choixMatin.cardios.find((x) => x.machine === d.m); if (c) c.minutes = +d.v; rendreOverlay(); },
  'matin-bascule': (d) => { S.choixMatin[d.k] = !S.choixMatin[d.k]; rendreOverlay(); },
  'matin-go': () => {
    const o = JSON.parse(JSON.stringify(S.choixMatin));
    try { localStorage.setItem('cali-matin-' + S.profil, JSON.stringify(o)); } catch (e) { /* rien */ }
    const e = genererMatin(S.profil, o);
    if (e.length) demarrerIntervalles('Matin', e, o);
  },
  mission: (d) => demarrerIntervalles('Mission ' + d.min + ' min', genererMission(S.profil, +d.min)),
  mobilite: () => demarrerIntervalles('Mobilité', MOBILITE.map(([nom, sec]) => ({ nom, sec, phase: 'travail' }))),
  'iv-pause': () => {
    const v = S.iv;
    if (v.pause == null) v.pause = Math.max(0, v.fin - Date.now());
    else { v.fin = Date.now() + v.pause; v.pause = null; }
    rendreOverlay();
  },
  'iv-passer': () => { if (S.iv.pause != null) S.iv.pause = null; etapeSuivante(); },
  'iv-stop': () => { if (confirm('Arrêter maintenant ?')) finIntervalles(false); },
  'fin-douleur': (d) => { S.fin.douleur = d.z; rendreOverlay(); },
  'fin-ressenti': (d) => { S.fin.ressenti = d.z; rendreOverlay(); },
  'fin-sauver': () => sauverFin(),
  'fin-annuler': () => { if (confirm('Supprimer cette séance sans l’enregistrer ?')) { S.fin = null; garderEcran(false); rendre(); } },
  'garmin-act': async (d, el) => {
    const s = store.get(d.id); if (!s) return;
    el.disabled = true; el.textContent = 'Lecture…';
    await Garmin.associer(s, +d.d, +d.f);
    if (S.fin && S.fin.seance && S.fin.seance.id === s.id) rendreOverlay(); else rendre();
  },
  'garmin-diag': async () => {
    S.garminDiag = { enCours: true }; rendre();
    S.garminDiag = await Garmin.diag(); rendre();
  },
  garmin: async (d, el) => {
    const s = store.get(d.id);
    if (!s) return;
    el.disabled = true; el.textContent = 'Lecture de Health Connect…';
    await Garmin.pourSeance(s);
    if (S.fin && S.fin.seance && S.fin.seance.id === s.id) rendreOverlay(); else rendre();
  },
  voix: () => { const on = !Voix.actif(); try { localStorage.setItem('cali-voix', on ? 'on' : 'off'); } catch (e) { /* rien */ } if (on) Voix.dire('Coach vocal activé. On va tout casser !'); rendre(); },
  'voix-test': () => { const a = Voix.actif(); if (!a) return toast('Active d’abord le coach vocal'); bip(2); Voix.dire(`${hasard(MOTIV.go)} Pompes, 40 secondes. ${hasard(MOTIV.moitie)}`); },
  'fin-fermer': () => { S.fin = null; S.genreChoisi = null; S.checkin = { sommeil: 3, courb: 3, energie: 3 }; rendre(); },
  niv: async (d) => {
    const niv = niveaux(S.profil);
    niv[d.f] = Math.max(0, Math.min(FAM[d.f].paliers.length - 1, niv[d.f] + (+d.d)));
    await sauverNiveaux(S.profil, niv);
    const ouvert = [...document.querySelectorAll('#v-progres details')].map((x) => x.open);
    rendre();
    document.querySelectorAll('#v-progres details').forEach((x, i) => { x.open = !!ouvert[i]; });
  },
  metrique: (d) => { S.metrique = d.m; rendre(); },
  mesure: async () => {
    const date = val('m-date') || auj();
    const champs = { poids: num('m-poids'), ventre: num('m-ventre'), poitrine: num('m-poitrine'), bras: num('m-bras'), cuisse: num('m-cuisse') };
    if (Object.values(champs).every((v) => v == null)) return toast('Remplis au moins une mesure');
    const existant = store.liste('mesure', S.profil).find((m) => m.date === date) || { type: 'mesure', profil: S.profil, date };
    for (const [k, v] of Object.entries(champs)) if (v != null) existant[k] = v;
    await store.sauver(existant);
    toast('Mesure enregistrée'); rendre();
  },
  'poids-rapide': async () => {
    const v = num('poids-rapide');
    if (!v || v < 30 || v > 250) return toast('Poids invalide');
    const existant = store.liste('mesure', S.profil).find((m) => m.date === auj()) || { type: 'mesure', profil: S.profil, date: auj() };
    existant.poids = v;
    await store.sauver(existant);
    toast('Poids enregistré'); rendre();
  },
  suppr: async (d) => {
    const it = store.get(d.id);
    if (it && confirm('Supprimer ?')) { await store.supprimer(it); rendre(); }
  },
  complement: async (d) => { const j = jourDe(S.profil, auj()); await majJour(S.profil, auj(), { [d.c]: !j[d.c] }); rendre(); },
  creatine: async () => { const j = jourDe(S.profil, auj()); await majJour(S.profil, auj(), { creatine: !j.creatine }); rendre(); },
  eau: async (d) => { const j = jourDe(S.profil, auj()); await majJour(S.profil, auj(), { eau: Math.max(0, j.eau + (+d.ml)) }); rendre(); },
  shaker: async (d) => { const j = jourDe(S.profil, auj()); await majJour(S.profil, auj(), { shakers: Math.max(0, j.shakers + (+d.d)) }); rendre(); },
  moment: (d) => { S.cantine.texte = val('menu'); S.cantine.moment = d.m; rendre(); },
  'type-jour': async (d) => { S.cantine.texte = val('menu'); await majJour(S.profil, auj(), { entrainement: d.e === '1' }); rendre(); },
  analyser: () => {
    S.cantine.texte = val('menu');
    if (!S.cantine.texte) return toast('Écris le menu du jour');
    S.cantine.analyse = true; rendre();
    const res = document.querySelector('#v-cantine .card:nth-of-type(3)');
    if (res) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  'photo-menu': (d, el) => {
    S.cantine.texte = val('menu');
    const id = 'o' + Date.now();
    el.textContent = 'Lecture en cours…';
    Ocr.attentes[id] = (r) => {
      if (r.erreur) { toast(r.erreur); rendre(); return; }
      const { texte, nb } = nettoyerOcr(r.texte || '');
      if (!nb) {
        S.cantine.texte = (r.texte || '').trim();
        S.cantine.analyse = false;
        toast(S.cantine.texte ? 'Aucun plat reconnu : corrige le texte puis analyse' : 'Aucun texte lu : reprends la photo de plus près');
      } else {
        S.cantine.texte = texte; S.cantine.analyse = true;
        toast(`${nb} ligne(s) de menu reconnue(s) : vérifie et ajuste si besoin`);
        Voix.dire(`Menu lu. ${nb} plats trouvés.`, false);
      }
      rendre();
    };
    try { window.CaliAndroid.photoMenu(d.s, id); } catch (e) { delete Ocr.attentes[id]; toast('Appareil photo indisponible'); rendre(); }
  },
  classer: async (d) => {
    const cat = document.querySelector(`[data-inc-cat="${CSS.escape(d.t)}"]`).value;
    const q = +document.querySelector(`[data-inc-q="${CSS.escape(d.t)}"]`).value;
    const [kcal, prot] = DEFAUT_CAT[cat];
    await store.sauver({ type: 'plat', profil: null, nom: d.t, cat, q, kcal, prot });
    S.cantine.texte = val('menu');
    toast('Plat retenu pour les prochaines fois'); rendre();
  },
  'sauver-repas': async () => {
    const prof = profilDe(S.profil);
    const jour = jourDe(S.profil, auj());
    const a = analyserMenu(S.cantine.texte, prof, jour.entrainement);
    await store.sauver({
      type: 'repas', profil: S.profil, date: auj(), moment: S.cantine.moment, entrainement: jour.entrainement, texte: S.cantine.texte,
      lignes: a.retenus.map((x) => ({ nom: x.plat.nom, cat: x.plat.cat, v: x.v.v, mult: x.v.mult, prot: x.plat.prot * x.v.mult, kcal: x.plat.kcal * x.v.mult })),
      prot: a.prot, kcal: a.kcal,
    });
    S.cantine = { texte: '', moment: S.cantine.moment === 'Déjeuner' ? 'Dîner' : S.cantine.moment, analyse: false };
    toast('Repas enregistré'); window.scrollTo(0, 0); rendre();
  },
  'sauver-profil': async () => {
    const champs = {
      nom: val('pf-nom') || PROFILS_DEFAUT[S.profil].nom, age: num('pf-age'), taille: num('pf-taille'), poidsDepart: num('pf-depart'),
      poidsCible: num('pf-cible'), objectif: val('pf-objectif'), programme: val('pf-programme'),
      jours: Math.max(2, Math.min(7, num('pf-jours') || 3)), debut: val('pf-debut') || auj(),
    };
    for (const k of Object.keys(champs)) if (champs[k] == null) delete champs[k];
    await sauverProfil(S.profil, champs);
    toast('Profil enregistré'); rendre();
  },
  exporter: () => exporter(),
  'sb-connexion': async () => {
    try {
      await Sync.connexion(val('sb-url'), val('sb-key'), val('sb-email'), val('sb-pass'));
      toast('Connecté à Supabase'); rendre();
    } catch (e) { toast(e.message === 'Failed to fetch' ? 'Pas de réseau ou URL incorrecte' : e.message); }
  },
  'sb-sync': async () => {
    try { const r = await Sync.synchroniser(); toast(`Synchro OK : ${r.recus} reçu(s), ${r.envoyes} envoyé(s)`); rendre(); }
    catch (e) { toast(e.message === 'Failed to fetch' ? 'Pas de réseau' : e.message); }
  },
  'copier-sql': async () => {
    try { await navigator.clipboard.writeText(SQL_SUPABASE); toast('Script copié'); } catch (e) { toast('Sélectionne le texte pour le copier'); }
  },
  notifs: async () => {
    if (typeof Notification === 'undefined') return toast('Notifications non disponibles sur ce téléphone');
    const r = await Notification.requestPermission();
    toast(r === 'granted' ? 'Notifications activées' : 'Notifications refusées');
    rendre();
  },
};

async function rappelCreatine() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (new Date().getHours() < 12) return;
  if (localStorage.getItem('cali-rappel') === auj()) return;
  if (jourDe(S.profil, auj()).creatine) return;
  localStorage.setItem('cali-rappel', auj());
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const opts = { body: 'Pense à ta créatine du jour (3–5 g).', icon: 'icon-192.png', tag: 'creatine' };
    if (reg) reg.showNotification('Cali', opts); else new Notification('Cali', opts);
  } catch (e) { /* ignoré */ }
}

async function syncAuto() {
  const c = Sync.conf();
  if (!c.access || !navigator.onLine) return;
  try { const r = await Sync.synchroniser(); if (r.recus) rendre(); } catch (e) { /* réessaiera plus tard */ }
}

async function demarrer() {
  S.profil = localStorage.getItem('cali-profil') === 'B' ? 'B' : 'A';
  try { await DB.ouvrir(); await store.charger(); }
  catch (e) { toast('Stockage indisponible : les données ne seront pas gardées'); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  // Crée les profils par défaut au premier lancement
  for (const p of ['A', 'B']) if (!store.get('profil-' + p)) {
    const d = PROFILS_DEFAUT[p];
    await store.sauver({ id: 'profil-' + p, type: 'profil', profil: p, nom: d.nom, age: d.age, taille: d.taille, poidsDepart: d.poidsDepart,
      poidsCible: d.poidsCible, objectif: d.objectif, programme: d.programme, jours: d.jours, debut: auj() });
  }

  // Renomme l'ancien nom par défaut du profil B
  const pb = store.get('profil-B');
  if (pb && pb.nom === 'Mon pote') { pb.nom = 'Pat'; await store.sauver(pb); }

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-a]');
    if (!el) return;
    const f = ACTIONS[el.dataset.a];
    if (f) { ev.preventDefault(); f(el.dataset, el); }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.id === 'fichier-import' && ev.target.files[0]) importer(ev.target.files[0]);
  });
  document.addEventListener('pointerdown', () => {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* rien */ } }
  }, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (S.run || S.iv)) { S.wakeLock = null; garderEcran(true); }
  });
  window.addEventListener('online', syncAuto);
  window.addEventListener('resize', () => { if (S.vue === 'progres') dessinerGraph(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.CaliAndroid) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
  rendre();
  requestAnimationFrame(boucleAnim);
  rappelCreatine();
  syncAuto();
}

// Bouton retour Android : renvoie true si l'appli a géré le retour
if (IS_BROWSER) {
  window.caliRetour = () => {
    if (S.run || S.iv) return true; // on ne quitte pas une séance par erreur
    if (S.fin) { if (S.fin.enregistre) ACTIONS['fin-fermer'](); return true; }
    if (S.choixMission) { S.choixMission = false; rendreOverlay(); return true; }
    if (S.choixMatin) { S.choixMatin = null; rendreOverlay(); return true; }
    if (S.editeur) { S.editeur = null; rendreOverlay(); return true; }
    if (S.vue !== 'accueil') { S.vue = 'accueil'; window.scrollTo(0, 0); rendre(); return true; }
    return false;
  };
}

if (IS_BROWSER) document.addEventListener('DOMContentLoaded', demarrer);
if (typeof module !== 'undefined') {
  module.exports = { analyserMenu, reconnaitre, basePlats, verdict, construireSeance, genererMission, validerPaliers, ajustementDuJour, besoins, PROFILS_DEFAUT, FAM, store, profilDe, decouperMenu };
}
