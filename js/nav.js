// Mobile menu: one bar with the logo and a Menu button that opens a drop-down
// panel. Closes on a link, on Escape, or on a tap outside the header.
(function () {
  var header = document.querySelector('.masthead');
  var toggle = header && header.querySelector('.nav-toggle');
  if (!toggle) return;
  var label = toggle.querySelector('.nav-toggle__label');

  function isOpen() { return toggle.getAttribute('aria-expanded') === 'true'; }
  function set(open) {
    header.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Close' : 'Menu';
  }

  toggle.addEventListener('click', function () { set(!isOpen()); });
  header.querySelectorAll('#site-nav a').forEach(function (a) {
    a.addEventListener('click', function () { set(false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) { set(false); toggle.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (isOpen() && !header.contains(e.target)) set(false);
  });
})();
