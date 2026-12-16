/* HRITEY — Today's Bread. Vanilla JS, no tracking, no cookies, no storage. */
(function () {
  'use strict';

  var SITE = 'https://hritey.com';
  var ETH_MONTHS = ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit',
    'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'];
  var GREG_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var GREG_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return isoDate(d); }

  // ---- Dates -------------------------------------------------------------
  function gregToJdn(y, m, d) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) -
      Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function jdnToEthiopian(jdn) {
    var EPOCH = 1723856; // Amete Mihret
    var r = ((jdn - EPOCH) % 1461 + 1461) % 1461;
    var n = (r % 365) + 365 * Math.floor(r / 1460);
    var year = 4 * Math.floor((jdn - EPOCH) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
    return { year: year, month: Math.floor(n / 30) + 1, day: (n % 30) + 1 };
  }
  function ethiopianFor(d) {
    return jdnToEthiopian(gregToJdn(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  }
  var ETH_MONTHS_ET = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'];
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function renderDate(today) {
    var e = ethiopianFor(today);
    var box = $('date');
    box.textContent = '';
    box.appendChild(document.createTextNode(WEEKDAYS[today.getDay()] + ', ' + GREG_LONG[today.getMonth()] + ' ' + today.getDate() + ', ' + today.getFullYear()));
    box.appendChild(el('span', 'dot', '·')).setAttribute('aria-hidden', 'true');
    var et = el('span', 'eth', ETH_MONTHS_ET[e.month - 1] + ' ' + e.day + ' ' + e.year + ' ዓ.ም.');
    et.setAttribute('lang', 'ti');
    box.appendChild(et);
  }

  // ---- Data lookup -------------------------------------------------------
  // Today's key, else the latest key before today, else the latest key.
  function pickDay(days, key) {
    if (days[key]) return key;
    var keys = Object.keys(days).sort();
    var past = keys.filter(function (k) { return k <= key; });
    return past.length ? past[past.length - 1] : (keys[keys.length - 1] || null);
  }
  // Latest Sunday on or before dayKey. weeks[] can name a theme; schedule.themes
  // fills in any Sunday that already has daily entries, so the rotation changes by itself.
  function weekHasDays(days, sunday) {
    var end = addDays(sunday, 6);
    return Object.keys(days || {}).some(function (k) { return k >= sunday && k <= end; });
  }
  function themeFor(weeks, dayKey, schedule, days) {
    var map = {};
    Object.keys(weeks || {}).forEach(function (k) {
      if (weeks[k] && weeks[k].theme) map[k] = weeks[k].theme;
    });
    if (schedule && schedule.themes) {
      schedule.themes.forEach(function (t) {
        if (!t || !t.sunday || !t.theme) return;
        if (map[t.sunday]) return;
        if (weekHasDays(days, t.sunday)) map[t.sunday] = t.theme;
      });
    }
    var starts = Object.keys(map).sort().filter(function (k) { return k <= dayKey; });
    return starts.length ? map[starts[starts.length - 1]] : '';
  }

  function renderTheme(theme, side) {
    var box = $('theme');
    box.textContent = '';
    if (!theme) { box.hidden = true; } else {
      box.appendChild(document.createTextNode('This week: '));
      box.appendChild(el('strong', null, theme));
      box.hidden = false;
    }
    var s = $('side');
    s.textContent = side || '';
    s.hidden = !side;
    var ht = $('header-theme');
    if (ht) ht.textContent = theme ? 'This Week: ' + theme : '';
  }

  function renderNotice(key, todayKey) {
    var n = $('notice');
    if (key < todayKey) {
      var d = parseKey(key);
      n.textContent = 'New verses coming soon. Showing the bread for ' +
        GREG_LONG[d.getMonth()] + ' ' + d.getDate() + '.';
      n.hidden = false;
    } else {
      n.hidden = true;
    }
  }

  // ---- Verses + old-word help --------------------------------------------
  function oldWords(text, glossary) {
    var seen = [], out = [];
    (text.match(/[A-Za-z]+/g) || []).forEach(function (w) {
      var k = w.toLowerCase();
      var g = glossary[k];
      if (g && seen.indexOf(k) < 0) {
        seen.push(k);
        out.push(typeof g === 'object' ? (g.word || k) + ': ' + g.means : k + ': ' + g);
      }
    });
    return out;
  }
  // Verses that end in ':' or ';' get a soft CSS end mark (text itself unchanged).
  function verseQuote(text) {
    var q = el('blockquote', null, text);
    if (/[:;]$/.test(text.trim())) q.classList.add('cont');
    return q;
  }

  function renderVerses(day, glossary) {
    var list = $('verses');
    list.textContent = '';
    day.verses.forEach(function (v) {
      var li = el('li', 'verse');
      li.appendChild(el('p', 'ref', v.ref));
      li.appendChild(verseQuote(v.text));
      var words = oldWords(v.text, glossary || {});
      if (words.length) {
        var g = el('p', 'words', words.join(' · '));
        g.setAttribute('aria-label', 'Old words: ' + words.join(', '));
        li.appendChild(g);
      }
      list.appendChild(li);
    });
    var c = day.commentary, box = $('commentary');
    if (c && c.text && c.father && c.work) {
      box.textContent = '';
      box.classList.add('scroll');
      ['tl', 'tr', 'bl', 'br'].forEach(function (pos) {
        var cross = el('span', 'syriac ' + pos, '✙');
        cross.setAttribute('aria-hidden', 'true');
        box.appendChild(cross);
      });
      box.appendChild(el('p', null, '“' + c.text + '”'));
      box.appendChild(el('cite', null, '— ' + c.father + ', ' + c.work));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  // Blur verse wording + word help while the quiz runs, so answers come from memory.
  function setBlur(on) {
    var list = $('verses');
    list.classList.toggle('blurred', on);
    var comm = $('commentary');
    if (comm) comm.classList.toggle('blurred', on);
    list.querySelectorAll('blockquote, .words').forEach(function (b) {
      if (on) b.setAttribute('aria-hidden', 'true'); else b.removeAttribute('aria-hidden');
    });
    if (on && window.getSelection) {
      var sel = window.getSelection();
      if (sel && list.contains(sel.anchorNode)) sel.removeAllRanges();
    }
    listen.quizMode(on);
  }
  document.addEventListener('copy', function (e) {
    var list = $('verses');
    var sel = window.getSelection && window.getSelection();
    if (list.classList.contains('blurred') && sel && sel.rangeCount &&
        sel.getRangeAt(0).intersectsNode(list)) e.preventDefault();
  });

  // ---- Listen: pre-recorded MP3 per day (audio/<date>.mp3) -----------------
  // Plays through an HTML media element, so it works on iPhone with the silent
  // switch on and on Android. Speech synthesis is only a fallback if the file fails.
  var listen = (function () {
    var btn = $('listen');
    var audio = null, src = '', parts = [], playing = false;

    function spokenRef(ref) { return ref.replace(/(\d+):(\d+)/, '$1, verse $2'); }
    // Spoken text only (the displayed verse text stays exact).
    var SAY = [[/\bLORD\b/g, 'Lord'], [/\bGOD\b/g, 'God'], [/\bJESUS\b/g, 'Jesus'],
      [/\bshew\b/g, 'show'], [/\bShew\b/g, 'Show'], [/\bshewed\b/g, 'showed'], [/\bsheweth\b/g, 'showeth']];
    function speakable(t) { SAY.forEach(function (r) { t = t.replace(r[0], r[1]); }); return t; }

    function label(on) {
      playing = on;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.querySelector('.lbl').textContent = on ? 'Stop' : 'Listen';
      btn.classList.toggle('on', on);
    }
    function speakFallback() {
      var synth = window.speechSynthesis;
      if (!synth || !window.SpeechSynthesisUtterance) { label(false); return; }
      synth.cancel();
      var u = new SpeechSynthesisUtterance(parts.join('. ... '));
      u.lang = 'en-US'; u.rate = 0.9;
      u.onend = u.onerror = function () { label(false); };
      synth.speak(u);
    }
    function stop() {
      if (audio) { audio.pause(); try { audio.currentTime = 0; } catch (e) {} }
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      label(false);
    }
    function play() {
      // Created and started synchronously inside the tap (no awaits before play()).
      if (!audio) {
        audio = new Audio();
        audio.preload = 'auto';
        audio.setAttribute('playsinline', '');
        audio.addEventListener('ended', function () { label(false); });
      }
      if (audio.getAttribute('data-src') !== src) { audio.src = src; audio.setAttribute('data-src', src); }
      label(true);
      var p = audio.play();
      if (p && p.catch) p.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        speakFallback();
      });
    }
    btn.addEventListener('click', function () { if (playing) stop(); else play(); });
    window.addEventListener('pagehide', stop);

    return {
      speakable: speakable,
      set: function (day, key, version) {
        parts = day.verses.map(function (v) { return spokenRef(v.ref) + '. ' + speakable(v.text); });
        src = 'audio/' + key + '.mp3' + (version ? '?v=' + encodeURIComponent(version) : '');
        btn.hidden = true;
        // Show the button only if this day's recording exists.
        fetch(src, { method: 'HEAD', cache: 'no-cache' })
          .then(function (r) { if (r.ok) btn.hidden = false; })
          .catch(function () {});
      },
      quizMode: function (on) { if (on) stop(); btn.disabled = on; }
    };
  })();

  // ---- Share -------------------------------------------------------------
  // Pomegranate logo for the share canvases: a dedicated same-origin copy,
  // preloaded so a card never depends on the header <img> being ready, and
  // drawn round (clipped) like the header logo. Same-origin, so the canvas
  // stays untainted and toBlob/toDataURL keep working.
  var cardLogo = new Image();
  var cardLogoReady = new Promise(function (res) {
    cardLogo.onload = function () { res(true); };
    cardLogo.onerror = function () { res(false); };
  });
  cardLogo.src = 'assets/img/logo-pomegranate-512.jpg';
  function drawCardLogo(x, cx, y, size) {
    var img = (cardLogo.complete && cardLogo.naturalWidth) ? cardLogo : document.querySelector('.header-logo');
    if (!img || !img.complete || !img.naturalWidth) return false;
    x.save(); x.beginPath(); x.arc(cx, y + size / 2, size / 2, 0, Math.PI * 2); x.clip();
    x.drawImage(img, cx - size / 2, y, size, size); x.restore(); return true;
  }
  function shareText(day, theme) {
    var head = 'Today’s Bread' + (theme ? '\nThis week: ' + theme : '');
    return head + '\n\n' + day.verses.map(function (v) { return v.ref + ' — ' + v.text; }).join('\n\n');
  }
  function setupShare(day, theme) {
    var refs = day.verses.map(function (v) { return v.ref; });
    var full = shareText(day, theme);
    var enc = encodeURIComponent;
    var xText = (full.length + 24 <= 280) ? full :
      'Today’s Bread' + (theme ? ' · This week: ' + theme : '') + '\n' + refs.join(' · ');
    $('share-whatsapp').href = 'https://wa.me/?text=' + enc(full + '\n\n' + SITE);
    $('share-x').href = 'https://x.com/intent/post?text=' + enc(xText) + '&url=' + enc(SITE);
    if ($('share-facebook')) $('share-facebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + enc(SITE);
    $('share-telegram').href = 'https://t.me/share/url?url=' + enc(SITE) + '&text=' + enc(full);
    function copySiteLink() {
      var url = SITE + '/';
      function done() { var s = $('share-status'); if (s) s.textContent = 'Link copied: ' + url; }
      function fallback() {
        var ta = document.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta);
        ta.select(); ta.setSelectionRange(0, ta.value.length);
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
        ta.remove(); var s = $('share-status'); if (s) s.textContent = ok ? ('Link copied: ' + url) : url;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done).catch(fallback);
      else fallback();
    }
    // Share link: URL only, no files - iOS then heads the sheet with the
    // site's apple-touch-icon (the pomegranate logo). Fallback copies.
    var linkBtn = $('share-link');
    if (linkBtn) linkBtn.addEventListener('click', function () {
      if (!navigator.share) { copySiteLink(); return; }
      try {
        var p = navigator.share({ url: SITE + '/', title: 'HRITEY · Today’s Bread' });
        if (p && p.catch) p.catch(function (err) {
          if (err && err.name !== 'AbortError' && err.name !== 'InvalidStateError') copySiteLink();
        });
      } catch (e) { copySiteLink(); }
    });
    setupPicture(day, theme, full);
  }

  // Picture of today's bread, drawn on a canvas in the HRITEY style (no upload, no server).
  function wrap(ctx, text, maxW) {
    var words = text.split(' '), lines = [], line = '';
    words.forEach(function (w) {
      var t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else { line = t; }
    });
    if (line) lines.push(line);
    return lines;
  }
  function drawCard(day, theme, side) {
    var W = 1080, H = 1350, P = 96;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var INK = '#381e14', SOFT = '#6e5138', GOLD = '#c99e46', SERIF = '"Cormorant Garamond", Georgia, serif';
    x.fillStyle = '#f5e4c4'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#B08A3E'; x.lineWidth = 5;
    x.strokeRect(34, 34, W - 68, H - 68);
    x.strokeStyle = '#881422'; x.lineWidth = 2;
    x.strokeRect(52, 52, W - 104, H - 104);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    var y = 110;
    if (drawCardLogo(x, W / 2, y, 96)) { y += 96 + 62; } else { y += 40; }
    x.fillStyle = INK; x.font = '600 64px ' + SERIF;
    x.fillText('Today’s Bread', W / 2, y); y += 50;
    if (theme) {
      x.fillStyle = SOFT; x.font = '400 34px ' + SERIF;
      x.fillText('This week: ' + theme + (side ? ' · ' + side : ''), W / 2, y); y += 34;
    }
    // Fit verses: shrink font until all three fit.
    var size = 44, blocks, total;
    var GAP = 80; // space around each dashed divider
    var avail = H - 250 - (y + 40);
    for (; size >= 28; size -= 2) {
      x.font = 'italic 400 ' + size + 'px ' + SERIF;
      blocks = day.verses.map(function (v) { return { ref: v.ref, lines: wrap(x, v.text, W - 2 * P) }; });
      total = blocks.reduce(function (s, b) { return s + size * 1.1 + 14 + b.lines.length * size * 1.4 + size * 0.4; }, 0) + 2 * GAP;
      if (total <= avail) break;
    }
    y += 40 + Math.max(0, (avail - total) / 2);
    x.textAlign = 'left';
    blocks.forEach(function (b, i) {
      if (i) {
        x.strokeStyle = GOLD; x.lineWidth = 2; x.setLineDash([12, 9]);
        y += GAP / 2;
        x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke(); x.setLineDash([]);
        y += GAP / 2;
      }
      x.fillStyle = INK; x.font = '400 ' + Math.round(size * 1.05) + 'px ' + SERIF;
      y += size * 1.1; x.fillText(b.ref, P, y); y += 14;
      x.font = 'italic 400 ' + size + 'px ' + SERIF;
      b.lines.forEach(function (ln) { y += size * 1.4; x.fillText(ln, P, y); });
      y += size * 0.4;
    });
    x.textAlign = 'center';
    x.fillStyle = INK; x.font = '600 52px ' + SERIF;
    x.fillText('HRITEY', W / 2, H - 120);
    x.fillStyle = SOFT; x.font = '400 30px ' + SERIF;
    x.fillText(SITE.replace('https://', '') + ' · Read. Reflect. Return tomorrow.', W / 2, H - 76);
    return c;
  }

  // Parchment score card, same design as the app's (logo, score, verse).
  function drawScoreCanvas(day, theme, score, total) {
    var W = 1080, H = 1040, P = 92;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    var SERIF = '"Cormorant Garamond", Georgia, serif';
    x.fillStyle = '#f5e4c4'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#B08A3E'; x.lineWidth = 5; x.strokeRect(34, 34, W - 68, H - 68);
    x.strokeStyle = '#881422'; x.lineWidth = 2; x.strokeRect(52, 52, W - 104, H - 104);
    x.textAlign = 'center'; x.fillStyle = '#381e14';
    var y = 58;
    if (drawCardLogo(x, W / 2, y, 110)) { y += 110 + 54; } else { y += 56; }
    x.font = '600 58px ' + SERIF; x.fillText('HRITEY', W / 2, y); y += 46;
    x.font = '600 40px ' + SERIF; x.fillStyle = '#881422'; x.fillText("Today's Bread", W / 2, y); y += 40;
    if (theme) { x.font = 'italic 600 30px ' + SERIF; x.fillStyle = '#6e5138'; x.fillText('This week: ' + theme, W / 2, y); y += 108; }
    x.fillStyle = '#881422'; x.font = '800 72px ' + SERIF;
    x.fillText(score + ' of ' + total, W / 2, y); y += 54;
    x.fillStyle = '#381e14'; x.font = 'italic 600 36px ' + SERIF;
    var verse = day.verses[0];
    wrap(x, '\u201c' + verse.text + '\u201d', W - 2 * P).forEach(function (ln) { x.fillText(ln, W / 2, y); y += 50; });
    y += 6; x.font = '600 30px ' + SERIF; x.fillStyle = '#881422'; x.fillText(verse.ref, W / 2, y); y += 84;
    if (day.commentary && day.commentary.text) {
      x.font = 'italic 600 30px ' + SERIF; x.fillStyle = '#381e14';
      wrap(x, '\u201c' + day.commentary.text + '\u201d', W - 2 * P).slice(0, 4).forEach(function (ln) { x.fillText(ln, W / 2, y); y += 44; });
      x.font = '600 26px ' + SERIF; x.fillStyle = '#7A5A1E';
      x.fillText('\u2014 ' + day.commentary.father + ', ' + day.commentary.work, W / 2, y);
    }
    x.fillStyle = '#381e14'; x.font = '600 40px ' + SERIF;
    x.fillText('hritey.com', W / 2, H - 92);
    x.font = 'italic 600 26px ' + SERIF; x.fillStyle = '#6e5138';
    x.fillText('Read. Reflect. Return tomorrow.', W / 2, H - 64);
    return c;
  }
  function setupPicture(day, theme, text) {
    var btn = $('share-picture');
    var status = $('share-status');
    var side = day.side || '';
    var NAME = 'hritey-todays-bread.png';
    // The PNG File is generated up front (and regenerated when a quiz score
    // lands), so the tap handler can call navigator.share synchronously,
    // with ONLY the file: no title/text/url alongside. On iOS that keeps
    // "Save Image" in the sheet and gives the image its best chance of a
    // thumbnail; any other failure falls back to saving the picture.
    var preparedFile = null, preparedURL = null;
    function setStatus(t) { if (status) status.textContent = t; }
    function canShareFile(f) {
      try { return !!(f && navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); }
      catch (e) { return false; }
    }
    function renderCanvas() {
      // The card is never shown on the page: before the quiz the bread
      // picture is generated off-screen for sharing, and after the quiz
      // only the score line + share options appear. The parchment card
      // itself shows only in the full-screen overlay.
      var ls = window.HRITEY.lastScore;
      return ls ? drawScoreCanvas(day, theme, ls.score, ls.total) : drawCard(day, theme, side);
    }
    function prepare() {
      // Never reject: in Safari, document.fonts.load() can reject or hang
      // for a weight that is not on the page yet, and a rejected prepare
      // used to leave the share button with no file and a dead tap.
      var fontsReady = (document.fonts && document.fonts.load) ?
        Promise.all([document.fonts.load('600 64px "Cormorant Garamond"'), document.fonts.load('italic 400 40px "Cormorant Garamond"')]).catch(function () {}) :
        Promise.resolve();
      var waited = Promise.race([
        Promise.all([fontsReady, cardLogoReady]).catch(function () {}),
        new Promise(function (res) { setTimeout(res, 2500); })
      ]);
      return waited.then(function () {
        var c = renderCanvas();
        return new Promise(function (res) {
          if (!c.toBlob) { res(); return; }
          c.toBlob(function (blob) {
            if (blob) {
              try { preparedFile = new File([blob], NAME, { type: 'image/png', lastModified: Date.now() }); }
              catch (e) { preparedFile = null; }
              if (preparedURL) URL.revokeObjectURL(preparedURL);
              preparedURL = URL.createObjectURL(blob);
            }
            res();
          }, 'image/png');
        });
      });
    }
    function download() {
      var a = document.createElement('a');
      a.href = preparedURL || renderCanvas().toDataURL('image/png');
      a.download = NAME;
      document.body.appendChild(a); a.click(); a.remove();
      setStatus('Picture saved. Your score stays private unless you share it.');
    }
    function sharePrepared() {
      if (!canShareFile(preparedFile)) return false;
      try {
        var p = navigator.share({ files: [preparedFile] });
        if (p && p.catch) p.catch(function (err) {
          if (err && err.name !== 'AbortError' && err.name !== 'InvalidStateError') download();
        });
      } catch (e) { download(); }
      return true;
    }
    btn.textContent = 'Share as picture';
    btn.hidden = false;
    prepare();
    if (!cardLogo.complete) cardLogo.addEventListener('load', function () { prepare(); });
    // The picture button opens the card full-screen as a real <img> (iOS
    // press-and-hold then offers Save/Share with the card as the preview);
    // the overlay's small Share file button keeps the file share.
    var overlay = $('card-overlay'), oImg = $('co-img');
    function openOverlay() {
      function show() {
        if (!preparedURL) { download(); return; }
        oImg.src = preparedURL;
        overlay.hidden = false;
      }
      if (preparedURL) show();
      else prepare().then(show).catch(show);
    }
    btn.addEventListener('click', openOverlay);
    if (overlay) {
      $('co-close').addEventListener('click', function () { overlay.hidden = true; });
      overlay.addEventListener('click', function (e) { if (e.target === overlay) overlay.hidden = true; });
      $('co-share-file').addEventListener('click', function () {
        if (!sharePrepared()) download();
      });
    }
    window.HRITEY.refreshSharePicture = prepare;
    window.HRITEY.drawCard = function () { return drawCard(day, theme, side); };
    window.HRITEY.drawScoreCanvas = function (score, total) { return drawScoreCanvas(day, theme, score, total); };
  }

  // ---- Quiz --------------------------------------------------------------
  function setupQuiz(day, nextSide) {
    var quiz = $('quiz');
    var introHTML = quiz.innerHTML;
    var qs = day.quiz || [];
    var i = 0, score = 0, running = false;

    function heading() { quiz.appendChild(el('h2', null, 'Today’s Quiz')).id = 'quiz-title'; }
    function start() { i = 0; score = 0; running = true; setBlur(true); show(); }
    function exitButton() {
      var row = el('div', 'quiz-top');
      var b = el('button', 'exit-quiz', 'Exit quiz');
      b.type = 'button';
      b.addEventListener('click', reset);
      row.appendChild(b);
      return row;
    }
    function reset() {
      running = false;
      setBlur(false);
      quiz.innerHTML = introHTML;
      $('quiz-start').addEventListener('click', start);
    }
    function show() {
      var q = qs[i];
      var v = day.verses[q.verse != null ? q.verse : i];
      quiz.textContent = '';
      heading();
      quiz.appendChild(exitButton());
      quiz.appendChild(el('p', 'q-count', 'Question ' + (i + 1) + ' of ' + qs.length));
      quiz.appendChild(el('p', 'q-text', q.q));
      var wrapEl = el('div', 'choices');
      wrapEl.setAttribute('role', 'group');
      wrapEl.setAttribute('aria-label', 'Choices');
      var buttons = q.choices.map(function (txt, idx) {
        var b = el('button', 'choice');
        b.type = 'button';
        b.appendChild(el('span', 'q-letter', 'ABCDEFGHIJ'[idx] + '.'));
        b.appendChild(document.createTextNode(txt));
        b.addEventListener('click', function () { answer(idx, buttons, q, v); });
        wrapEl.appendChild(b);
        return b;
      });
      quiz.appendChild(wrapEl);
      buttons[0].focus({ preventScroll: true });
    }
    function answer(idx, buttons, q, v) {
      var right = idx === q.answer;
      if (right) score++;
      buttons.forEach(function (b, k) {
        b.disabled = true;
        if (k === q.answer) b.classList.add('correct');
        else if (k === idx) b.classList.add('wrong');
      });
      var r = el('div', 'reveal');
      r.appendChild(el('p', 'verdict', (right ? 'That’s right! ' : 'Not quite. ') + 'The answer is: ' + q.choices[q.answer] + '.'));
      r.appendChild(el('p', 'ref', v.ref));
      r.appendChild(verseQuote(v.text));
      quiz.appendChild(r);
      var last = i === qs.length - 1;
      var next = el('button', 'btn', last ? 'See my score' : 'Next');
      next.type = 'button';
      next.addEventListener('click', function () { if (last) done(); else { i++; show(); } });
      quiz.appendChild(next);
      next.focus({ preventScroll: true });
    }
    function done() {
      running = false;
      setBlur(false);
      quiz.textContent = '';
      heading();
      window.HRITEY.lastScore = { score: score, total: qs.length };
      var picBtn = $('share-picture');
      if (picBtn) picBtn.textContent = 'Share my score card';
      if (window.HRITEY.refreshSharePicture) window.HRITEY.refreshSharePicture();
      quiz.appendChild(el('p', 'score', 'You got ' + score + ' of ' + qs.length + '.'));
      quiz.appendChild(el('p', 'sub', score === qs.length ? 'Well done! Glory to God.' : 'Read the verses again and return tomorrow.'));
      if (nextSide) {
        var t = el('p', 'tomorrow');
        t.appendChild(document.createTextNode('Tomorrow: '));
        t.appendChild(el('strong', null, nextSide));
        quiz.appendChild(t);
      }
      var perfect = score === qs.length;
      var again = el('button', 'btn', perfect ? 'Share today’s bread' : 'Try again');
      again.type = 'button';
      again.addEventListener('click', perfect ? scrollToShare : start);
      quiz.appendChild(again);
      again.focus({ preventScroll: true });
    }
    function scrollToShare() {
      var share = document.querySelector('.share');
      if (!share) return;
      var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      share.classList.remove('flash');
      void share.offsetWidth;
      share.classList.add('flash');
      share.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      if (scrollToShare.timer) clearTimeout(scrollToShare.timer);
      scrollToShare.timer = setTimeout(function () { share.classList.remove('flash'); }, 1800);
    }

    if (!qs.length) { quiz.hidden = true; return; }
    $('quiz-start').addEventListener('click', start);
    // Leaving mid-quiz (closing, back/forward) never leaves the verses blurred.
    window.addEventListener('pagehide', function () { if (running) reset(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted && running) reset(); });
  }

  // ---- Social placeholders: accounts not live yet, so don't jump to top ----
  document.querySelectorAll('a[data-soon]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); });
  });

  function showError() {
    $('verses').innerHTML = '';
    $('verses').appendChild(el('li', 'loading', 'Today’s bread could not be loaded. Please refresh the page.'));
    $('quiz').hidden = true;
  }

  window.HRITEY = { ethiopianFor: ethiopianFor, pickDay: pickDay, themeFor: themeFor };
  window.HRITEY.speakable = function (t) { return listen.speakable(t); };

  // Optional ?date=YYYY-MM-DD for local preview only; ignored if invalid.
  var today = new Date();
  try {
    var q = new URLSearchParams(window.location.search).get('date');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) {
      var forced = parseKey(q);
      if (!isNaN(forced.getTime()) && isoDate(forced) === q) today = forced;
    }
  } catch (e) {}
  var todayKey = isoDate(today);
  // Daily style rotation (visual only, same turn as the app): one of the six
  // churches per day drives the accent and the wide-screen side borders.
  var CHURCH_IDS = ['eritrean', 'ethiopian', 'coptic', 'syriac', 'armenian', 'malankara'];
  var dayOrd = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000);
  document.documentElement.setAttribute('data-church', CHURCH_IDS[((dayOrd % 6) + 6) % 6]);
  renderDate(today);


  // ---- Weeks as folders (site, same layout as the app) -------------------
  var GREG_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function sundayOf(k) { var d = parseKey(k); d.setDate(d.getDate() - d.getDay()); return isoDate(d); }
  function quizDone() {
    try { var s = JSON.parse(localStorage.getItem('hritey.streak.v2') || '{}'); return s.dates || []; }
    catch (e) { return []; }
  }
  function siteDayItem(days, k, done) {
    var d = parseKey(k), day = days[k];
    var li = el('li'); var a = el('a'); a.href = '?date=' + k;
    var state = k === todayKey ? 'Today' : (done.indexOf(k) >= 0 ? 'Read' : (k < todayKey ? 'Catch up' : ''));
    a.appendChild(el('span', 'wl-day', WD_SHORT[d.getDay()] + ', ' + GREG_SHORT[d.getMonth()] + ' ' + d.getDate()));
    a.appendChild(el('span', 'wl-side', day ? day.side || '' : ''));
    if (state) { var st2 = el('span', 'wl-state' + (k === todayKey ? ' today' : ''), state); a.appendChild(st2); }
    if (k === todayKey) a.classList.add('today-row');
    li.appendChild(a); return li;
  }
  // Seeds and month folders share the app's pomegranate rules (assets/js/pom.js):
  // 7 seeds filled from the left, one gold grace seed per week for a missed day.
  function siteWeekState(days, sunday, done) {
    return window.HriteyPom.weekState(days, sunday, function (k) { return done.indexOf(k) >= 0; }, isoDate(new Date()));
  }
  function siteSeeds(days, sunday, done) {
    return window.HriteyPom.seedRow(siteWeekState(days, sunday, done));
  }
  function siteWeekRange(sunday) {
    var a = parseKey(sunday), b = parseKey(addDays(sunday, 6));
    return GREG_SHORT[a.getMonth()] + ' ' + a.getDate() + '–' + GREG_SHORT[b.getMonth()] + ' ' + b.getDate();
  }
  function siteFolder(data, sunday, label, done, startOpen) {
    var days = data.days;
    var folder = el('div', 'folder');
    var theme = themeFor(data.weeks, sunday, data.schedule, days);
    var tab = el('button', 'folder-tab'); tab.type = 'button'; tab.setAttribute('aria-expanded', 'false');
    tab.appendChild(el('span', 'folder-theme', label ? (label + (theme ? ' · ' + theme : '')) : (theme || 'Daily Bread')));
    tab.appendChild(el('span', 'folder-range', siteWeekRange(sunday)));
    tab.appendChild(siteSeeds(days, sunday, done));
    var body = el('ol', 'week-list folder-days'); body.hidden = !startOpen;
    if (startOpen) tab.setAttribute('aria-expanded', 'true');
    for (var i = 0; i < 7; i++) body.appendChild(siteDayItem(days, addDays(sunday, i), done));
    tab.addEventListener('click', function () { window.HriteyPom.toggleFolder(tab, body); });
    folder.appendChild(tab); folder.appendChild(body);
    return folder;
  }
  // Weeks by month (same as the app): this month's weeks as cards; each past
  // month is one folder ("November · 2 of 3 full pomegranates") holding its
  // weeks. A week belongs to the month its Sunday falls in.
  function setupSiteFolders(data, key) {
    var box = $('week-folders'); if (!box) return;
    var P = window.HriteyPom;
    box.textContent = '';
    var days = data.days || {}, done = quizDone();
    var current = sundayOf(key);
    box.appendChild(siteFolder(data, current, 'This week', done));
    var seen = {};
    Object.keys(days).forEach(function (k) { seen[sundayOf(k)] = 1; });
    var sundays = Object.keys(seen).filter(function (s) { return s < current; }).sort().reverse();
    var thisMonth = P.monthKey(current), curYear = +thisMonth.slice(0, 4), months = {}, order = [];
    sundays.forEach(function (s) {
      var mk = P.monthKey(s);
      if (mk === thisMonth) { box.appendChild(siteFolder(data, s, '', done)); return; }
      if (!months[mk]) { months[mk] = []; order.push(mk); }
      months[mk].push(s);
    });
    order.forEach(function (mk) {
      var list = months[mk];
      var full = list.filter(function (s) { return siteWeekState(days, s, done).full; }).length;
      var folder = el('div', 'folder month-folder');
      var tab = el('button', 'folder-tab month-tab'); tab.type = 'button'; tab.setAttribute('aria-expanded', 'false');
      var name = P.monthLabel(mk, curYear), summary = P.monthSummary(full, list.length);
      tab.setAttribute('aria-label', name + ' · ' + summary);
      tab.appendChild(el('span', 'folder-theme', name));
      tab.appendChild(el('span', 'folder-range', summary));
      var poms = el('span', 'month-poms'); poms.setAttribute('aria-hidden', 'true');
      list.slice().reverse().forEach(function (s) { poms.appendChild(el('span', 'mini-pom' + (siteWeekState(days, s, done).full ? ' full' : ''))); });
      tab.appendChild(poms);
      var body = el('div', 'folder-days month-weeks'); body.hidden = true;
      list.forEach(function (s) { body.appendChild(siteFolder(data, s, '', done)); });
      tab.addEventListener('click', function () { P.toggleFolder(tab, body); });
      folder.appendChild(tab); folder.appendChild(body); box.appendChild(folder);
    });
  }
  function setupSiteFamily(data) {
    var box = $('family-card'); if (!box) return;
    var fam = (data.app && data.app.family) || {};
    var ep = (fam.episodes || [])[0];
    if (!ep) { box.closest('.family-card').hidden = true; return; }
    var card = el('a', 'ep-card'); card.href = ep.url || '#'; card.target = '_blank'; card.rel = 'noopener noreferrer';
    var media = el('span', 'ep-media');
    var vid = (ep.url || '').match(/[?&]v=([\w-]{6,})/);
    var thumb = ep.thumbnail_url || (vid ? 'https://i.ytimg.com/vi/' + vid[1] + '/hqdefault.jpg' : '');
    if (thumb) { var img = document.createElement('img'); img.src = thumb; img.alt = ''; img.loading = 'lazy'; media.appendChild(img); }
    media.appendChild(el('span', 'ep-play', '▶'));
    card.appendChild(media);
    var bodyTxt = el('span', 'ep-body');
    bodyTxt.appendChild(el('span', 'ep-latest', 'Latest episode'));
    bodyTxt.appendChild(el('span', 'ep-title', ep.title || ''));
    if (ep.note) bodyTxt.appendChild(el('span', 'ep-note', ep.note));
    bodyTxt.appendChild(el('span', 'ep-watch', 'Watch'));
    card.appendChild(bodyTxt);
    if (vid) {
      card.addEventListener('click', function (ev) {
        // Phones: let the card's YouTube link open directly (YouTube app
        // on iOS). Inline embed only on wider screens (iPad/desktop).
        if (!window.matchMedia('(min-width:700px)').matches) return;
        ev.preventDefault();
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + vid[1] + '?autoplay=1&playsinline=1&rel=0';
        f.title = ep.title || 'Hritey Family episode';
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        f.allow = 'accelerometer; autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
        media.textContent = ''; media.appendChild(f);
      });
    }
    box.appendChild(card);
  }

  fetch('data/days.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) {
      var days = data.days || {};
      var key = pickDay(days, todayKey);
      if (!key) throw new Error('no days');
      var day = days[key];
      var theme = themeFor(data.weeks, key, data.schedule, days);
      var next = days[addDays(key, 1)];
      renderTheme(theme, day.side);
      var watch = $('watch');
      if (watch) {
        // Today's own video when there is one; otherwise the most recent
        // earlier day's video with a small "arrives at 6 PM" line — never
        // an empty placeholder when a recent video exists.
        var ownV = day.video && day.video.youtube_id ? day.video : null;
        var fallbackV = null;
        if (!ownV) {
          var earlierV = Object.keys(days).filter(function (k) { return k < key && days[k].video && days[k].video.youtube_id; }).sort();
          if (earlierV.length) fallbackV = days[earlierV[earlierV.length - 1]].video;
        }
        var vsrcV = ownV || fallbackV;
        watch.href = (vsrcV && vsrcV.url) ? vsrcV.url
          : (vsrcV && vsrcV.youtube_id)
          ? 'https://www.youtube.com/watch?v=' + vsrcV.youtube_id
          : 'https://www.youtube.com/@hriteyofficial';
        var vid = vsrcV && vsrcV.youtube_id;
        var wrapV = $('video-wrap'), posterV = $('video-poster');
        if (wrapV && posterV) {
          var thumbV = (vsrcV && vsrcV.thumbnail_url) || (vid ? 'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg' : '');
          if (thumbV) { posterV.classList.add('has-img'); posterV.style.backgroundImage = 'url("' + thumbV + '")'; }
          var orientV = (vsrcV && vsrcV.orientation) || ((vsrcV && vsrcV.url && vsrcV.url.indexOf('/shorts/') >= 0) ? 'portrait' : 'landscape');
          wrapV.classList.toggle('portrait', orientV === 'portrait');
          var titleElV = $('video-title'), noteElV = $('video-note');
          if (fallbackV) {
            if (titleElV) { titleElV.textContent = fallbackV.title || ''; titleElV.hidden = !fallbackV.title; }
            if (noteElV) { noteElV.textContent = 'Today’s new video arrives at 6 PM'; noteElV.hidden = false; }
          } else {
            if (titleElV) titleElV.hidden = true;
            if (noteElV) noteElV.hidden = true;
          }
          var playInlineV = function () {
            var f = document.createElement('iframe');
            f.src = 'https://www.youtube-nocookie.com/embed/' + vid + '?autoplay=1&playsinline=1&rel=0';
            f.title = (vsrcV && vsrcV.title) || "Today's Daily Bread video";
            f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            f.allow = 'accelerometer; autoplay; encrypted-media; picture-in-picture';
            f.allowFullscreen = true;
            wrapV.textContent = ''; wrapV.appendChild(f);
            var cardV = wrapV.closest('.bread'); if (cardV) cardV.classList.add('is-playing');
          };
          if (vid && fallbackV && !window.matchMedia('(min-width:700px)').matches) {
            // Fallback on phones: tap opens the video in YouTube (the app
            // on iOS); on wider screens it plays inline.
            $('play-overlay').addEventListener('click', function () { window.open(watch.href, '_blank', 'noopener'); });
          } else if (vid) {
            $('play-overlay').addEventListener('click', playInlineV);
            watch.addEventListener('click', function (ev) { ev.preventDefault(); playInlineV(); });
          } else {
            $('play-overlay').addEventListener('click', function () { window.open(watch.href, '_blank', 'noopener'); });
          }
        }
      }
      renderNotice(key, todayKey);
      renderVerses(day, data.glossary);
      listen.set(day, key, data.audio_version);
      setupShare(day, theme);
      setupQuiz(day, next && next.side);
      try { setupSiteFolders(data, key); } catch (e) {}
      try { setupSiteFamily(data); } catch (e) {}
    })
    .catch(showError);
})();
