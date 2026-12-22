import { allTags, filterPosts } from './lib.js';

const $ = (selector) => document.querySelector(selector);

const ui = {
  listView: $('#list-view'),
  listTitle: $('#list-title'),
  postView: $('#post-view'),
  posts: $('#posts'),
  tags: $('#tags'),
  search: $('#search'),
  status: $('#status'),
  retry: $('#retry'),
  themeToggle: $('#theme-toggle'),
  version: $('#version'),
};

const state = { posts: [], loaded: false, tag: null, query: '' };
const siteTitle = document.title;

/** Crée un élément. Le texte passe par textContent : aucune injection HTML possible. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} sur ${url}`);
  return response.json();
}

const formatDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });

/* ---------- Liste ---------- */

function renderTags() {
  const buttons = [null, ...allTags(state.posts)].map((tag) => {
    const button = el('button', { type: 'button', className: 'tag', textContent: tag ?? 'Tous' });
    button.setAttribute('aria-pressed', String(state.tag === tag));
    button.addEventListener('click', () => {
      state.tag = tag;
      for (const other of ui.tags.children) other.setAttribute('aria-pressed', String(other === button));
      renderList();
    });
    return button;
  });
  ui.tags.replaceChildren(...buttons);
}

function renderList() {
  const visible = filterPosts(state.posts, state);
  ui.posts.replaceChildren(
    ...visible.map((post) =>
      el(
        'li',
        { className: 'card' },
        el('h2', {}, el('a', { href: `#${post.slug}`, textContent: post.title })),
        el('time', { dateTime: post.date, textContent: formatDate(post.date) }),
        el('p', { textContent: post.summary }),
        el('p', { className: 'meta', textContent: post.tags.join(' · ') }),
      ),
    ),
  );
  ui.status.textContent = visible.length
    ? `${visible.length} article${visible.length > 1 ? 's' : ''}`
    : 'Aucun article ne correspond à votre recherche.';
}

/* ---------- Article et routage #slug ---------- */

function renderBlock(block) {
  switch (block.type) {
    case 'h2':
      return el('h2', { textContent: block.text });
    case 'code':
      return el('pre', { tabIndex: 0 }, el('code', { textContent: block.text }));
    case 'ul':
      return el('ul', {}, ...block.items.map((item) => el('li', { textContent: item })));
    default:
      return el('p', { textContent: block.text });
  }
}

function currentSlug() {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return location.hash.slice(1);
  }
}

function route({ moveFocus = true } = {}) {
  if (!state.loaded) return;
  const slug = currentSlug();
  const post = state.posts.find((item) => item.slug === slug);

  ui.listView.hidden = Boolean(slug);
  ui.postView.hidden = !slug;

  if (!slug) {
    document.title = siteTitle;
    if (moveFocus) ui.listTitle.focus();
    return;
  }

  const title = el('h1', { tabIndex: -1, textContent: post ? post.title : 'Article introuvable' });
  const back = el('p', {}, el('a', { href: '#', textContent: '← Tous les articles' }));
  const body = post
    ? [
        el('p', { className: 'meta', textContent: `${formatDate(post.date)} · ${post.tags.join(' · ')}` }),
        ...post.content.map(renderBlock),
      ]
    : [el('p', { textContent: `Aucun article ne correspond à « ${slug} ».` })];

  ui.postView.replaceChildren(back, title, ...body);
  document.title = `${post ? post.title : 'Introuvable'} · ${siteTitle}`;
  window.scrollTo(0, 0);
  if (moveFocus) title.focus();
}

/* ---------- Chargement ---------- */

async function loadPosts() {
  ui.retry.hidden = true;
  ui.status.classList.remove('error');
  ui.status.textContent = 'Chargement des articles…';
  try {
    const data = await fetchJson('posts.json');
    if (!Array.isArray(data.posts)) throw new Error('posts.json : tableau "posts" absent');
    state.posts = [...data.posts].sort((a, b) => b.date.localeCompare(a.date));
    state.loaded = true;
    renderTags();
    renderList();
    route({ moveFocus: false });
  } catch (error) {
    console.error(error);
    ui.status.classList.add('error');
    ui.status.textContent = 'Impossible de charger les articles. Vérifiez la connexion puis réessayez.';
    ui.retry.hidden = false;
  }
}

async function loadVersion() {
  const fallback = $('meta[name="app-version"]')?.content ?? 'dev';
  ui.version.textContent = fallback;
  try {
    const { version, commit } = await fetchJson('version.json');
    ui.version.textContent = commit && commit !== 'local' ? `${version} (${commit.slice(0, 7)})` : version;
  } catch {
    // En développement, version.json n'existe pas : la balise meta suffit.
  }
}

/* ---------- Thème ---------- */

function syncThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  ui.themeToggle.setAttribute('aria-pressed', String(dark));
}

ui.themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    // Le thème reste appliqué pour cette page.
  }
  syncThemeButton();
});

// Le lien d'évitement ne doit pas être interprété comme une route #slug.
$('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  $('#contenu').focus();
});

ui.search.addEventListener('input', () => {
  state.query = ui.search.value;
  if (state.loaded) renderList();
});
ui.retry.addEventListener('click', loadPosts);
window.addEventListener('hashchange', () => route());

syncThemeButton();
loadVersion();
loadPosts();
