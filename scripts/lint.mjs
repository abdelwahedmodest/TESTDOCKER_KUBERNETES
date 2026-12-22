// Lint léger sans dépendance : syntaxe JS/JSON, équilibre CSS, structure HTML.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const errors = [];
const files = ['src', 'scripts', 'tests'].flatMap((dir) => readdirSync(dir).map((name) => join(dir, name)));
files.push('package.json');
const read = (file) => readFileSync(file, 'utf8');

for (const file of files) {
  if (/\.m?js$/.test(file)) {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (error) {
      errors.push(`${file}: ${error.stderr.toString().trim()}`);
    }
  }

  if (file.endsWith('.json')) {
    try {
      JSON.parse(read(file));
    } catch (error) {
      errors.push(`${file}: ${error.message}`);
    }
  }

  if (file.endsWith('.css')) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'/g, '');
    let depth = 0;
    for (const char of css) {
      if (char === '{') depth += 1;
      if (char === '}') depth -= 1;
      if (depth < 0) break;
    }
    if (depth !== 0) errors.push(`${file}: accolades non équilibrées`);
  }

  if (file.endsWith('.html')) {
    const html = read(file);
    const require = (pattern, message) => pattern.test(html) || errors.push(`${file}: ${message}`);
    require(/^<!doctype html>/i, 'doctype manquant');
    require(/<html[^>]+lang="/, 'attribut lang manquant');
    require(/<meta[^>]+name="viewport"/, 'meta viewport manquante');
    require(/<title>[^<]+<\/title>/, 'titre manquant');
    require(/<main[\s>]/, 'élément <main> manquant');

    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicates.length) errors.push(`${file}: id en double : ${duplicates.join(', ')}`);

    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
      if (!/\salt=/.test(tag)) errors.push(`${file}: image sans alt : ${tag}`);
    }
    for (const [, ref] of html.matchAll(/\s(?:src|href)="([^"#:?]+)(?:\?[^"]*)?"/g)) {
      if (!existsSync(join('src', ref))) errors.push(`${file}: fichier référencé introuvable : ${ref}`);
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Lint OK (${files.length} fichiers).`);
