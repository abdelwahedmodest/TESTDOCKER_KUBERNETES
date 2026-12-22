// Chargé de façon synchrone dans <head> pour éviter un flash du mauvais thème.
(() => {
  let stored = null;
  try {
    stored = localStorage.getItem('theme');
  } catch {
    // Stockage indisponible : on suit la préférence système.
  }
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme =
    stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light';
})();
