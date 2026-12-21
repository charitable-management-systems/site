// Hero background video. Plays by default (muted, inline). The button shows the
// real state. If the browser blocks autoplay (iOS Low Power Mode, data saver),
// the video starts on the visitor's first tap or click anywhere on the page.
// Visitors who ask for reduced motion get the still image and a Play button.
(function () {
  var video = document.querySelector('.hero__video');
  var toggle = document.querySelector('.hero__toggle');
  if (!video || !toggle) return;

  var clips = (video.dataset.clips || '').split(' ');
  var wanted = new URLSearchParams(location.search).get('clip');
  if (wanted && clips.indexOf(wanted) !== -1) {
    video.poster = 'video/' + wanted + '.jpg';
    video.querySelector('source').src = 'video/' + wanted + '.mp4';
    video.load();
  }
  video.parentElement.style.backgroundImage = 'url("' + video.poster + '")';

  var userPaused = false;
  function show(playing) {
    toggle.dataset.state = playing ? 'playing' : 'paused';
    toggle.textContent = playing ? 'Pause video' : 'Play video';
    toggle.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' background video');
  }
  video.addEventListener('playing', function () { show(true); });
  video.addEventListener('pause', function () { show(false); });

  function tryPlay() {
    video.muted = true;
    var p = video.play();
    if (p && p.catch) p.catch(function () { show(false); });
  }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  show(false);
  if (reduce) {
    video.removeAttribute('autoplay');
    video.pause();
  } else {
    tryPlay();
    var kick = function () {
      if (video.paused && !userPaused) tryPlay();
      ['touchend', 'click', 'keydown'].forEach(function (t) { document.removeEventListener(t, kick, true); });
    };
    ['touchend', 'click', 'keydown'].forEach(function (t) { document.addEventListener(t, kick, true); });
  }

  toggle.addEventListener('click', function (e) {
    e.stopPropagation();
    if (video.paused) { userPaused = false; tryPlay(); }
    else { userPaused = true; video.pause(); }
  });
})();
