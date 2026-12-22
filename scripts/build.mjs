// Copie src/ vers dist/ et injecte la version (version.json, meta, ?v= sur les assets).
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const version = process.env.APP_VERSION || 'dev';
const commit = process.env.GIT_SHA || 'local';
const buildDate = process.env.BUILD_DATE || 'unknown';

// La version finit dans du HTML et des URL : on n'accepte qu'un jeu de caractères sûr.
for (const [name, value] of Object.entries({ APP_VERSION: version, GIT_SHA: commit })) {
  if (!/^[\w.+-]{1,128}$/.test(value)) {
    console.error(`${name} invalide : ${JSON.stringify(value)}`);
    process.exit(1);
  }
}

const assetId = encodeURIComponent(commit === 'local' ? version : commit.slice(0, 12));

rmSync('dist', { recursive: true, force: true });
cpSync('src', 'dist', { recursive: true });

function rewrite(file, replacements) {
  let text = readFileSync(file, 'utf8');
  for (const [search, replacement] of replacements) {
    if (!text.includes(search)) throw new Error(`${file}: motif introuvable : ${search}`);
    text = text.replace(search, replacement);
  }
  writeFileSync(file, text);
}

rewrite('dist/index.html', [
  ['name="app-version" content="dev"', `name="app-version" content="${version}"`],
  ['href="styles.css"', `href="styles.css?v=${assetId}"`],
  ['src="theme.js"', `src="theme.js?v=${assetId}"`],
  ['src="app.js"', `src="app.js?v=${assetId}"`],
]);
rewrite('dist/app.js', [["from './lib.js'", `from './lib.js?v=${assetId}'`]]);
writeFileSync('dist/version.json', `${JSON.stringify({ version, commit, buildDate }, null, 2)}\n`);

console.log(`Build OK : dist/ (version ${version}, commit ${commit}).`);
