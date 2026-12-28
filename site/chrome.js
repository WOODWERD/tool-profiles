// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
//
// The theme switch and the All tools menu.
// A plain script, so the saved theme is on before the rest of the page loads.
{
  const THEME_KEY = 'toolprofiles.theme';
  const themeButtons = document.querySelectorAll('[data-theme-set]');

  const savedTheme = () => {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch {
      return null;
    }
  };

  function setTheme(choice) {
    const theme = ['light', 'dark'].includes(choice) ? choice : 'auto';
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // storage is off, so the choice lasts until the page closes
    }
    for (const button of themeButtons) button.setAttribute('aria-pressed', String(button.dataset.themeSet === theme));
  }

  for (const button of themeButtons) button.onclick = () => setTheme(button.dataset.themeSet);
  setTheme(savedTheme());

  // The menu opens and closes without a script. This only closes it from outside.
  const menu = document.getElementById('toolkit');
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });
}
