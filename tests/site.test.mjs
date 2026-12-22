import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { allTags, filterPosts, normalize } from '../src/lib.js';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const { posts } = JSON.parse(read('posts.json'));

test('posts.json : 3 à 4 articles complets avec des slugs uniques', () => {
  assert.ok(posts.length >= 3 && posts.length <= 4);
  for (const post of posts) {
    assert.match(post.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.match(post.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(post.title && post.summary);
    assert.ok(post.tags.length > 0 && post.content.length > 0);
    for (const block of post.content) {
      assert.ok(['p', 'h2', 'code', 'ul'].includes(block.type), `type inconnu : ${block.type}`);
      assert.ok(block.type === 'ul' ? block.items.length : block.text);
    }
  }
  assert.equal(new Set(posts.map((post) => post.slug)).size, posts.length);
});

test('health.json annonce un état ok', () => {
  assert.equal(JSON.parse(read('health.json')).status, 'ok');
});

test('index.html contient les points d’accroche attendus par app.js', () => {
  const html = read('index.html');
  for (const [, id] of read('app.js').matchAll(/\$\('#([\w-]+)'\)/g)) {
    assert.ok(html.includes(`id="${id}"`), `id manquant : ${id}`);
  }
});

test('les imports et fichiers chargés par app.js existent', () => {
  const source = read('app.js');
  const refs = [...source.matchAll(/from '\.\/([^']+)'|fetchJson\('([^']+)'\)/g)].map((m) => m[1] ?? m[2]);
  for (const ref of refs.filter((name) => name !== 'version.json')) {
    assert.ok(existsSync(new URL(`../src/${ref}`, import.meta.url)), `introuvable : ${ref}`);
  }
});

test('recherche insensible à la casse et aux accents', () => {
  assert.equal(normalize('Sécurité'), 'securite');
  assert.ok(filterPosts(posts, { query: 'SECURITE' }).some((p) => p.slug === 'securite-images'));
  assert.equal(filterPosts(posts, { query: 'inexistant-xyz' }).length, 0);
});

test('filtre par tag combiné à la recherche', () => {
  assert.ok(allTags(posts).includes('docker'));
  const docker = filterPosts(posts, { tag: 'docker' });
  assert.ok(docker.length > 0 && docker.every((p) => p.tags.includes('docker')));
  assert.deepEqual(filterPosts(posts, { tag: 'docker', query: 'buildx' }).map((p) => p.slug), ['cache-ci']);
});
