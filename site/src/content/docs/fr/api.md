---
title: API
description: L'API HTTP de Lite — celle qu'appelle son tableau de bord — publiée en spec OpenAPI 3.1, avec une référence interactive.
group: operate
order: 5
---

Tout ce que fait le tableau de bord passe par l'API HTTP de Lite : projets, workers, tâches
déléguées, services partagés, secrets et réglages. Un script peut l'appeler de la même façon.

- **Référence interactive** : [lite.spunto.net/api](/api) — chaque opération, ses paramètres, son
  corps et ses réponses.
- **La spec** : [lite.spunto.net/openapi.json](/openapi.json), en OpenAPI 3.1, pour un générateur
  de client ou un agent.

Votre installation sert aussi les deux, pour la version qu'elle fait tourner :
`http://localhost/openapi.json` et `http://localhost/api/docs`.

## L'appeler

Il n'y a pas d'authentification : Lite tourne sur votre machine pour une seule personne, donc l'API
répond à qui atteint l'adresse sur laquelle Lite écoute (`http://localhost` par défaut). Les corps
sont en JSON, et une erreur répond `{ "error": "…" }` avec son statut.

```bash
curl -s http://localhost/api/projects
```

Les opérations marquées **Internal** sont appelées par les workers et les agents de Lite (identifiants
git, relais MCP, outils d'une tâche) ou sont une étape d'un flux OAuth. Elles sont listées pour que
rien ne manque, pas pour des scripts.

## D'où elle vient

La spec est générée depuis le code : chaque route de l'app porte sa description à côté d'elle, les
corps de requête viennent des schémas avec lesquels les routes valident, et les réponses des types
qu'elles renvoient. Elle est vérifiée à chaque changement, donc elle ne peut pas s'écarter de ce que
fait Lite. Celle publiée ici est celle de la dernière image.
