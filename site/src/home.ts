// The home page (/ and /fr): an edition in the brand kit's vocabulary (`@spunto/brand-kit/home`), but ours.
// It changes here, without a release of the kit: the words (English and French), the order of the sections, the
// figures — written whole, each with its source. The kit only provides the sections and how they are drawn (hero,
// roster, ways, command, compare, faq, family, cta…: `HomeSection`), the 3D modules (`scene`) and the `lite` paint.
// The build runs it through the kit's `checkEdition` (both languages, sources, real modules): an error stops it
// (astro.config.mjs, scripts/check-home.ts). Internal links are written without `/fr`: components/Home.tsx adds it.
// `*stars*`: the words in the signal colour.

import type { HomeEdition } from "@spunto/brand-kit/home"

export const HOME: HomeEdition = {
  id: "lite-home",
  name: "Établi",
  note: "The home of lite.spunto.net, copied from the brand kit's edition “Établi” (lite-2026-11-etabli, @spunto/brand-kit 0.17.0) on 2026-12-04 and changed here since.",
  product: "lite",
  date: "2026-12-04",
  sections: [
    {
      id: "hero",
      kind: "hero",
      layout: "split",
      theme: "night",
      kicker: { en: "Spunto Lite", fr: "Spunto Lite" },
      title: {
        en: "A sandbox for every agent. *On your machine.*",
        fr: "Une sandbox par agent. *Sur votre machine.*",
      },
      lede: {
        en: "One Docker container. Each agent gets a throwaway workspace with its own secrets, its own tools and its own ports. Free, open source, no account: everything runs on your Docker.",
        fr: "Un seul conteneur Docker. Chaque agent a son espace de travail jetable, avec ses secrets, ses outils et ses ports. Gratuit, open source, sans compte : tout tourne sur votre Docker.",
      },
      actions: [
        { label: { en: "Install it", fr: "L’installer" }, href: "/docs/installation" },
        {
          label: { en: "GitHub", fr: "GitHub" },
          href: "https://github.com/spuntodotnet/spunto-lite",
          variant: "ghost",
        },
      ],
      scene: { module: "diorama" },
    },
    {
      id: "why",
      kind: "roster",
      theme: "paper",
      title: { en: "Each agent in *its own box*.", fr: "Chaque agent dans *sa boîte*." },
      lede: {
        en: "You wouldn’t give every employee the same keys. In Spunto Lite, one project per role: what it may touch, the agent it runs, the services it reaches.",
        fr: "Vous ne donnez pas les mêmes clés à tous vos employés. Dans Spunto Lite, un projet par rôle : ce qu’il peut toucher, l’agent qui y travaille, les services qu’il joint.",
      },
      portLabel: { en: "its .localhost address", fr: "son adresse .localhost" },
      badges: [
        {
          role: { en: "Front-end", fr: "Front-end" },
          harness: "claude",
          model: "claude-opus-5-5",
          rows: [
            { label: { en: "Repository", fr: "Dépôt" }, value: "git@github.com:acme/web.git" },
            { label: { en: "Secrets", fr: "Secrets" }, value: "STRIPE_TEST_KEY" },
            { label: { en: "Services", fr: "Services" }, value: "postgres" },
            { label: { en: "MCP", fr: "MCP" }, value: "Linear" },
            {
              label: { en: "Production", fr: "Production" },
              value: "PROD_DATABASE_URL",
              denied: true,
            },
          ],
          port: "3000",
        },
        {
          role: { en: "Review", fr: "Relecture" },
          harness: "codex",
          model: "gpt-5.5",
          rows: [
            { label: { en: "Repository", fr: "Dépôt" }, value: "git@github.com:acme/web.git" },
            { label: { en: "Secrets", fr: "Secrets" }, value: "STRIPE_TEST_KEY", denied: true },
            {
              label: { en: "Production", fr: "Production" },
              value: "PROD_DATABASE_URL",
              denied: true,
            },
          ],
        },
        {
          role: { en: "Data", fr: "Données" },
          harness: "mistral",
          rows: [
            {
              label: { en: "Repository", fr: "Dépôt" },
              value: "git@gitlab.acme.lan:data/api.git",
            },
            { label: { en: "Secrets", fr: "Secrets" }, value: "STAGING_DATABASE_URL" },
            { label: { en: "Services", fr: "Services" }, value: "postgres, elasticsearch" },
            {
              label: { en: "Production", fr: "Production" },
              value: "PROD_DATABASE_URL",
              denied: true,
            },
          ],
          port: "8080",
        },
      ],
      points: [
        {
          title: { en: "*Its rights*, nothing more.", fr: "*Ses droits*, rien de plus." },
          text: {
            en: "Its repository, its secrets, its MCP servers. What it isn’t given, it doesn’t see.",
            fr: "Son dépôt, ses secrets, ses serveurs MCP. Ce qu’on ne lui donne pas, il ne le voit pas.",
          },
        },
        {
          title: { en: "*Its harness*, its model.", fr: "*Son harnais*, son modèle." },
          text: {
            en: "Claude Code, Codex or Mistral Vibe, on your own API keys: each task picks its own.",
            fr: "Claude Code, Codex ou Mistral Vibe, sur vos propres clés d’API : chaque tâche choisit le sien.",
          },
        },
        {
          title: { en: "*One Postgres* for all.", fr: "*Un Postgres* pour tous." },
          text: {
            en: "Declare a service once: every workspace of every project reaches it at its name.",
            fr: "Déclarez un service une fois : chaque espace de travail de chaque projet le joint à son nom.",
          },
        },
        {
          title: { en: "*Its ports*, at an address.", fr: "*Ses ports*, à une adresse." },
          text: {
            en: "What it starts opens at worker-<id>-<port>.localhost, for you as for it.",
            fr: "Ce qu’il lance s’ouvre à worker-<id>-<port>.localhost, pour vous comme pour lui.",
          },
        },
        {
          title: { en: "*Your SSH key*, anywhere.", fr: "*Votre clé SSH*, partout." },
          text: {
            en: "A repository is a clone URL: git push keeps your identity, on any host your key reaches.",
            fr: "Un dépôt, c’est une URL de clone : git push garde votre identité, chez n’importe quel hébergeur que votre clé atteint.",
          },
        },
        {
          title: { en: "*Throwaway*, really.", fr: "*Jetable*, vraiment." },
          text: {
            en: "Break a workspace, delete it, launch another. Shared caches stay, nothing piles up on your laptop.",
            fr: "Cassez un espace, supprimez-le, relancez-en un autre. Les caches partagés restent, rien ne s’entasse sur votre portable.",
          },
        },
      ],
    },
    {
      id: "ways",
      kind: "ways",
      theme: "night",
      title: { en: "Three ways to *work with it*.", fr: "Trois façons de *s’en servir*." },
      lede: {
        en: "Hand a task to an agent, open the workspace in your browser, or take the terminal yourself.",
        fr: "Confiez une tâche à un agent, ouvrez l’espace dans votre navigateur, ou prenez le terminal vous-même.",
      },
      items: [
        {
          kicker: { en: "Agents", fr: "Agents" },
          title: { en: "Hand it *a task*.", fr: "Confiez-lui *une tâche*." },
          text: {
            en: "Watch it type, answer it or interrupt it, read the diff, then Accept or Drop.",
            fr: "Regardez-le taper, répondez-lui ou interrompez-le, lisez le diff, puis Accept ou Drop.",
          },
          chat: [
            {
              from: "you",
              text: {
                en: "Fix the login that breaks on Safari.",
                fr: "Corrige la connexion qui casse sur Safari.",
              },
            },
            {
              from: "agent",
              text: {
                en: "Found it: a cookie set without SameSite. Fixed, *the diff is ready*.",
                fr: "Trouvé : un cookie posé sans SameSite. Corrigé, *le diff est prêt*.",
              },
            },
          ],
        },
        {
          kicker: { en: "IDE", fr: "IDE" },
          title: { en: "An IDE, *in your browser*.", fr: "Un IDE, *dans votre navigateur*." },
          text: {
            en: "Open IDE, and it’s there, opened on /workspace, nothing to install on your machine.",
            fr: "Open IDE, et il est là, ouvert sur /workspace, rien à installer sur votre machine.",
          },
          code: "open http://worker-<id>.localhost",
        },
        {
          kicker: { en: "Terminal", fr: "Terminal" },
          title: { en: "A terminal *that won’t die*.", fr: "Un terminal *increvable*." },
          text: {
            en: "Close the tab, the build goes on. Come back, the screen is where you left it.",
            fr: "Fermez l’onglet, le build continue. Revenez, l’écran est là où vous l’avez laissé.",
          },
          code: "npm run build",
        },
      ],
    },
    {
      id: "run",
      kind: "command",
      theme: "paper",
      title: { en: "Installed in *one line*.", fr: "Installé en *une ligne*." },
      lede: {
        en: "Then open http://localhost. There is no account to create.",
        fr: "Ouvrez ensuite http://localhost. Il n’y a pas de compte à créer.",
      },
      command: "docker run -d --name spunto-lite --restart unless-stopped -p 80:80 \\\n  -e DATA_ENCRYPTION_KEY=\"$(openssl rand -hex 32)\" \\\n  -v /var/run/docker.sock:/var/run/docker.sock \\\n  -v \"$HOME/.ssh:/host-ssh:ro\" \\\n  -v spunto-lite-ssh-agent:/run/spunto-ssh-agent \\\n  -v spunto-lite-data:/app/data \\\n  ghcr.io/spuntodotnet/spunto-lite:latest",
      caption: {
        en: "keep the encryption key: the same one every time you recreate the container",
        fr: "gardez la clé de chiffrement : la même à chaque fois que vous recréez le conteneur",
      },
    },
    {
      id: "vs",
      kind: "compare",
      theme: "night",
      title: { en: "Lite or *Cloud*?", fr: "Lite ou *Cloud* ?" },
      lede: {
        en: "Same agents, same screens. The difference is where the boxes run.",
        fr: "Mêmes agents, mêmes écrans. La différence, c’est où tournent les boîtes.",
      },
      them: { en: "Spunto Cloud", fr: "Spunto Cloud" },
      us: { en: "Spunto Lite", fr: "Spunto Lite" },
      rows: [
        {
          label: { en: "Where it runs", fr: "Où ça tourne" },
          them: { en: "On our servers", fr: "Sur nos serveurs" },
          us: { en: "On your machine, amd64 or arm64", fr: "Sur votre machine, amd64 ou arm64" },
        },
        {
          label: { en: "A box is", fr: "Une boîte, c’est" },
          them: {
            en: "A Firecracker microVM, its own kernel",
            fr: "Une microVM Firecracker, son propre noyau",
          },
          us: { en: "A Docker container on your daemon", fr: "Un conteneur Docker sur votre démon" },
        },
        {
          label: { en: "Price", fr: "Prix" },
          them: { en: "By the minute, on the RAM that runs", fr: "À la minute, sur la RAM qui tourne" },
          us: { en: "Free, MIT", fr: "Gratuit, MIT" },
        },
        {
          label: { en: "Account", fr: "Compte" },
          them: { en: "A Spunto account", fr: "Un compte Spunto" },
          us: { en: "None", fr: "Aucun" },
        },
        {
          label: { en: "Laptop closed", fr: "Ordinateur fermé" },
          them: { en: "Your agents keep going", fr: "Vos agents continuent" },
          us: { en: "Everything stops with it", fr: "Tout s’arrête avec lui" },
        },
        {
          label: { en: "Agents", fr: "Agents" },
          them: { en: "Claude Code, Codex, Mistral Vibe", fr: "Claude Code, Codex, Mistral Vibe" },
          us: { en: "The same three, on your keys", fr: "Les trois mêmes, sur vos clés" },
        },
      ],
      source: "spuntodotnet/spunto-lite README and docs (read 2026-11-09); Spunto Cloud: docs/sandboxes.md, billing rates.ts",
    },
    {
      id: "fine-print",
      kind: "faq",
      theme: "paper",
      title: { en: "We’ve been asked.", fr: "On nous a posé la question." },
      items: [
        {
          q: { en: "Is there a login screen?", fr: "Y a-t-il un écran de connexion ?" },
          a: {
            en: "No. Anyone who can reach Lite's port controls it, and Lite holds your Docker socket. Keep it on localhost; never on the open internet.",
            fr: "Non. Quiconque joint le port de Lite le contrôle, et Lite tient votre socket Docker. Gardez-le sur localhost ; jamais sur l’internet ouvert.",
          },
        },
        {
          q: { en: "Does it phone home?", fr: "Est-ce qu’il appelle la maison ?" },
          a: {
            en: "No telemetry. The only outbound traffic is what you cause: pulling images and features, the extension gallery, your git remotes, your agents' providers and your MCP servers.",
            fr: "Aucune télémétrie. Le seul trafic sortant est celui que vous provoquez : images et features tirées, galerie d’extensions, vos remotes git, les fournisseurs de vos agents et vos serveurs MCP.",
          },
        },
        {
          q: { en: "Which machines?", fr: "Quelles machines ?" },
          a: {
            en: "Any with Docker: the image is built for amd64 and arm64. MIT licensed.",
            fr: "Toute machine avec Docker : l’image est construite pour amd64 et arm64. Sous licence MIT.",
          },
        },
      ],
    },
    {
      id: "family",
      kind: "family",
      theme: "night",
      title: { en: "Same universe, *different tools*.", fr: "Même univers, *outils différents*." },
      lede: {
        en: "The other Spunto products, each in its own colours. Same type, same grid.",
        fr: "Les autres produits Spunto, chacun dans ses couleurs. Même typo, même grille.",
      },
      products: [
        "cloud",
        "sandbox",
        "agents",
        "traces",
        "boiler",
        "cms",
        "desktop",
        "ci",
        "search",
        "ds",
        "foyer",
      ],
    },
    {
      id: "end",
      kind: "cta",
      theme: "signal",
      title: { en: "Break one. *Launch another.*", fr: "Cassez-en un. *Relancez-en un autre.*" },
      lede: {
        en: "MIT · amd64 and arm64 · no telemetry",
        fr: "MIT · amd64 et arm64 · aucune télémétrie",
      },
      actions: [
        { label: { en: "Install it", fr: "L’installer" }, href: "/docs/installation" },
        {
          label: { en: "GitHub", fr: "GitHub" },
          href: "https://github.com/spuntodotnet/spunto-lite",
          variant: "ghost",
        },
      ],
    },
  ],
}
