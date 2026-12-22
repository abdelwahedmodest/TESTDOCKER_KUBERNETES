# devops-minimal-blog

Blog statique (HTML, CSS, JavaScript sans framework) servant à tester un pipeline CI/CD de bout en bout : lint, tests, build Docker multi-stage, smoke test, publication sur GHCR.

## Prérequis

- Docker avec Compose v2 et Buildx
- Node.js 20 ou plus (pour les contrôles hors Docker)
- `curl` et un shell POSIX (Git Bash ou WSL sous Windows)

## Lancement local

Avec Docker :

```bash
docker compose up --build -d
docker compose ps                 # attendre l'état "healthy"
./scripts/smoke-test.sh           # http://localhost:8080
```

Injecter une version :

```bash
APP_VERSION=1.2.3 GIT_SHA=$(git rev-parse HEAD) docker compose up --build -d
```

Sans Docker :

```bash
npm run check                     # lint + tests + build dans dist/
python3 -m http.server 8000 -d dist
```

Ouvrir `index.html` directement depuis le disque ne fonctionne pas (modules et `fetch` exigent HTTP). Le smoke test vise Nginx : il échoue avec `http.server`, qui n'envoie ni les en-têtes ni gzip.

## Endpoints

| Chemin | Rôle |
|---|---|
| `/` | Page d'accueil ; un article s'ouvre avec `/#slug` |
| `/health.json` | Sonde de santé (HTTP 200, `"status": "ok"`) |
| `/version.json` | Version, commit et date injectés au build |
| `/posts.json` | Contenu du blog |

## Variables et secrets

| Nom | Type | Obligatoire | Usage |
|---|---|---|---|
| `GITHUB_TOKEN` | secret fourni automatiquement | oui (release) | Connexion à GHCR |
| `APP_VERSION` | argument de build | non (`dev`) | Version affichée |
| `GIT_SHA` | argument de build | non (`local`) | Commit et invalidation du cache |
| `BUILD_DATE` | argument de build | non (`unknown`) | Date dans `version.json` |
| `NODE_IMAGE`, `NGINX_IMAGE` | argument de build | non | Changer ou figer (digest) les images de base |

Aucun secret personnel à créer.

## Mettre en place le dépôt

```bash
git init -b main
git add .
git update-index --chmod=+x scripts/smoke-test.sh
git commit -m "Initial commit"
git remote add origin git@github.com:<owner>/devops-minimal-blog.git
git push -u origin main
```

Si la publication échoue avec une erreur 403 : vérifier les réglages Actions du dépôt et, si le paquet GHCR existait déjà, lui donner accès à ce dépôt (réglages du paquet, « Manage Actions access »).

## Simuler les workflows

**CI sur une pull request**

```bash
git switch -c test/ci
# modifier un titre dans src/posts.json
git commit -am "test: pipeline CI"
git push -u origin test/ci
gh pr create --fill
gh pr checks --watch
```

**Vérifier que la CI bloque** : casser `src/posts.json` (virgule en trop), pousser, et constater l'échec du job « Lint, tests et audit ».

**Release par tag**

```bash
git switch main && git pull
git tag v0.1.0
git push origin v0.1.0
gh run watch
docker run --rm -p 8080:80 ghcr.io/<owner>/devops-minimal-blog:0.1.0
```

`<owner>` s'écrit en minuscules. Un paquet GHCR est privé à sa création : faire `docker login ghcr.io` ou changer sa visibilité.

**Release manuelle** (le fichier du workflow doit être sur la branche par défaut) :

```bash
gh workflow run release-container.yml -f version=0.0.1-test
```

**En local avec [act](https://github.com/nektos/act)** : `act pull_request -j quality`. Le cache GHA, l'attestation et GHCR ne se reproduisent pas fidèlement en local.

## Choix de sécurité

- Actions épinglées par SHA (mises à jour proposées par Dependabot).
- Permissions en lecture seule par défaut. Le job de publication ajoute `packages: write`, plus `id-token: write` et `attestations: write` pour l'attestation.
- Conteneur exécuté avec l'utilisateur `nginx`. Docker autorise ce cas sur le port 80 ; sur une plateforme qui l'interdit (certains clusters Kubernetes), passer `nginx.conf`, `EXPOSE` et le healthcheck sur le port 8080.
- Le scan Trivy du dépôt **bloque** la CI (HIGH/CRITICAL). Les scans d'image sont **informatifs** (`continue-on-error`) : lire leurs journaux.
- L'attestation est non bloquante. Elle n'est pas disponible sur tous les forfaits pour les dépôts privés.

Vérifier l'attestation d'une image publiée :

```bash
gh attestation verify oci://ghcr.io/<owner>/devops-minimal-blog:0.1.0 --owner <owner>
```

## Nettoyage

```bash
docker compose down --rmi local --volumes --remove-orphans
docker rm -f blog 2>/dev/null || true
docker image rm devops-minimal-blog:ci devops-minimal-blog:verify 2>/dev/null || true
docker builder prune -f           # cache de build de toute la machine
rm -rf dist
git tag -d v0.1.0 && git push origin :refs/tags/v0.1.0
```
