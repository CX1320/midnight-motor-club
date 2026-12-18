(() => {
  'use strict';
  const shell = document.getElementById('mmc-shell');
  const toggle = document.getElementById('options-toggle');
  const panel = document.getElementById('options-panel');
  const close = () => { panel.hidden = true; toggle.setAttribute('aria-expanded','false'); };
  const open = () => { panel.hidden = false; toggle.setAttribute('aria-expanded','true'); };
  toggle.addEventListener('click', () => panel.hidden ? open() : close());
  document.addEventListener('click', event => {
    if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { close(); toggle.focus(); }
  });
  window.MMCMenu = {
    setScene(name) { shell.dataset.scene = name; close(); },
    isOpen() { return !panel.hidden; }
  };
})();
