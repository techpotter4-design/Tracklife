/* LifeTrack Goals — mobile sidebar navigation repair
   Load after goals.js. Uses the existing .sidebar and dashboard.css styles. */
(() => {
  'use strict';

  const sidebar = document.getElementById('sidebar');
  const menuToggle = document.getElementById('menu-toggle');
  const closeButton = document.getElementById('sidebar-close');
  if (!sidebar || !menuToggle) return;

  let scrim = document.getElementById('goals-sidebar-scrim');
  if (!scrim) {
    scrim = document.createElement('div');
    scrim.id = 'goals-sidebar-scrim';
    scrim.className = 'mobile-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    sidebar.insertAdjacentElement('afterend', scrim);
  }

  const close = () => {
    sidebar.classList.remove('open');
    scrim.classList.remove('show');
    document.body.classList.remove('sidebar-open');
    menuToggle.setAttribute('aria-expanded', 'false');
  };

  const open = () => {
    sidebar.classList.add('open');
    scrim.classList.add('show');
    document.body.classList.add('sidebar-open');
    menuToggle.setAttribute('aria-expanded', 'true');
  };

  menuToggle.setAttribute('aria-controls', 'sidebar');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.addEventListener('click', () => {
    if (!window.matchMedia('(max-width: 850px)').matches) return;
    sidebar.classList.contains('open') ? close() : open();
  });
  window.addEventListener('resize', () => {
    if (!window.matchMedia('(max-width: 850px)').matches) close();
  });
  closeButton?.addEventListener('click', close);
  scrim.addEventListener('click', close);
  sidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', close));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
  });

  // The page's original handler also toggles this class. Keep its state aligned.
  const observer = new MutationObserver(() => {
    if (!document.body.classList.contains('sidebar-open') && sidebar.classList.contains('open')) close();
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
