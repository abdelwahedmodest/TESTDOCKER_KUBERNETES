// Fonctions pures, sans DOM : testables avec `node --test`.

/** Minuscules et sans accents, pour une recherche tolérante. */
export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

export function allTags(posts) {
  return [...new Set(posts.flatMap((post) => post.tags))].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Filtre par tag (exact) puis par mots-clés (tous les mots doivent être présents). */
export function filterPosts(posts, { query = '', tag = null } = {}) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return posts.filter((post) => {
    if (tag && !post.tags.includes(tag)) return false;
    const haystack = normalize(
      [post.title, post.summary, ...post.tags, ...post.content.map((b) => b.text ?? b.items.join(' '))].join(' '),
    );
    return words.every((word) => haystack.includes(word));
  });
}
