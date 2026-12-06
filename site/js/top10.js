/* Top 10 Drivers posters (2026-12-05): every weekly poster, newest first,
   for every union member. The posters come from api/top10.php (they name
   members, so they are not in the public repo or the web root); a new one is
   added each week by tools/top10-weekly.sh. Videos play only while on screen. */
(function () {
  const $ = function (id) { return document.getElementById(id); };
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  function fmtRange(from, to) {
    const a = from.split('-').map(Number), b = to.split('-').map(Number);
    return a[1] === b[1]
      ? MONTHS[a[1] - 1] + ' ' + a[2] + ' – ' + b[2]
      : MONTHS[a[1] - 1] + ' ' + a[2] + ' – ' + MONTHS[b[1] - 1] + ' ' + b[2];
  }
  const asset = function (name) { return 'api/top10.php?asset=' + encodeURIComponent(name); };

  function card(p, featured) {
    const totals = p.hours.toFixed(1) + ' hours · ' + p.shifts + ' shifts · ' + p.drivers + ' drivers';
    return '<section class="card rv t10' + (featured ? ' t10-feature' : '') + '" id="week-' + RR.esc(p.id) + '">'
      + '<div class="t10-media">'
      + '<video muted loop playsinline preload="' + (featured ? 'auto' : 'none') + '"'
      + (p.still ? ' poster="' + asset(p.still) + '"' : '') + ' src="' + asset(p.video) + '"'
      + ' aria-label="Top 10 Drivers poster, ' + RR.esc(fmtRange(p.from, p.to)) + '"></video>'
      + '</div>'
      + '<div class="t10-info">'
      + (featured ? '<p class="kicker">Latest week</p>' : '')
      + '<h2>' + RR.esc(fmtRange(p.from, p.to)) + '</h2>'
      + '<p class="muted">' + RR.esc(totals) + '</p>'
      + (p.leader ? '<p class="t10-leader">Top driver: <strong>' + RR.esc(p.leader) + '</strong></p>' : '')
      + '<div class="t10-actions">'
      + '<a class="btn small" href="' + asset(p.video) + '" target="_blank" rel="noopener">Full size</a>'
      + (p.gif ? '<a class="btn small" href="' + asset(p.gif) + '&download=1">Download GIF</a>' : '')
      + '</div></div></section>';
  }

  function render(posters) {
    const host = $('t10List');
    if (!posters.length) { host.innerHTML = '<section class="card"><p class="muted">No posters yet.</p></section>'; return; }
    host.innerHTML = card(posters[0], true)
      + (posters.length > 1 ? '<h2 class="section-label rv"><b>Earlier weeks</b><span>' + (posters.length - 1) + ' posters</span></h2>'
        + '<div class="t10-grid">' + posters.slice(1).map(function (p) { return card(p, false); }).join('') + '</div>' : '');
    RR.reveal(document);
    // Play a poster only while it is on screen (saves data on phones).
    const vids = host.querySelectorAll('video');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        const v = en.target;
        if (en.isIntersecting) { v.preload = 'auto'; const pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else v.pause();
      });
    }, { threshold: 0.25 });
    vids.forEach(function (v) { io.observe(v); });
  }

  RR.boot('top10').then(async function (me) {
    if (!(me.permissions || {}).canSeeTop10) {
      $('t10List').innerHTML = '<section class="card"><p class="muted">The Top 10 posters are for members of the Railroad Union.</p></section>';
      return;
    }
    try {
      const res = await RR.api('api/top10.php');
      render(res.posters || []);
    } catch (e) {
      $('t10List').innerHTML = '<section class="card"><p class="muted">Could not load the posters. ' + RR.esc(e.message || '') + '</p></section>';
    }
  });
})();
