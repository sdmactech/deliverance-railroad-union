/* Deliverance Railroad Union — shared front-end plumbing.
   Every page calls RR.boot() first; it resolves once the viewer is known. */

(function () {
  'use strict';

  const RR = {
    me: null,          // { signedIn, viewer, permissions, member, claim }
    _bootPromise: null
  };

  // ------------------------------------------------------------ fetching ---

  async function api(path, opts) {
    const res = await fetch(path, Object.assign({
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    }, opts || {}));

    let body = null;
    try { body = await res.json(); } catch (e) { /* non-JSON error page */ }

    if (!res.ok || (body && body.ok === false)) {
      const msg = (body && body.error) || ('Request failed (' + res.status + ')');
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return body;
  }

  function post(path, payload) {
    return api(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    });
  }

  // -------------------------------------------------------------- output ---

  function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(message, bad) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = bad ? 'show bad' : 'show';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.className = ''; }, bad ? 5200 : 2800);
  }

  /** "2026-09-22T18:04:00+00:00" -> "Sep 22, 2026" in ranch-local time. */
  function fmtDate(iso) {
    if (!iso) return '';
    // A bare YYYY-MM-DD parses as UTC midnight, which renders as the PREVIOUS
    // day anywhere west of Greenwich - an LOA starting 2026-09-14 showed as
    // Sep 13. Pin it to local midnight instead. Full timestamps are untouched.
    const s = String(iso);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s);
    if (isNaN(d)) return s;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function fmtDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit'
    });
  }

  function statusBadge(status) {
    const cls = String(status || '').toLowerCase();
    return '<span class="badge ' + esc(cls) + '">' + esc(status) + '</span>';
  }

  function gradeBadge(grade, title) {
    return '<span class="badge grade g' + Number(grade) + '" title="' + esc(title) + '">'
         + Number(grade) + ' &middot; ' + esc(title) + '</span>';
  }

  // ------------------------------------------------------------- chrome ---

  const LOCO = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
    + '<path d="M3 16h15a2 2 0 0 0 2-2v-1.5a3.5 3.5 0 0 0-3.5-3.5H13V6.5A1.5 1.5 0 0 0 11.5 5H6a1 1 0 0 0-1 1v10z" '
    + 'stroke="#d9a441" stroke-width="1.5" stroke-linejoin="round"/>'
    + '<path d="M7 5V3M7 3h3" stroke="#d9a441" stroke-width="1.5" stroke-linecap="round"/>'
    + '<circle cx="8" cy="18.5" r="2" stroke="#d9a441" stroke-width="1.5"/>'
    + '<circle cx="16" cy="18.5" r="2" stroke="#d9a441" stroke-width="1.5"/>'
    + '<path d="M2 20h20" stroke="#8a6a2c" stroke-width="1.5" stroke-linecap="round"/></svg>';

  const CARET_SVG = '<svg class="caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">'
    + '<path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let NAV_ITEMS = [];
  const LOCK_SVG = '<svg class="lock-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">'
    + '<rect x="5" y="10.5" width="14" height="10" rx="2" stroke="currentColor" stroke-width="1.8"/>'
    + '<path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    + '<circle cx="12" cy="15.5" r="1.4" fill="currentColor"/></svg>';

  function avatarUrl(viewer) {
    if (viewer && viewer.avatar && viewer.discordId) {
      return 'https://cdn.discordapp.com/avatars/' + viewer.discordId + '/' + viewer.avatar + '.png?size=64';
    }
    return 'https://cdn.discordapp.com/embed/avatars/0.png';
  }

  function renderChrome(current) {
    const host = document.getElementById('railTop');
    if (!host) return;
    const p = RR.me.permissions || {};
    const v = RR.me.viewer || {};

    const links = [
      { href: 'index.html',  label: 'Roster',  key: 'roster' },
      { href: 'trains.html', label: 'Train Registration', key: 'trains' }
    ];
    // Daily Report: every union member, hours only (2026-12-05).
    if (p.canSeeReport) {
      links.push({ href: 'report.html', label: 'Daily Report', key: 'report' });
    }
    // Documents: rules, duty-time guide, track map. Every union member (2026-12-05).
    if (p.canSeeTop10) {
      links.push({ href: 'top10.html', label: 'Top 10', key: 'top10' });
    }
    if (p.canSeeDocs) {
      links.push({ href: 'documents.html', label: 'Documents', key: 'docs' });
    }
    if (!p.canYard) {
      // Members only: a locked stand-in for the office pages, so they know the
      // logs exist without seeing them (2026-12-05). Never shown to
      // Operations or Executives, who get the real Rail Yard and Yard Office.
      links.push({ locked: true, label: 'Logs / Operations Only', key: 'locked' });
    }
    if (p.canYard) {
      // Ops/Execs (2026-12-05): Rail Yard and Yard Office share one "Office"
      // menu so the bar stays one line as pages are added. The menu button
      // carries the combined count; each item keeps its own badge.
      links.push({ menu: true, label: 'Office', key: 'office', items: [
        { href: 'railyard.html', label: 'Rail Yard', key: 'railyard', badge: Number(RR.me.yardAttention || 0), badgeWhat: 'train' },
        { href: 'yard.html', label: 'Yard Office', key: 'yard', badge: Number(RR.me.pendingClaims || 0), badgeWhat: 'claim' }
      ] });
    }

    const chips = [];
    if (v.roles && v.roles.executives) chips.push('<span class="badge grade">Railway Executive</span>');
    else if (v.roles && v.roles.operations) chips.push('<span class="badge office">Operations</span>');
    if (p.grade !== null && p.grade !== undefined) {
      chips.push('<span class="badge ghost">Grade ' + Number(p.grade) + '</span>');
    }

    host.innerHTML =
      '<div class="rail-top-inner">'
      + '<a class="brand" href="index.html">'
      +   '<span class="brand-mark emblem"><img src="assets/emblem-64.png" alt="" /></span>'
      +   '<span class="brand-text"><strong>Deliverance Railroad</strong><span>Union Office</span></span>'
      + '</a>'
      + '<nav class="rail-nav">' + links.map(function (l) {
          if (l.menu) {
            const total = l.items.reduce(function (n, it) { return n + (it.badge || 0); }, 0);
            const here = l.items.some(function (it) { return it.key === current; });
            return '<button type="button" class="nav-menu-btn' + (here ? ' current' : '') + (total ? ' flagged' : '') + '"'
                 + ' id="navOffice" aria-haspopup="true" aria-expanded="false" aria-controls="navOfficeMenu"'
                 + (here ? ' aria-current="page"' : '') + '>' + esc(l.label)
                 + '<span class="nav-badge"' + (total ? '' : ' hidden') + ' title="' + total + ' waiting on the office">' + total + '</span>'
                 + CARET_SVG + '</button>';
          }
          if (l.locked) {
            return '<button type="button" class="nav-locked" id="navLocked" aria-disabled="true"'
                 + ' title="Operations and Executives only">' + LOCK_SVG + '<span>' + esc(l.label) + '</span></button>';
          }
          const cls = [l.key === current ? 'current' : '', l.badge ? 'flagged' : ''].filter(Boolean);
          return '<a href="' + l.href + '"' + (cls.length ? ' class="' + cls.join(' ') + '"' : '')
               + (l.key === current ? ' aria-current="page"' : '') + '>'
               + esc(l.label)
               + (l.badge
                   ? '<span class="nav-badge" title="' + l.badge + ' ' + (l.badgeWhat || 'claim')
                     + (l.badge === 1 ? '' : 's') + ' waiting on the office">' + l.badge + '</span>'
                   : '')
               + '</a>';
        }).join('') + '</nav>'
      + '<div class="who">'
      +   '<img class="who-avatar" src="' + esc(avatarUrl(v)) + '" alt="" />'
      +   '<div><div class="who-name">' + esc(v.name || '') + '</div>'
      +   '<div class="who-sub role-chips">' + chips.join(' ') + '</div></div>'
      +   '<button class="btn small" id="signOutBtn" type="button">Sign out</button>'
      + '</div></div>';

    // The Office menu panel lives in <body> (the nav can scroll sideways and
    // would clip it) and is placed under its button when opened.
    const office = links.filter(function (l) { return l.menu; })[0];
    const oldPop = document.getElementById('navOfficeMenu'); if (oldPop) oldPop.remove();
    if (office) {
      NAV_ITEMS = office.items;
      const pop = document.createElement('div');
      pop.className = 'nav-pop'; pop.id = 'navOfficeMenu'; pop.hidden = true;
      pop.setAttribute('role', 'menu'); pop.setAttribute('aria-label', 'Office');
      pop.innerHTML = office.items.map(function (it) {
        return '<a role="menuitem" href="' + it.href + '" data-nav="' + it.key + '"' + (it.key === current ? ' class="current" aria-current="page"' : '') + '>'
             + '<span>' + esc(it.label) + '</span>'
             + '<span class="nav-badge"' + (it.badge ? '' : ' hidden') + ' title="' + it.badge + ' ' + it.badgeWhat + (it.badge === 1 ? '' : 's') + ' waiting on the office">' + it.badge + '</span></a>';
      }).join('');
      document.body.appendChild(pop);
      const btn = document.getElementById('navOffice');
      const place = function () {
        const r = btn.getBoundingClientRect();
        pop.style.top = Math.round(r.bottom + 8) + 'px';
        pop.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, r.left + r.width / 2 - pop.offsetWidth / 2))) + 'px';
      };
      const close = function (focusBtn) {
        if (pop.hidden) return;
        pop.hidden = true; btn.setAttribute('aria-expanded', 'false');
        if (focusBtn) btn.focus();
      };
      const open = function () {
        pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); place();
        const first = pop.querySelector('a'); if (first) first.focus({ preventScroll: true });
      };
      btn.addEventListener('click', function (e) { e.stopPropagation(); pop.hidden ? open() : close(false); });
      // Close as the page changes, so the browser's page-to-page fade
      // snapshots a quiet page instead of the menu mid-animation.
      pop.addEventListener('click', function (e) { if (e.target.closest('a')) close(false); });
      document.addEventListener('click', function (e) { if (!pop.contains(e.target)) close(false); });
      document.addEventListener('keydown', function (e) {
        if (pop.hidden) return;
        if (e.key === 'Escape') { close(true); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const items = Array.prototype.slice.call(pop.querySelectorAll('a'));
          const i = items.indexOf(document.activeElement);
          const n = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
          items[n].focus(); e.preventDefault();
        }
      });
      // Follow the button rather than closing: on phones the nav scrolls
      // sideways, and a tap can land while that scroll is still settling.
      const follow = function () { if (!pop.hidden) place(); };
      window.addEventListener('resize', function () { close(false); });
      window.addEventListener('scroll', follow, { passive: true });
      btn.closest('.rail-nav').addEventListener('scroll', follow, { passive: true });
    }

    const lockedBtn = document.getElementById('navLocked');
    if (lockedBtn) lockedBtn.addEventListener('click', function () {
      lockedBtn.classList.remove('shake'); void lockedBtn.offsetWidth; lockedBtn.classList.add('shake');
      toast('Operations and Executives only.', true);
    });

    const out = document.getElementById('signOutBtn');
    if (out) out.addEventListener('click', async function () {
      try { await post('api/me.php', { action: 'logout' }); } catch (e) {}
      window.location.replace('login.html');
    });
  }

  /** Shown until a member links their Discord account to a roster name. */
  function renderClaimBanner() {
    const host = document.getElementById('claimBanner');
    if (!host) return;
    const me = RR.me;
    if (me.member) { host.innerHTML = ''; return; }

    if (me.claim && me.claim.status === 'pending') {
      host.innerHTML = '<div class="notice warn"><strong>Your roster claim is waiting on a Railway Executive.</strong> '
        + 'Once it is approved you can register trains under your name.</div>';
      return;
    }
    host.innerHTML = '<div class="notice warn">'
      + '<strong>Your Discord account is not linked to a roster name yet.</strong> '
      + 'Claim your record so the office knows who you are and you can register trains.'
      + '<div><button class="btn primary" id="claimBtn" type="button">Claim my record</button></div></div>';

    document.getElementById('claimBtn').addEventListener('click', openClaimDialog);
  }

  async function openClaimDialog() {
    let list;
    try {
      list = await api('api/roster.php?action=unclaimed');
    } catch (e) { return toast(e.message, true); }

    const opts = list.members.map(function (m) {
      return '<option value="' + esc(m.id) + '">' + esc(m.name) + ' — ' + esc(m.gradeTitle) + '</option>';
    }).join('');

    const html =
      '<div class="modal-head"><h2>Claim your roster record</h2>'
      + '<p class="sub">Pick the name you go by in county. A Railway Executive approves the link.</p></div>'
      + '<div class="modal-body">'
      + '<label class="field"><span>Your name on the roster</span>'
      + '<select id="claimPick">' + (opts || '<option value="">No unclaimed names left</option>') + '</select></label>'
      + '<p class="muted" style="font-size:.84rem">Not listed? A Railway Executive has to add you to the roster first.</p>'
      + '</div>'
      + '<div class="modal-foot"><span class="spacer"></span>'
      + '<button class="btn" data-close>Cancel</button>'
      + '<button class="btn primary" id="claimSend">Send claim</button></div>';

    const dlg = modal(html);
    dlg.querySelector('#claimSend').addEventListener('click', async function () {
      const id = dlg.querySelector('#claimPick').value;
      if (!id) return toast('Nothing to claim.', true);
      try {
        await post('api/roster.php', { action: 'claim', memberId: id });
        dlg.close();
        toast('Claim sent. A Railway Executive will confirm it.');
        await RR.refresh();
        renderClaimBanner();
      } catch (e) { toast(e.message, true); }
    });
  }

  // -------------------------------------------------------------- modal ---

  function modal(innerHtml) {
    const dlg = document.createElement('dialog');
    dlg.className = 'rr-modal';
    dlg.innerHTML = innerHtml;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.addEventListener('click', function (ev) {
      if (ev.target.hasAttribute && ev.target.hasAttribute('data-close')) dlg.close();
    });
    dlg.showModal();
    return dlg;
  }

  function confirmDanger(title, body, confirmLabel) {
    return new Promise(function (resolve) {
      const dlg = modal(
        '<div class="modal-head"><h2>' + esc(title) + '</h2></div>'
        + '<div class="modal-body">' + body + '</div>'
        + '<div class="modal-foot"><span class="spacer"></span>'
        + '<button class="btn" data-close>Cancel</button>'
        + '<button class="btn danger" id="yesBtn">' + esc(confirmLabel || 'Delete') + '</button></div>'
      );
      let done = false;
      dlg.querySelector('#yesBtn').addEventListener('click', function () {
        done = true; dlg.close(); resolve(true);
      });
      dlg.addEventListener('close', function () { if (!done) resolve(false); });
    });
  }

  // -------------------------------------------------------------- motion ---
  // v2 page motion: the header firms up once you leave the hero, the hero
  // headline arrives word by word, and anything marked .rv rises in once as
  // it enters the viewport. All of it is CSS-driven and off under
  // prefers-reduced-motion.

  function initMotion() {
    const top = document.getElementById('railTop');
    const onScroll = function () { if (top) top.classList.toggle('scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    document.querySelectorAll('.reveal-words').forEach(function (el) {
      if (el.dataset.split) return;
      el.dataset.split = '1';
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = words.map(function (w, i) {
        return '<span class="w" aria-hidden="true"><span style="--i:' + i + '">' + esc(w) + '</span></span>';
      }).join(' ');
      el.setAttribute('aria-label', words.join(' '));
    });

    RR.reveal(document);
    prepTables(document);
    new MutationObserver(function () { prepTables(document); })
      .observe(document.body, { childList: true, subtree: true });
  }

  // Tables: on phones each row becomes a stacked card labelled from the
  // header, and rows that open something are reachable by keyboard.
  function prepTables(root) {
    root.querySelectorAll('table.rr').forEach(function (t) {
      const heads = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) {
        return th.textContent.replace(/\u00a0/g, ' ').trim();
      });
      if (heads.length) t.classList.add('cards');
      t.querySelectorAll('tbody tr').forEach(function (tr) {
        if (tr.dataset.prepped) return;
        tr.dataset.prepped = '1';
        let col = 0;
        Array.prototype.forEach.call(tr.children, function (td) {
          if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[col] || '');
          col += Number(td.getAttribute('colspan') || 1);
        });
        if (tr.classList.contains('row-click') || tr.classList.contains('shift-row')) {
          tr.tabIndex = 0;
          tr.setAttribute('role', 'button');
        }
      });
    });
  }

  document.addEventListener('keydown', function (e) {
    const tr = e.target && e.target.closest && e.target.closest('tr[role="button"]');
    if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tr.click(); }
  });

  const revealIO = ('IntersectionObserver' in window)
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('in'); revealIO.unobserve(en.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px' })
    : null;

  /** Watch every .rv under root that is not yet showing. Safe to call again. */
  RR.reveal = function (root) {
    (root || document).querySelectorAll('.rv:not(.in)').forEach(function (el, i) {
      if (!el.style.getPropertyValue('--i')) el.style.setProperty('--i', String(i % 8));
      if (revealIO) revealIO.observe(el); else el.classList.add('in');
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMotion);
  else initMotion();

  // --------------------------------------------------------------- boot ---

  async function refresh() {
    RR.me = await api('api/me.php');
    return RR.me;
  }

  /** Resolves only when a signed-in union member is confirmed. */
  function boot(currentPage) {
    if (RR._bootPromise) return RR._bootPromise;
    RR._bootPromise = (async function () {
      let me;
      try {
        me = await refresh();
      } catch (e) {
        window.location.replace('login.html?err=offline');
        return new Promise(function () {});
      }
      if (!me.signedIn) {
        window.location.replace('login.html');
        return new Promise(function () {});
      }
      renderChrome(currentPage);
      renderClaimBanner();
      return me;
    })();
    return RR._bootPromise;
  }

  /** Update one Office menu count (e.g. the Rail Yard after an action); keeps the button total in step. */
  function setNavBadge(key, n) {
    const it = NAV_ITEMS.filter(function (x) { return x.key === key; })[0];
    if (!it) return;
    it.badge = Number(n) || 0;
    const a = document.querySelector('#navOfficeMenu [data-nav="' + key + '"] .nav-badge');
    if (a) { a.textContent = String(it.badge); a.hidden = !it.badge; }
    const total = NAV_ITEMS.reduce(function (t, x) { return t + (x.badge || 0); }, 0);
    const btn = document.getElementById('navOffice');
    if (btn) {
      const b = btn.querySelector('.nav-badge'); b.textContent = String(total); b.hidden = !total;
      btn.classList.toggle('flagged', !!total);
    }
  }

  Object.assign(RR, {
    api: api, post: post, esc: esc, toast: toast,
    fmtDate: fmtDate, fmtDateTime: fmtDateTime,
    statusBadge: statusBadge, gradeBadge: gradeBadge,
    modal: modal, confirmDanger: confirmDanger,
    boot: boot, refresh: refresh, renderClaimBanner: renderClaimBanner, setNavBadge: setNavBadge
  });

  window.RR = RR;
})();
