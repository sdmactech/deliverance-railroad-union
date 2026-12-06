/* Documents (2026-12-05): the Railroad Rules, how to post duty times, and the
   track map, for every union member. The content comes from api/docs.php (the
   office writes it on the NAS; it is not in the public repo or the web root),
   so a signed-out visitor never receives it. */
(function () {
  const $ = function (id) { return document.getElementById(id); };

  function render(docs) {
    const toc = $('docToc'), list = $('docList');
    if (!docs.length) {
      toc.innerHTML = '<p class="muted">No documents have been posted yet.</p>';
      list.innerHTML = '';
      return;
    }
    toc.innerHTML = '<h2>Documents</h2><ol class="doc-toc-list">' + docs.map(function (d) {
      return '<li><a href="#doc-' + RR.esc(d.id) + '"><strong>' + RR.esc(d.title) + '</strong>'
           + (d.summary ? '<span>' + RR.esc(d.summary) + '</span>' : '') + '</a></li>';
    }).join('') + '</ol>';
    // The HTML is office-written content from the data directory, not user input.
    list.innerHTML = docs.map(function (d) {
      return '<section class="card rv doc" id="doc-' + RR.esc(d.id) + '">'
           + '<div class="card-head"><div class="grow"><h2>' + RR.esc(d.title) + '</h2>'
           + (d.summary ? '<p>' + RR.esc(d.summary) + '</p>' : '') + '</div>'
           + '<a class="btn doc-top" href="#docToc">Back to top</a></div>'
           + '<div class="doc-body">' + d.html + '</div></section>';
    }).join('');
    RR.reveal(document);
    // Arriving on documents.html#doc-rules (or #rule-4) should land on it once it exists.
    // The hero and fonts settle a moment after render, so land again once they have.
    if (location.hash) {
      const go = function () { const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView({ block: 'start' }); };
      go(); setTimeout(go, 400); window.addEventListener('load', go, { once: true });
    }
  }

  RR.boot('docs').then(async function (me) {
    if (!(me.permissions || {}).canSeeDocs) {
      $('docToc').innerHTML = '<p class="muted">Documents are for members of the Railroad Union.</p>';
      return;
    }
    try {
      const res = await RR.api('api/docs.php');
      render(res.docs || []);
    } catch (e) {
      $('docToc').innerHTML = '<p class="muted">Could not load the documents. ' + RR.esc(e.message || '') + '</p>';
    }
  });
})();
