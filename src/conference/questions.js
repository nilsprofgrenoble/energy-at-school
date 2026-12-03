// ════════════════════════════════════════════════════════════════════════════
//  « Préparer la conférence » : questions du sondage qui précède la conférence introductrice d'Energy@School (« L'énergie : c'est quoi ? »).
//  Principe : faire émerger des conceptions erronées et de vrais manques de connaissances AVANT la conférence, sans la divulgâcher.
//  → questions qualitatives, sans calcul, qui ne reprennent ni les exemples ni les chiffres des diapositives ;
//  → aucune correction montrée aux élèves par défaut (l'enseignant peut l'afficher, voir Conference.jsx) ;
//  → `bonne` : indice (à partir de 0) de la bonne réponse, répartie sur les quatre positions ; `cible` : ce que la question révèle (pour l'enseignant).
//  Les deux dernières (RESERVE) touchent aux « effets de surprise » de la conférence : à valider par l'intervenante avant usage.
// ════════════════════════════════════════════════════════════════════════════

export const QUESTIONS = [
  {
    id: 'facture', theme: 'Puissance et énergie',
    cible: "Confusion entre puissance (W) et énergie (kWh).",
    enonce: "Sur une facture d'électricité, la quantité qu'on paie s'exprime en…",
    choix: ["volts (V)", "ampères (A)", "kilowattheures (kWh)", "watts (W)"],
    bonne: 2,
    explication: "Le kWh est une énergie : puissance × durée (1 kWh = 1 kW pendant 1 h = 3,6 MJ). Le watt mesure une puissance, c'est-à-dire une énergie par seconde.",
  },
  {
    id: 'puissance-duree', theme: 'Puissance et énergie',
    cible: "Une puissance élevée « consomme plus », sans tenir compte de la durée.",
    enonce: "« Un appareil plus puissant consomme forcément plus d'énergie qu'un appareil moins puissant. »",
    choix: ["Faux : cela dépend aussi de la durée", "Vrai, dans tous les cas", "Vrai, mais seulement pour les appareils électriques", "Faux : puissance et énergie n'ont aucun lien"],
    bonne: 0,
    explication: "E = P × t : un four de 2 kW allumé 3 minutes consomme moins qu'une ampoule de 10 W allumée toute la nuit.",
  },
  {
    id: 'conservation', theme: 'Conservation et transformation',
    cible: "L'énergie « consommée » serait détruite.",
    enonce: "En une journée, la batterie d'un téléphone se vide. L'énergie qu'elle avait stockée…",
    choix: ["a disparu : elle a été consommée", "s'est transformée (chaleur, lumière, ondes…)", "est restée dans le téléphone, mais n'est plus utilisable", "est repartie dans la prise du secteur"],
    bonne: 1,
    explication: "L'énergie ne se détruit pas, elle se convertit : essentiellement en chaleur, un peu en lumière de l'écran et en ondes radio. C'est un transfert, pas une disparition.",
  },
  {
    id: 'pile-vide', theme: 'Stockage électrochimique',
    cible: "Une pile « vide » n'aurait plus d'électrons (confusion entre charges et réactifs).",
    enonce: "Une pile est « vide ». Qu'est-ce que cela signifie ?",
    choix: ["Elle n'a plus d'électrons à faire circuler", "Elle a perdu toute sa charge électrique", "Les contacts métalliques de la pile sont usés", "Ses réactifs sont presque épuisés"],
    bonne: 3,
    explication: "Une pile est globalement neutre et garde ses électrons. L'énergie stockée est de l'énergie chimique : quand les espèces qui réagissent aux électrodes sont presque toutes consommées, la réaction s'arrête. Dans un accumulateur, la recharge inverse la réaction.",
  },
  {
    id: 'vecteur', theme: 'Vecteur énergétique',
    cible: "Électricité vue comme une source d'énergie ou comme une énergie « renouvelable ».",
    enonce: "L'électricité est…",
    choix: ["une source d'énergie qu'on extrait de la nature, comme le charbon", "un moyen de transporter de l'énergie produite ailleurs", "une énergie renouvelable par nature, sans aucune pollution", "la seule énergie utilisée par les moyens de transport"],
    bonne: 1,
    explication: "L'électricité se produit à partir d'autres énergies (eau, vent, soleil, gaz, uranium…) : c'est un vecteur énergétique. Elle est renouvelable ou non selon la façon dont on la produit.",
  },
  {
    id: 'hydrogene', theme: 'Hydrogène',
    cible: "L'hydrogène est vu comme une ressource (« on en trouve ») plutôt que comme un vecteur à fabriquer.",
    enonce: "Aujourd'hui, le dihydrogène utilisé dans l'industrie et les transports…",
    choix: ["se récupère directement dans l'air, où il est très abondant sous forme de gaz", "est extrait de puits ou de mines, un peu comme le pétrole ou le charbon", "est presque toujours fabriqué, avec de l'énergie, à partir de gaz ou d'eau", "est produit par la voiture elle-même à partir de l'oxygène de l'air"],
    bonne: 2,
    explication: "L'hydrogène est très peu présent à l'état libre sur Terre : on le fabriquera à partir de gaz naturel (reformage, très émetteur de CO2) ou d'eau (électrolyse). Des gisements d'hydrogène naturel existent mais ne sont pas exploités à grande échelle : c'est un vecteur, pas une source.",
  },
  {
    id: 'stocker-transporter', theme: 'Stocker et transporter',
    cible: "Confusion entre stocker et transporter l'énergie.",
    enonce: "Lequel de ces dispositifs sert à transporter l'énergie et non à la stocker ?",
    choix: ["une ligne à haute tension", "un barrage avec son lac de retenue", "un volant d'inertie qui tourne", "un réservoir d'air comprimé"],
    bonne: 0,
    explication: "La ligne transporte l'énergie électrique d'un endroit à un autre, quasi instantanément, mais n'en garde pas. Le lac (énergie potentielle), le volant (énergie cinétique) et l'air comprimé (énergie de pression) stockent.",
  },
  {
    id: 'densite', theme: 'Stockage : densité d\'énergie',
    cible: "Sous-estimation du rapport d'énergie massique entre un carburant et une batterie.",
    enonce: "À masse égale, l'essence peut stocker, par rapport à une batterie lithium-ion, une quantité d'énergie…",
    choix: ["à peu près identique", "environ 3 fois plus grande", "environ 10 fois plus grande", "plus de 40 fois plus grande"],
    bonne: 3,
    explication: "Essence : environ 12 kWh/kg. Batterie Li-ion : 0,15 à 0,27 kWh/kg selon la cellule ou le pack, soit un rapport de l'ordre de 40 à 80. Les rendements des moteurs réduisent l'écart pour un véhicule, sans le supprimer.",
  },
  {
    id: 'rendement-moteurs', theme: 'Rendement',
    cible: "Le moteur électrique est supposé moins efficace que le moteur thermique (ou « tout se vaut »).",
    enonce: "Un moteur électrique de voiture et un moteur à essence reçoivent chacun 100 J. Lequel en transforme le plus en mouvement ?",
    choix: ["le moteur à essence", "le moteur électrique", "les deux autant", "on ne peut pas savoir : cela dépend uniquement de la vitesse"],
    bonne: 1,
    explication: "Le moteur électrique convertit environ 90 % de l'énergie reçue en travail mécanique, le moteur à essence entre 25 et 35 %. Le reste est dissipé en chaleur.",
  },
  {
    id: 'fossiles', theme: 'Contexte mondial',
    cible: "Confusion entre énergie et électricité : en France, on pense « nucléaire », alors que dans le monde l'énergie est surtout fossile.",
    enonce: "Dans le monde, quelle part de toute l'énergie consommée (transports, chauffage, industrie, électricité) vient des énergies fossiles ?",
    choix: ["environ 25 %", "environ 50 %", "plus de 80 %", "environ 99 %"],
    bonne: 2,
    explication: "Environ 86 % de l'énergie primaire mondiale en 2024 (pétrole, gaz, charbon), selon l'Energy Institute (Statistical Review of World Energy 2025).",
  },
];

