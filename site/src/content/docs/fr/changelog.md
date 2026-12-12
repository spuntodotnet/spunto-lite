---
title: "Nouveautés"
description: "Ce qui change dans Spunto Lite, semaine après semaine : ce que vous pouvez faire, voir, ou ne plus subir."
group: operate
order: 4
---

Du plus récent au plus ancien. Tout ce qui est listé ici est dans l’image
`latest` à partir du jour indiqué : pour l’avoir, [mettez Lite à jour](/fr/docs/installation#mettre-à-jour),
mêmes volumes, même clé, rien à migrer à la main.

## 2026-12-09

**Voir et faire le ménage dans les réseaux Docker de Lite**

### Nouveau

- **Resources → Docker networks.** Chaque réseau avec son sous-réseau, son type (worker, partagé,
  Docker, autre), le worker, la tâche et le projet auxquels il appartient, et les conteneurs qui y
  sont. Une tuile les compte, en orange quand les plages d’adresses de Docker sont presque pleines :
  c’est la cause de l’erreur `all predefined address pools have been fully subnetted` au démarrage
  d’un worker.
- **Prune unused networks.** Un bouton, avec confirmation, supprime les réseaux qu’aucun conteneur
  actif n’utilise, y compris ceux des workers arrêtés, qu’un `docker network prune` à la main ne
  libérait pas. Les réseaux de Docker, le réseau partagé et celui de Lite ne sont jamais touchés.
  Aussi par l’API : `POST /api/resources/networks/prune`.

### Corrigé

- **Redémarrer un worker dont le réseau a été supprimé fonctionne.** Il échouait sur
  `network … not found`, même après avoir recréé un réseau du même nom ; le worker est maintenant
  rattaché à un réseau neuf. Ça vaut aussi après un `docker network prune` fait à la main.

## 2026-12-01

**Lite vous dit quand une nouvelle version sort, et son API a une spec publiée**

### Nouveau

- **New version available.** Lite regarde maintenant, au démarrage puis toutes les six heures,
  quelle image est la dernière, et le bas de la barre latérale affiche **New version available**
  quand la vôtre est en retard, avec un lien vers la marche à suivre. La version que vous faites
  tourner (son commit court) s’y affiche aussi. `SPUNTO_LITE_UPDATE_CHECK=off` coupe la
  vérification. [Détails](/fr/docs/installation#mettre-à-jour)
- **Une spec OpenAPI pour l’API de Lite.** L’API qu’appelle le tableau de bord est décrite dans
  une spec OpenAPI 3.1 : votre Lite la sert sur `/openapi.json`, avec une référence interactive sur
  `/api/docs`, et ce site publie celle de la dernière version sur
  [`/openapi.json`](https://lite.spunto.net/openapi.json) et [`/api`](https://lite.spunto.net/api/).
  [Détails](/fr/docs/api)

### Amélioré

- **Resources mène à qui possède quoi.** Dans la liste **Volumes**, le propriétaire d’un volume
  mène maintenant à son worker, à la tâche que porte ce worker et à son projet ; sous
  **Containers**, la tâche de chaque worker s’affiche sous son nom et s’ouvre d’un clic.

## 2026-11-27

**Les intégrations GitHub et GitLab, et les tâches de votre Lite sur votre téléphone**

### Nouveau

- **Intégrations GitHub et GitLab.** Dans **Settings → Integrations**, connectez GitHub (github.com
  ou Enterprise) ou GitLab (gitlab.com ou auto-hébergé) avec un jeton personnel, vérifié auprès de
  la forge et gardé chiffré. Dans **Repositories** d’un projet, **Add repository** cherche alors
  dans vos dépôts, et les workspaces les clonent et y poussent en HTTPS avec ce jeton, qui n’entre
  jamais dans un workspace. La tuile **Pull requests** d’une tâche dit où en est chaque PR ou MR :
  ouverte, brouillon, fusionnée ou fermée, checks, revue, conflits. [Détails](/fr/docs/ssh-and-git#intégrations--vos-dépôts-vos-pull-requests)
- **Connect to Spunto.** Dans **Settings → Connect to Spunto**, reliez Lite à votre compte Spunto :
  vos appareils connectés à Spunto — d’abord l’app iPhone Spunto Lite — retrouvent ses tâches
  d’agent par un tunnel que Lite ouvre, sans ouvrir de port. Lecture seule au départ ; *Reply* et
  *Create tasks* sont à cocher. Une tâche qui rend la main ou échoue est annoncée à Spunto, pour les
  notifications du téléphone. Coupé tant que vous ne le connectez pas. [Détails](/fr/docs/connect-to-spunto)

### Amélioré

- **Vos tâches, en direct sur votre téléphone.** Relié à Spunto, Lite lui dit maintenant aussi
  l’état de chaque tâche quand il change, ce que fait son agent, et un résumé de la machine — pour
  les Live Activities de l’app Spunto Lite, sur l’écran verrouillé et dans la Dynamic Island.
  Seulement tant qu’il est connecté ; rien n’est stocké. [Détails](/fr/docs/connect-to-spunto#live-activities)
- **Disconnect retire aussi la machine de Spunto.** Lite rend ses identifiants à Spunto avant de
  les oublier : la machine quitte votre liste là-bas, sans passer par Account Settings. Si Spunto
  est injoignable, Lite se déconnecte quand même et vous dit où la retirer.
  [Détails](/fr/docs/connect-to-spunto#se-déconnecter)

### Corrigé

- **Plus de vide sous le dernier message.** Dans une longue conversation, remonter pour charger les
  messages plus anciens puis redescendre ne laisse plus un ou deux écrans vides sous la fin, dans un
  navigateur zoomé ou dézoomé.

## 2026-11-25

**L’agent peut vous poser une question, déléguer des sous-tâches, et ses sous-agents ont leur bloc**

### Nouveau

- **Les sous-tâches.** Un agent peut déléguer des parties de son travail à des sous-tâches, chacune
  avec son worker et son agent, et les suivre : il est prévenu quand l’une rend la main, lit son
  compte rendu et son diff, puis l’accepte, lui répond ou l’abandonne. Le parent les liste dans un
  bloc **Sub-tasks**, et chacune renvoie à lui. [Détails](/fr/docs/agents#sous-tâches)
- **Un projet par défaut pour Agents.** Choisissez-le dans **Settings → Agents** : **New** sur la
  page Agents s’ouvre directement dessus, comme sur Spunto Cloud. [Détails](/fr/docs/configuration)
- **Settings → Statistics.** Combien de temps vos workers mettent à être utilisables, et où passe
  ce temps : un graphe par sorte de démarrage et par phase du setup, sur 24 h à 90 jours.
  [Détails](/fr/docs/workers#surveiller-un-worker)
- **Recommencer.** Une tâche qui a échoué avant que son agent ne démarre (son worker n’a jamais
  démarré) se recommence : `POST /api/tasks/:id/retry`.

- **Les questions de l’agent.** Quand Claude Code pose une question à choix, elle s’affiche dans la
  conversation sous forme d’options à cliquer, et la tâche porte **Asks you** dans les listes.
  Répondez d’un clic, écrivez votre propre réponse, ou répondez simplement.
  [Détails](/fr/docs/agents#quand-lagent-vous-pose-une-question)

### Amélioré

- **Les sous-agents** lancés par Claude sont regroupés sous leur appel, une ligne chacun, et
  s’ouvrent d’un clic. Leurs messages ne passent plus pour ceux de l’agent, et le contexte affiché
  est celui de la session.
- **La compaction du contexte** devient un repère discret au lieu d’un long message, et un **skill**
  chargé se range sous l’appel qui l’a chargé.
- **Les images d’une conversation** gardent leur place pendant leur chargement : le fil ne saute
  plus.

### Retiré

- **Les tâches déléguées avant les apps d’agent** (d’avant novembre 2026, sur le CLI de Claude
  Code) se lisent encore, mais ne se reprennent plus : déléguez-les à nouveau.

## 2026-11-21

**On hold, des tags de projet, et Lite sans l’IDE**

### Nouveau

- **On hold.** Une revue qui peut attendre passe **On hold**, depuis l’en-tête de la tâche ou sa
  ligne : sa machine est garée, et la tâche quitte la liste par défaut pour la vue **On hold**,
  avec son compte. Répondre, **Wake**, Accept ou Drop la ramènent ; **Back to review** la remet
  en revue sans réveiller la machine. [Détails](/fr/docs/agents#on-hold-pour-plus-tard)
- **Tags de projet.** Ajoutez des tags à côté du nom d’un projet ; la table Projects les affiche
  sous chaque nom, filtre dessus (tous les tags choisis doivent y être), et la recherche les lit.
  Poser un tag ne crée pas de version et ne reconstruit rien. Par l’API :
  `PUT /api/projects/:id/tags`. [Détails](/fr/docs/projects#tags)
- **Un projet sans Spunto IDE.** Coupez **Spunto IDE** sous les extensions du projet : son image
  est construite sans l’éditeur, **Open IDE** disparaît partout, et le terminal reste. Ça fait
  partie de l’image : le changer crée une nouvelle version. [Détails](/fr/docs/workers#lide)

### Amélioré

- **Ouvrir un port d’un worker arrêté** affiche maintenant **Workspace is stopped** avec un bouton
  **Start workspace**, puis recharge la page demandée une fois le worker prêt, au lieu de « Not
  reachable ». Des pages disent aussi qu’un workspace démarre encore, que rien n’écoute sur le
  port (avec **Retry**), ou que le workspace n’existe pas.

### Corrigé

- **Usage ne gèle plus Lite.** Sur un long historique, ouvrir **Usage** bloquait tout le dashboard
  pendant plusieurs secondes. Le rapport se calcule maintenant en arrière-plan : la page affiche
  *Computing usage…*, vous pouvez la quitter, et tout le reste continue de répondre.

## 2026-11-12

**Une page pour ce qu’ont consommé vos agents, et des tâches en échec qui reprennent**

### Nouveau

- **Usage** dans la barre latérale : coût, tours, contexte envoyé (et la part lue en cache), tokens
  générés et appels d’outils, sur 1, 7, 30 ou 90 jours ou depuis le début ; par jour, par tâche
  (chaque ligne mène à sa conversation), par projet, agent et modèle, et par outil avec ses
  erreurs. Les agents qui ne rapportent aucun coût (Codex) affichent leurs tokens, et « — » plutôt
  qu’un prix deviné.
- **Claude Fable 5.2** dans les modèles de Claude Code. Il remplace Fable 5.1 : un projet dont le
  modèle par défaut est Fable 5.1 doit en choisir un autre pour être enregistré ; les tâches déjà
  créées gardent le leur.
- **Télémétrie au choix**, coupée par défaut et sans destination par défaut : faites pointer
  `TELEMETRY_OTLP_ENDPOINT` vers votre propre collecteur OTLP pour recevoir les démarrages, les
  battements, les pages vues et les actions — jamais de noms, de query strings, de corps de
  requête ni d’IP. [Détails](/fr/docs/security#télémétrie)

### Amélioré

- **Répondez à une tâche en échec** et elle reprend, de nouveau en revue, avec sa conversation —
  même si son worker est passé depuis à une autre tâche (les deux le partagent). Quand ce n’est pas
  possible (worker supprimé, setup en échec, aucune session), la tâche dit pourquoi.
- **Docker dans l’espace de travail vient de la feature.** Plus d’interrupteur Docker-in-Docker :
  lister la feature `docker-in-docker` donne à l’espace de travail ce qu’il lui faut, comme le
  prévoit le spec devcontainer. Les projets qui avaient l’interrupteur allumé ont reçu la feature à
  la mise à jour, sans nouvelle version ni reconstruction.
  [Détails](/fr/docs/projects#docker-dans-lespace-de-travail)

### Corrigé

- **Arrêtez puis démarrez un worker** et son `postStartCommand` rejoue ; il était sauté.
- **Resources se charge en un instant**, même avec de gros volumes Docker : les listes sont en
  direct, le CPU et la mémoire rafraîchis toutes les 15 s, et la taille des volumes toutes les
  10 minutes ou sur **Measure now**, gardée après un redémarrage.

## 2026-11-07

**Tout ce que Spunto Cloud a livré début novembre, en local**

### Nouveau

- **Mistral Vibe**, un troisième agent à côté de Claude Code et de Codex (`MISTRAL_API_KEY`).
- **Le message de l’agent s’affiche pendant qu’il l’écrit.**
- **Des tâches sans git.** Lite ne crée plus de branche, et une tâche n’a plus besoin de dépôt :
  l’agent fait une branche s’il en veut une. [Détails](/fr/docs/agents#aucun-git-imposé)
- **Dans les détails d’une tâche** : un bloc **Monitoring** (CPU et mémoire en direct, historique
  d’une heure à 7 jours), les liens et fichiers de la conversation avec les pull requests parmi
  eux, la session Claude Code (quota, serveurs MCP, skills, coût par modèle), et les liens et
  métadonnées posés par qui l’a déléguée (`?metadata[k]=v` pour filtrer les tâches).
- **Ports nommés** (un libellé et un chemin) dans le formulaire du projet, en vert dans le panneau
  Machine quand ils écoutent.
- **La couleur du dashboard** dans **Settings → Appearance**.
  [Détails](/fr/docs/configuration#dans-le-tableau-de-bord)

### Amélioré

- **Projects** devient un tableau triable, favoris en tête, avec une recherche et des raccourcis
  vers un workspace ou une tâche.
- **Park after N minutes** et **Keep awake** pendant une revue ; le compte à rebours tient après un
  redémarrage de Lite. [Détails](/fr/docs/agents#pendant-la-revue-garder-ou-garer)
