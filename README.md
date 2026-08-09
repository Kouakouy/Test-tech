# test-tech — page d'accueil candidat (connectée à MongoDB Atlas)

Page que le candidat visite avant de démarrer le test. Elle enregistre
`fullname`, `email` et `testId` dans MongoDB Atlas dès que le candidat
soumet le formulaire, ce qui te permet de relier son identité à sa session
de test au moment de la correction.

## 1. Créer le cluster MongoDB Atlas

1. Sur [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas), crée un
   compte puis un cluster gratuit (M0).
2. **Database Access** : crée un utilisateur avec mot de passe.
3. **Network Access** : autorise l'accès depuis ton hébergeur (`0.0.0.0/0`
   en test, une IP/CIDR précis en prod si ton hébergeur le permet).
4. **Database > Connect > Drivers > Node.js** : copie la chaîne de
   connexion (`mongodb+srv://...`).

## 2. Configurer le projet

```bash
cp .env.local.example .env.local
```

Renseigne dans `.env.local` :
- `MONGODB_URI` — la chaîne de connexion copiée à l'étape précédente
- `MONGODB_DB` — nom de la base (`test_tech` par défaut, créée automatiquement)
- `ADMIN_SECRET` — une valeur aléatoire pour protéger la liste des candidats

```bash
npm install
npm run setup:indexes   # crée l'index unique sur testId
npm run dev             # http://localhost:3000
```

## 3. Vérifier

Remplis le formulaire sur `http://localhost:3000`. Le document doit
apparaître dans Atlas sous `test_tech.candidates` :

```json
{
  "fullname": "Aïcha Koffi",
  "email": "aicha@exemple.com",
  "testId": "TT-4K9X-AICHA",
  "status": "started",
  "startedAt": "2026-08-09T00:40:00.000Z"
}
```

## 4. Consulter la liste des candidats

Rends-toi sur `https://ton-domaine.com/admin`, saisis la valeur de
`ADMIN_SECRET`, et tu obtiens la liste des candidats avec leur nom, email,
Test ID, statut et heure de démarrage — avec un bouton pour rafraîchir.

(L'API `GET /api/candidates` reste aussi accessible directement avec le
header `x-admin-secret` si tu veux l'interroger par script.)

## 5. Déploiement

Le plus simple est Vercel (le projet est un Next.js standard) :

```bash
npm i -g vercel
vercel
```

Ajoute ensuite `MONGODB_URI`, `MONGODB_DB` et `ADMIN_SECRET` dans
Project Settings > Environment Variables sur Vercel, puis redéploie.

## Aller plus loin

- Le statut `in_progress` / `submitted` est déjà remonté automatiquement
  depuis le wrapper `test-tech` (côté candidat), via
  `PATCH /api/candidates/:testId` — voir la section suivante pour
  l'activer.
- Ajouter une petite page `/admin` protégée par mot de passe listant les
  candidats et leur statut, plutôt que de passer par `curl`. ✅ Fait —
  disponible sur `/admin`.

## 6. Activer la remontée de statut en direct

Le projet du test technique (`technical-test/bin/ton-agent.js`) envoie un
`PATCH` vers cette app à deux moments : quand le candidat lance l'agent
(`in_progress`) et quand il quitte sa session (`submitted`). Pour
l'activer, une fois cette app déployée, ouvre
`technical-test/bin/ton-agent.js` et renseigne l'URL de déploiement :

```js
const API_BASE_URL = (process.env.TEST_API_URL || "https://ton-app.vercel.app").replace(/\/$/, "");
```

Ou, plus simple, exporte `TEST_API_URL` dans l'environnement avant de
packager le dépôt de test à distribuer aux candidats — inutile que le
candidat configure quoi que ce soit lui-même.

Cette route (`PATCH /api/candidates/:testId`) n'est volontairement pas
protégée par `ADMIN_SECRET` : elle tourne sur la machine du candidat, donc
exiger ce secret l'exposerait à tout le monde. La sécurité repose sur le
`testId` lui-même, un identifiant aléatoire à usage unique qui ne permet
de modifier que le statut de ce candidat précis — rien de plus sensible
n'est accessible par cette route.

## 7. Consulter le log de session d'un candidat

Le même wrapper envoie aussi le contenu complet du log
(`POST /api/sessions`) à la fin de la session. Depuis `/admin`, clique sur
"voir le log" sur la ligne d'un candidat pour l'afficher, avec un bouton
pour le télécharger. Le log reste aussi en local chez le candidat
(`.session-<ID>.log`) en secours si l'envoi réseau échoue.

## 8. Sécurité — ce qui est en place et ce qui reste à ta charge

**En place :**
- Rate-limit (5 requêtes / 10 min / IP) sur `POST /api/candidates`, basé
  sur une collection Mongo à expiration automatique (`lib/rateLimit.ts`)
- Dédoublonnage par email : un candidat qui revient récupère son `testId`
  existant plutôt que d'en créer un nouveau
- `POST /api/sessions` plafonné à 3 Mo et n'accepte que les `testId`
  correspondant à un candidat déjà inscrit
- `GET /api/candidates` et `GET /api/sessions/:testId` protégés par
  `ADMIN_SECRET`

**À ta charge, avant une vraie mise en production :**
- **Network Access sur Atlas** : `0.0.0.0/0` est pratique en développement
  mais expose ta base à tout Internet si tes identifiants fuitent un jour.
  Restreins aux IP sortantes de to  n hébergeur si possible, ou crée un
  utilisateur Mongo dédié avec des droits strictement limités à la base
  `test_tech` (jamais un utilisateur admin du cluster).
- **`ADMIN_SECRET`** : change la valeur par défaut, garde-la hors du
  dépôt Git (elle est déjà dans `.env.local`, ignoré par `.gitignore` —
  vérifie juste que tu ne l'as pas commitée ailleurs).

## 9. Tests

```bash
npm test
```

Couvre la validation des routes `candidates` (champs requis, email
invalide, rate-limit, dédoublonnage par email, statuts autorisés) via des
mocks de la connexion Mongo — pas besoin d'un vrai cluster pour lancer les
tests.

## 10. Scaffolds des projets de test

`public/scaffolds/` contient les archives zip des projets de test
(`nextjs.zip` pour l'instant), servies statiquement par Next.js sur
`/scaffolds/nextjs.zip` dès le déploiement — rien à configurer, c'est du
contenu statique standard. C'est ce que le CLI `test-tech` télécharge
automatiquement au premier lancement d'un candidat.

À chaque fois que tu modifies le bug/la fonctionnalité dans
`technical-test/` (dossier sibling de celui-ci), régénère le zip avec :

```bash
npm run package-scaffold
```

Par défaut ça lit `../technical-test`. Pour un autre chemin ou une autre
stack :

```bash
npm run package-scaffold -- --src=../mon-projet-flutter --stack=flutter
```

Exclut automatiquement `node_modules`, `.next`, `.git`, `bin`,
`package-lock.json` et les `.session-*.log`. N'oublie pas de redéployer
ensuite pour que le changement soit en ligne.
