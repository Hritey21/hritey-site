/* HRITEY pomegranate streak — shared by the app (app/js/app.js) and the
   website (assets/js/app.js). One pomegranate per theme week (Sun–Sat) with
   7 same-size seeds that fill from the bottom up. One missed day per week is
   a gold "grace seed": it keeps the week whole instead of breaking it.
   No "lost streak" wording anywhere. Pure functions + one SVG builder. */
(function (root) {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function add(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return iso(d); }
  function sundayOf(k) { var d = parse(k); d.setDate(d.getDate() - d.getDay()); return iso(d); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  // State of one theme week. days: data.days; hasDone(k): quiz finished that day.
  // Only days that have content count. A missed day is a past content day not done.
  // The first missed day of a week becomes the grace seed, but only once the
  // person has finished at least one day that week (an untouched week stays empty).
  function weekState(days, sunday, hasDone, todayKey) {
    var done = 0, missed = [], content = 0;
    for (var i = 0; i < 7; i++) {
      var k = add(sunday, i);
      if (!days[k]) continue;
      content++;
      if (hasDone(k)) done++;
      else if (k < todayKey) missed.push(k);
    }
    var grace = (done >= 1 && missed.length >= 1) ? 1 : 0;
    var filled = Math.min(7, done + grace);
    return { sunday: sunday, done: done, grace: grace, filled: filled, full: filled >= 7,
      graceKey: grace ? missed[0] : null, missed: missed.length, content: content };
  }

  // Days in a row, where a week's grace day bridges the gap (and is not counted).
  function streakCount(days, hasDone, todayKey) {
    var k = hasDone(todayKey) ? todayKey : add(todayKey, -1), n = 0, guard = 0, cache = {};
    while (guard++ < 800) {
      if (!days[k]) break;
      if (hasDone(k)) { n++; k = add(k, -1); continue; }
      var s = sundayOf(k);
      if (!cache[s]) cache[s] = weekState(days, s, hasDone, todayKey);
      if (n > 0 && cache[s].graceKey === k) { k = add(k, -1); continue; }
      break;
    }
    return n;
  }

  // Most recent finished day before today (or null).
  function lastDone(dates, todayKey) {
    var past = (dates || []).filter(function (d) { return d < todayKey; }).sort();
    return past.length ? past[past.length - 1] : null;
  }
  // Welcome back after 2+ missed days in a row (yesterday and the day before).
  function needsWelcome(dates, todayKey) {
    if ((dates || []).indexOf(todayKey) >= 0) return false;
    var last = lastDone(dates, todayKey);
    return !!last && daysBetween(last, todayKey) >= 3;
  }

  // Month folders: a week belongs to the month its Sunday falls in.
  function monthKey(sunday) { return sunday.slice(0, 7); }
  function monthLabel(mk, currentYear) {
    var y = +mk.slice(0, 4), m = +mk.slice(5, 7) - 1;
    return MONTHS[m] + (y !== currentYear ? ' ' + y : '');
  }
  function monthSummary(full, total) {
    return full + ' of ' + total + ' full pomegranate' + (total === 1 ? '' : 's');
  }

  // ---- SVG pomegranate (viewBox 0 0 120 132). Symmetric about x = 60. --------
  var NS = 'http://www.w3.org/2000/svg';
  var BODY = 'M44 34 C20 40 14 62 16 80 C18 106 38 124 60 124 C82 124 102 106 104 80 C106 62 100 40 76 34 Z';
  var CROWN = 'M43 36 L45 18 L51 27 L53 13 L57 25 L60 9 L63 25 L67 13 L69 27 L75 18 L77 36 Z';
  var SEED = 'M0 -11 C5 -4 8 1 8 5 A8 8 0 0 1 -8 5 C-8 1 -5 -4 0 -11 Z';
  // Bottom-up fill order: 2 at the base, 3 across the middle, 2 near the crown.
  var SEEDS = [[49, 104], [71, 104], [38, 83], [60, 83], [82, 83], [49, 62], [71, 62]];
  function node(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var a in attrs) if (Object.prototype.hasOwnProperty.call(attrs, a)) e.setAttribute(a, attrs[a]);
    return e;
  }
  // Draw into an existing <svg>. state from weekState(); opts.fresh = index of a
  // newly filled seed to animate.
  function drawPomegranate(svg, state, opts) {
    opts = opts || {};
    svg.textContent = '';
    svg.setAttribute('viewBox', '0 0 120 132');
    var full = state && state.full;
    svg.appendChild(node('path', { d: BODY, fill: full ? '#f2cfc0' : '#f7e7c9', stroke: '#7d1d22', 'stroke-width': '2.4', 'stroke-linejoin': 'round' }));
    svg.appendChild(node('path', { d: CROWN, fill: full ? '#f2cfc0' : '#f7e7c9', stroke: '#7d1d22', 'stroke-width': '2.4', 'stroke-linejoin': 'round' }));
    var done = state ? state.done : 0, grace = state ? state.grace : 0;
    for (var i = 0; i < 7; i++) {
      var x = SEEDS[i][0], y = SEEDS[i][1], rot = (x - 60) * 0.5;
      var kind = i < done ? 'done' : (i < done + grace ? 'grace' : 'empty');
      var g = node('g', { transform: 'translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(.9)', 'class': 'pom-seed pom-' + kind + (opts.fresh === i ? ' pom-fresh' : '') });
      var fill = kind === 'done' ? '#8e1b24' : (kind === 'grace' ? '#d6ad55' : 'rgba(255,250,240,.75)');
      var stroke = kind === 'done' ? '#5e0a16' : (kind === 'grace' ? '#9a7428' : '#c9a35e');
      g.appendChild(node('path', { d: SEED, fill: fill, stroke: stroke, 'stroke-width': kind === 'empty' ? '1.5' : '1.3' }));
      if (kind !== 'empty') g.appendChild(node('ellipse', { cx: '-2.6', cy: '1', rx: '1.8', ry: '3.4', fill: 'rgba(255,255,255,.38)' }));
      svg.appendChild(g);
    }
    var label = state ? (state.filled + ' of 7 seeds this week' + (state.grace ? ', including a grace seed' : '')) : 'Pomegranate';
    svg.setAttribute('aria-label', label);
    return svg;
  }
  // Seven small seed spans for a week row (styled by CSS: .seed / .seed.grace / .seed.off).
  function seedRow(state, doc) {
    doc = doc || document;
    var wrap = doc.createElement('span'); wrap.className = 'seeds'; wrap.setAttribute('aria-hidden', 'true');
    fillSeedRow(wrap, state);
    return wrap;
  }
  function fillSeedRow(wrap, state) {
    var have = wrap.querySelectorAll('.seed');
    for (var i = 0; i < 7; i++) {
      var s = have[i] || wrap.appendChild(document.createElement('span'));
      s.className = 'seed' + (i < state.done ? '' : (i < state.done + state.grace ? ' grace' : ' off'));
    }
    wrap.classList.toggle('full', !!state.full);
  }
  // Accordion that only closes its siblings (so a month folder can hold week folders).
  function toggleFolder(tab, body) {
    var willOpen = body.hidden, scope = tab.closest('.folder') && tab.closest('.folder').parentNode;
    if (scope) {
      Array.prototype.forEach.call(scope.children, function (f) {
        var t = f.querySelector(':scope > .folder-tab'), b = f.querySelector(':scope > .folder-days');
        if (t) t.setAttribute('aria-expanded', 'false'); if (b) b.hidden = true;
      });
    }
    body.hidden = !willOpen; tab.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }

  root.HriteyPom = { weekState: weekState, streakCount: streakCount, lastDone: lastDone, needsWelcome: needsWelcome,
    monthKey: monthKey, monthLabel: monthLabel, monthSummary: monthSummary, drawPomegranate: drawPomegranate,
    seedRow: seedRow, fillSeedRow: fillSeedRow, toggleFolder: toggleFolder, sundayOf: sundayOf, daysBetween: daysBetween };
})(window);
