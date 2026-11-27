/* Карти: локални WebP илюстрации от дизайн пакета (img/). Името на ролята е отделен
   HTML слой от i18n.js, затова картинките са без текст и работят на всеки език. */
(function () {
  const KNOWN = ['zeus', 'aphrodite', 'apollo', 'hades', 'demeter', 'hera', 'athena', 'poseidon', 'ares', 'hephaestus', 'hermes', 'dionysus', 'god', 'titan'];
  window.cardArt = (role) => `<img src="img/${KNOWN.includes(role) ? role : 'god'}.webp" alt="" draggable="false">`;
  window.cardBack = () => '<img src="img/back.webp" alt="" draggable="false">';
  window.preloadCards = (roles) => roles.forEach((r) => { const i = new Image(); i.src = `img/${r}.webp`; });
  window.preloadCards(['back', ...KNOWN]);
})();
