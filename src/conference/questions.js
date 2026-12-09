// ════════════════════════════════════════════════════════════════════════════
//  « Préparer la conférence » : questions du sondage qui précède la conférence introductrice d'Energy@School
//  (« Enjeux socio-écologiques : énergieS et société humaine », D. Riu et P. Azaïs, version de janvier 2026).
//  Principe : faire émerger des conceptions erronées et de vrais manques de connaissances AVANT la conférence, sans la divulgâcher.
//  → questions qualitatives, sans calcul, adossées chacune à une notion des diapositives (numéro de diapo dans `diapo`) ;
//  → on ne reprend PAS les deux questions que la conférence pose elle-même en direct (« principale source d'énergie sur Terre »
//    et « puissance que je peux fournir à vélo ») ;
//  → aucune correction montrée aux élèves par défaut (l'enseignant peut l'afficher, voir Conference.jsx) ;
//  → `bonne` : indice (à partir de 0) de la bonne réponse, répartie sur les quatre positions ; `cible` : ce que la question révèle (pour l'enseignant).
//  Dix questions (09/12/2026, après les retours de la responsable du programme) : les questions sur l'hydrogène, stocker/transporter,
//  la pile « vide » et la densité d'énergie relevaient des ateliers ; rendement des moteurs, histoire du véhicule électrique et
//  puissance humaine ne figuraient pas dans la conférence ou y étaient déjà posées.
// ════════════════════════════════════════════════════════════════════════════

