# Welcome to Your Miaoda Project

## Project Info

## Project Directory

```
├── README.md # Documentation
├── components.json # Component library configuration
├── index.html # Entry file
├── package.json # Package management
├── postcss.config.js # PostCSS configuration
├── public # Static resources directory
│   ├── favicon.png # Icon
│   └── images # Image resources
├── src # Source code directory
│   ├── App.tsx # Entry file
│   ├── components # Components directory
│   ├── context # Context directory
│   ├── db # Database configuration directory
│   ├── hooks # Common hooks directory
│   ├── index.css # Global styles
│   ├── layout # Layout directory
│   ├── lib # Utility library directory
│   ├── main.tsx # Entry file
│   ├── routes.tsx # Routing configuration
│   ├── pages # Pages directory
│   ├── services # Database interaction directory
│   ├── types # Type definitions directory
├── tsconfig.app.json # TypeScript frontend configuration file
├── tsconfig.json # TypeScript configuration file
├── tsconfig.node.json # TypeScript Node.js configuration file
└── vite.config.ts # Vite configuration file
```

## Tech Stack

Vite, TypeScript, React, Supabase

## Development Guidelines

### How to edit code locally?

You can choose [VSCode](https://code.visualstudio.com/Download) or any IDE you prefer. The only requirement is to have Node.js and npm installed.

### Environment Requirements

```
# Node.js ≥ 20
# npm ≥ 10
Example:
# node -v   # v20.18.3
# npm -v    # 10.8.2
```

### Installing Node.js on Windows

```
# Step 1: Visit the Node.js official website: https://nodejs.org/, click download. The website will automatically suggest a suitable version (32-bit or 64-bit) for your system.
# Step 2: Run the installer: Double-click the downloaded installer to run it.
# Step 3: Complete the installation: Follow the installation wizard to complete the process.
# Step 4: Verify installation: Open Command Prompt (cmd) or your IDE terminal, and type `node -v` and `npm -v` to check if Node.js and npm are installed correctly.
```

### Installing Node.js on macOS

```
# Step 1: Using Homebrew (Recommended method): Open Terminal. Type the command `brew install node` and press Enter. If Homebrew is not installed, you need to install it first by running the following command in Terminal:
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
Alternatively, use the official installer: Visit the Node.js official website. Download the macOS .pkg installer. Open the downloaded .pkg file and follow the prompts to complete the installation.
# Step 2: Verify installation: Open Command Prompt (cmd) or your IDE terminal, and type `node -v` and `npm -v` to check if Node.js and npm are installed correctly.
```

### After installation, follow these steps:

```
# Step 1: Download the code package
# Step 2: Extract the code package
# Step 3: Open the code package with your IDE and navigate into the code directory
# Step 4: In the IDE terminal, run the command to install dependencies: npm i
# Step 5: In the IDE terminal, run the command to start the development server: npm run dev -- --host 127.0.0.1
# Step 6: if step 5 failed, try this command to start the development server: npx vite --host 127.0.0.1
```

### How to develop backend services?

Configure environment variables and install relevant dependencies.If you need to use a database, please use the official version of Supabase.

## Migrations de la base de données (Supabase)

Les migrations SQL sont dans `supabase/migrations/`, numérotées dans l'ordre d'exécution (`00001_...sql`, `00002_...sql`, etc.). Une seule commande applique toutes celles qui ne l'ont pas encore été, sans passer par l'éditeur SQL de Supabase :

```bash
npm run db:migrate
```

Le script `scripts/migrate.mjs` s'appuie sur le CLI officiel Supabase (`supabase db push`) et sur sa table de suivi `supabase_migrations.schema_migrations`. Il n'y a rien à installer : le CLI est téléchargé par `npx` au premier lancement (Node.js 20 ou plus).

### Commandes

| Commande | Effet |
| --- | --- |
| `npm run db:status` | Affiche l'état de chaque migration. Lecture seule. |
| `npm run db:migrate -- --dry-run` | Montre ce qui serait appliqué. Lecture seule. |
| `npm run db:migrate` | Sauvegarde les données puis applique les migrations en attente, dans l'ordre. |
| `npm run db:baseline` | À lancer une seule fois sur une base déjà migrée à la main : enregistre dans le suivi les migrations déjà présentes, sans les exécuter. |

Options : `--dry-run` (simulation), `--no-backup` (pas de sauvegarde), `--local` (base locale du CLI, demande Docker et `npx supabase start`).

### Accès à la base

Les accès viennent uniquement de variables d'environnement, jamais du code. En local, elles peuvent être placées dans un fichier `.env.migrations` (ignoré par Git), à créer à partir de `.env.migrations.example`.

| Variable | Rôle |
| --- | --- |
| `SUPABASE_PROJECT_REF` | Référence du projet Supabase. Facultative sur un poste où `npx supabase link` a été fait. |
| `SUPABASE_ACCESS_TOKEN` | Jeton d'accès personnel. Facultatif sur un poste où `npx supabase login` a été fait ; obligatoire en CI et en production. |
| `SUPABASE_DB_PASSWORD` | Facultatif : mot de passe de la base. |
| `SUPABASE_DB_URL` | À la place du projet : URL Postgres complète (base hors Supabase hébergé). |

Pour viser un autre environnement (développement, production), changez seulement ces variables : le script et les fichiers de migration sont les mêmes.

### Première mise en service sur une base existante

La base de production a été migrée à la main jusqu'ici : le suivi ne connaît donc aucune migration. Avant la première utilisation :

```bash
npm run db:status      # vérifie ce qui est déjà présent dans la base
npm run db:baseline    # enregistre ces migrations dans le suivi, sans les exécuter
npm run db:migrate     # applique ce qui reste
```

`db:baseline` contrôle la présence réelle de chaque migration historique dans la base (requêtes en lecture seule décrites dans `supabase/migrations.baseline.json`). Tant que cette étape n'est pas faite, `db:migrate` refuse de travailler plutôt que de rejouer des migrations déjà appliquées. Sur une base vide, `db:migrate` suffit.

### Ajouter une migration

1. Créez `supabase/migrations/<numéro suivant>_<nom>.sql` (même nombre de chiffres que les précédentes, par exemple `00012_ma_migration.sql`).
2. Vérifiez avec `npm run db:migrate -- --dry-run`, puis appliquez avec `npm run db:migrate`.

Une migration appliquée ne doit plus être modifiée : pour corriger, ajoutez une nouvelle migration. Si une migration dépend d'une autre, donnez-lui un numéro supérieur.

### Sécurités

- Avant toute modification, le script relit l'état réel de la base et s'arrête s'il est incohérent : migration déjà présente mais non suivie, migration suivie dont le fichier manque, numéro en double, migration plus ancienne que la dernière appliquée.
- Chaque migration s'exécute dans une transaction : en cas d'erreur elle est annulée en entier, le processus s'arrête et les suivantes ne sont pas exécutées. Après correction, `npm run db:migrate` reprend à la migration en échec.
- Une migration enregistrée dans le suivi n'est jamais exécutée une seconde fois.
- Le script ne supprime ni ne réinitialise aucune donnée. `supabase db reset` n'est jamais utilisé et ne doit pas l'être en production.
- Le rapport final liste les migrations détectées, déjà appliquées, exécutées, en échec et non exécutées. Le code de sortie est différent de zéro en cas d'arrêt ou d'échec.

### Sauvegarde et retour arrière

- Avant d'appliquer, `db:migrate` copie les données du schéma `public` dans `backups/<date>_avant_<numéro>/`, un fichier JSON par table. Ce dossier contient des données personnelles : il est ignoré par Git et ne doit pas être partagé.
- Cette copie couvre les données, pas la structure : la structure se reconstruit à partir des fichiers de migration. Pour une sauvegarde complète restaurable telle quelle, utilisez `npx supabase db dump --remote=<référence> -f sauvegarde.sql` (demande Docker) ou les sauvegardes du tableau de bord Supabase selon votre offre.
- Il n'y a pas de retour arrière automatique. Pour annuler l'effet d'une migration appliquée, écrivez une nouvelle migration qui le défait et, si des données ont été perdues, réinjectez-les depuis la sauvegarde.

## Learn More

You can also check the help documentation: Download and Building the app（ [https://intl.cloud.baidu.com/en/doc/MIAODA/s/download-and-building-the-app-en](https://intl.cloud.baidu.com/en/doc/MIAODA/s/download-and-building-the-app-en)）to learn more detailed content.