// Questions de réserve : à ne poser qu'avec l'accord de l'intervenante (elles recoupent des effets de surprise de la conférence)
export const RESERVE = [
  {
    id: 'vehicule-electrique', theme: 'Histoire',
    cible: "Le véhicule électrique serait une invention récente.",
    enonce: "Les premiers véhicules électriques datent…",
    choix: ["des années 2010", "du XIXe siècle", "des années 1970", "des années 1930"],
    bonne: 1,
    explication: "Les premiers prototypes datent des années 1830 ; en 1900, des voitures électriques circulaient déjà. Le moteur thermique l'a emporté grâce à l'autonomie et au coût.",
  },
  {
    id: 'puissance-humaine', theme: 'Ordres de grandeur',
    cible: "Mauvais ordre de grandeur de la puissance humaine.",
    enonce: "Une personne en bonne santé qui pédale pendant plusieurs heures peut fournir une puissance de l'ordre de…",
    choix: ["1 000 W", "10 W", "10 000 W", "100 W"],
    bonne: 3,
    explication: "Environ 100 W en continu pour les jambes d'un adulte (les bras : environ 10 W). Sur 7 h, cela fait de l'ordre de 0,7 kWh, de quoi faire fonctionner un aspirateur une vingtaine de minutes.",
  },
];

export const NB_PAR_DEFAUT = QUESTIONS.length;
/** Ce qui est envoyé au serveur (copie figée de la séance). */
export const pourServeur = liste => liste.map(({ enonce, choix, bonne, explication, theme }) => ({ enonce, choix, bonne, explication, theme }));