export const QUESTIONS = [
  {
    id: 'facture', theme: 'Puissance et énergie', diapo: '5, 35',
    cible: "Confusion entre puissance (W) et énergie (kWh).",
    enonce: "Sur une facture d'électricité, la quantité qu'on paie s'exprime en…",
    choix: ["volts (V)", "ampères (A)", "kilowattheures (kWh)", "watts (W)"],
    bonne: 2,
    explication: "Le kWh est une énergie : puissance × durée (1 kWh = 1 kW pendant 1 h = 3,6 MJ). Le watt mesure une puissance, c'est-à-dire une énergie par seconde.",
  },
  {
    id: 'puissance-duree', theme: 'Puissance et énergie', diapo: '14',
    cible: "Une puissance élevée « consomme plus », sans tenir compte de la durée.",
    enonce: "« Un appareil plus puissant consomme forcément plus d'énergie qu'un appareil moins puissant. »",
    choix: ["Faux : cela dépend aussi de la durée", "Vrai, dans tous les cas", "Vrai, mais seulement pour les appareils électriques", "Faux : puissance et énergie n'ont aucun lien"],
    bonne: 0,
    explication: "E = P × t : un four de 2 kW allumé 3 minutes consomme moins qu'une ampoule de 10 W allumée toute la nuit.",
  },
  {
    id: 'conservation', theme: 'Conservation et transformation', diapo: '11, 14',
    cible: "L'énergie « consommée » serait détruite.",
    enonce: "En une journée, la batterie d'un téléphone se vide. L'énergie qu'elle avait stockée…",
    choix: ["a disparu : elle a été consommée", "s'est transformée (chaleur, lumière, ondes…)", "est restée dans le téléphone, mais n'est plus utilisable", "est repartie dans la prise du secteur"],
    bonne: 1,
    explication: "L'énergie ne se crée pas et ne se détruit pas, elle se transforme : essentiellement en chaleur, un peu en lumière de l'écran et en ondes radio. C'est un transfert, pas une disparition.",
  },
  {
    id: 'eolienne', theme: 'Énergie et convertisseur', diapo: '16 à 18',
    cible: "Confusion entre une énergie et le dispositif qui la convertit (« l'éolienne est une énergie renouvelable »).",
    enonce: "Une éolienne, c'est…",
    choix: ["une énergie renouvelable", "un vecteur énergétique, comme l'électricité", "une réserve qui stocke l'énergie du vent", "un convertisseur : elle transforme l'énergie du vent en énergie électrique"],
    bonne: 3,
    explication: "L'énergie, c'est l'énergie cinétique du vent ; l'éolienne la convertit en énergie électrique. De même, un panneau photovoltaïque, un barrage ou une centrale nucléaire sont des convertisseurs, pas des énergies.",
  },
  {
    id: 'vecteur', theme: 'Vecteur énergétique', diapo: '13, 20',
    cible: "Électricité vue comme une source d'énergie ou comme une énergie « renouvelable ».",
    enonce: "L'électricité est…",
    choix: ["une source d'énergie qu'on extrait de la nature, comme le charbon", "un moyen de transporter de l'énergie produite ailleurs", "une énergie renouvelable par nature, sans aucune pollution", "la seule énergie utilisée par les moyens de transport"],
    bonne: 1,
    explication: "L'électricité se produit à partir d'autres énergies (eau, vent, soleil, gaz, uranium…) : c'est un vecteur énergétique, comme la chaleur d'un réseau de chaleur ou le gaz. Elle est renouvelable ou non selon la façon dont on la produit.",
  },
  {
    id: 'centrale', theme: 'Rendement et pertes', diapo: '35, 47',
    cible: "Pas de pertes à la conversion (« 1 kWh de combustible donne 1 kWh d'électricité »), voire une centrale qui « crée » de l'énergie ; confusion entre énergie primaire et énergie électrique.",
    enonce: "Dans une centrale électrique au charbon, pour fournir 1 kWh d'électricité, il faut brûler du charbon qui contient…",
    choix: ["moins de 1 kWh", "1 kWh tout juste", "environ 3 kWh", "environ 10 kWh"],
    bonne: 2,
    explication: "Le rendement d'une centrale au charbon est d'environ 35 à 40 % : il faut 2,5 à 3 kWh de charbon par kWh d'électricité. Le reste part en chaleur (eau de refroidissement, fumées). Une centrale au gaz récente (cycle combiné) atteint près de 60 %.",
  },
  {
    id: 'fossiles', theme: 'Contexte mondial', diapo: '38',
    cible: "Confusion entre énergie et électricité : en France, on pense « nucléaire », alors que dans le monde l'énergie est surtout fossile.",
    enonce: "Dans le monde, quelle part de toute l'énergie consommée (transports, chauffage, industrie, électricité) vient des énergies fossiles ?",
    choix: ["environ 25 %", "environ 50 %", "plus de 80 %", "environ 99 %"],
    bonne: 2,
    explication: "Environ 86 % de l'énergie primaire mondiale en 2025 (pétrole, gaz, charbon), selon l'Energy Institute (Statistical Review of World Energy 2026). Les énergies bas carbone progressent vite, mais les fossiles aussi.",
  },
  {
    id: 'origine-ges', theme: 'Gaz à effet de serre', diapo: '43, 44',
    cible: "Sous-estimation du poids de l'énergie dans les émissions (on pense souvent d'abord à l'agriculture ou à la déforestation).",
    enonce: "Dans le monde, quelle activité émet le plus de gaz à effet de serre ?",
    choix: ["la production et l'utilisation d'énergie (électricité, chauffage, transports, industrie)", "l'agriculture et l'élevage", "la déforestation", "les déchets et les décharges"],
    bonne: 0,
    explication: "Environ les trois quarts des émissions mondiales viennent de l'énergie, surtout de la combustion du charbon, du pétrole et du gaz. L'agriculture pèse environ 12 %, la déforestation environ 4 % (Climate Watch, 2019).",
  },
  {
    id: 'co2-duree', theme: 'Climat', diapo: '26, 32',
    cible: "Le CO₂ vu comme un polluant de courte durée : on sous-estime sa persistance, donc l'effet cumulé et différé des émissions.",
    enonce: "Une tonne de CO₂ rejetée aujourd'hui dans l'air…",
    choix: ["disparaît en quelques mois, absorbée par les plantes et la pluie", "reste une dizaine d'années, puis disparaît complètement", "reste dans l'air pour toujours, sans jamais diminuer", "est en partie absorbée par les océans et la végétation, mais une part reste dans l'air pendant des siècles"],
    bonne: 3,
    explication: "Environ la moitié est absorbée en quelques décennies par les océans et la végétation, mais une part (de l'ordre de 20 %) est encore dans l'atmosphère au bout de 1 000 ans. Le réchauffement dépend donc du cumul de toutes les émissions passées.",
  },
  {
    id: 'empreinte', theme: 'Empreinte carbone', diapo: '33',
    cible: "Mauvaise hiérarchie des sources d'émissions : on surestime les « petits gestes » (numérique, éclairage) et on sous-estime les déplacements.",
    enonce: "En France, en moyenne, quelle activité pèse le plus dans l'empreinte carbone d'une personne ?",
    choix: ["le numérique (téléphone, internet, vidéos en ligne)", "les déplacements (voiture, avion…)", "les vêtements", "l'éclairage du logement"],
    bonne: 1,
    explication: "Les déplacements, surtout en voiture, représentent environ 2,6 t de CO₂ équivalent sur 9,9 t par personne (Carbone 4, MyCO2, données 2019). Viennent ensuite l'alimentation (environ 2,4 t, surtout la viande) et le logement (environ 1,9 t). Le numérique et les vêtements pèsent chacun moins de 0,2 t.",
  },
];

export const NB_PAR_DEFAUT = QUESTIONS.length;
/** Ce qui est envoyé au serveur (copie figée de la séance). */
export const pourServeur = liste => liste.map(({ enonce, choix, bonne, explication, theme }) => ({ enonce, choix, bonne, explication, theme }));
