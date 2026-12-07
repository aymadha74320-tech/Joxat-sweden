/* Joxat Sweden – egna figurer och laddningsskärm.
   Laddas först i index.html så att laddningsskärmen syns direkt. Allt är ritat för Joxat
   (inga lånade karaktärer). Rörelsen är ren CSS och stängs av med "minska rörelse". */
(function () {
  'use strict';

  // ---- Stående figurer (viewBox 0 0 100 190) --------------------------------
  // En figur = hud, hår, tröja, byxor + ett föremål som visar vad man hjälper till med.
  var PROPS = {
    // Städning: hink och gnistor
    clean: '<g><path d="M70 112l-3 28q0 4 4 4h14q4 0 4-4l-3-28z" fill="#3b82c4"/><ellipse cx="78" cy="112" rx="10" ry="3.5" fill="#6fa8dc"/><path d="M69 112q9-17 18 0" fill="none" stroke="#3b4252" stroke-width="2.4" stroke-linecap="round"/>' +
           '<path d="M16 58l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#ffd34d"/><path d="M90 48l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#ffd34d"/></g>',
    // Trädgård: kratta och planta
    garden: '<g><line x1="80" y1="52" x2="84" y2="170" stroke="#8b5a2b" stroke-width="4" stroke-linecap="round"/><path d="M72 52h20" stroke="#8b5a2b" stroke-width="4" stroke-linecap="round"/><path d="M73 52v8M78 52v8M83 52v8M88 52v8M92 52v8" stroke="#8b5a2b" stroke-width="2.4" stroke-linecap="round"/>' +
            '<path d="M14 160h14l-2 16h-10z" fill="#c2703a"/><path d="M21 160q-9-6-8-18 8 2 8 12 0-12 9-16 2 12-9 22z" fill="#3aa86b"/></g>',
    // Flytt: kartong i famnen
    move: '<g><rect x="22" y="86" width="56" height="42" rx="4" fill="#d9a96c"/><rect x="22" y="86" width="56" height="10" rx="3" fill="#c2924f"/><rect x="45" y="86" width="10" height="42" fill="#e9c08a" opacity=".85"/><path d="M30 112h14" stroke="#b07a3a" stroke-width="2.4" stroke-linecap="round"/></g>',
    // Läxhjälp: bok och ryggsäck
    study: '<g><rect x="60" y="102" width="32" height="24" rx="3" fill="#7c5cc4" transform="rotate(-10 76 114)"/><path d="M62 108l28-5M62 113l28-5" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/>' +
           '<path d="M34 66v38M66 66v38" stroke="#e8630a" stroke-width="4" stroke-linecap="round" opacity=".9"/></g>'
  };
  var HAIR = {
    short: function (c) { return '<path d="M30 38q0-20 20-20t20 20q-6-9-20-9t-20 9z" fill="' + c + '"/>'; },
    long: function (c) { return '<path d="M28 44q-2-26 22-26t22 26v20q-4-6-6-20-8-4-16-4t-16 4q-2 14-6 20z" fill="' + c + '"/>'; },
    bun: function (c) { return '<circle cx="50" cy="15" r="9" fill="' + c + '"/><path d="M30 38q0-18 20-18t20 18q-6-8-20-8t-20 8z" fill="' + c + '"/>'; },
    cap: function (c) { return '<path d="M29 36q1-19 21-19t21 19z" fill="' + c + '"/><path d="M60 33h22q-2 6-12 6z" fill="' + c + '"/>'; }
  };
  var FIGS = [
    { shirt: '#e8630a', pants: '#2b3a5c', skin: '#f2c7a5', hair: 'bun', hc: '#3b2a20', prop: 'clean' },
    { shirt: '#2f9e6e', pants: '#3d4a3a', skin: '#c98d62', hair: 'cap', hc: '#1f6b4a', prop: 'garden' },
    { shirt: '#243b6b', pants: '#4a4f5c', skin: '#8d5a3b', hair: 'short', hc: '#1f1f1f', prop: 'move' },
    { shirt: '#0e9aa7', pants: '#2b3a5c', skin: '#f5d5b8', hair: 'long', hc: '#b5651d', prop: 'study' }
  ];

  function figure(i, cls) {
    var f = FIGS[i % FIGS.length];
    return '<svg class="jx-fig ' + (cls || '') + '" viewBox="0 0 100 190" aria-hidden="true" focusable="false">' +
      '<ellipse cx="50" cy="184" rx="28" ry="5" fill="rgba(0,0,0,.14)"/>' +
      '<rect x="37" y="112" width="11" height="64" rx="5" fill="' + f.pants + '"/><rect x="52" y="112" width="11" height="64" rx="5" fill="' + f.pants + '"/>' +
      '<ellipse cx="42" cy="178" rx="9" ry="5" fill="#2a2f3a"/><ellipse cx="58" cy="178" rx="9" ry="5" fill="#2a2f3a"/>' +
      '<path d="M32 70q-12 18-8 38" fill="none" stroke="' + f.shirt + '" stroke-width="10" stroke-linecap="round"/>' +
      '<path d="M68 70q12 18 8 38" fill="none" stroke="' + f.shirt + '" stroke-width="10" stroke-linecap="round"/>' +
      '<circle cx="25" cy="111" r="5.5" fill="' + f.skin + '"/><circle cx="75" cy="111" r="5.5" fill="' + f.skin + '"/>' +
      '<rect x="30" y="62" width="40" height="58" rx="15" fill="' + f.shirt + '"/>' +
      '<rect x="44" y="52" width="12" height="12" rx="4" fill="' + f.skin + '"/>' +
      '<circle cx="50" cy="38" r="20" fill="' + f.skin + '"/>' +
      HAIR[f.hair](f.hc) +
      '<circle cx="43" cy="40" r="2.2" fill="#2a2f3a"/><circle cx="57" cy="40" r="2.2" fill="#2a2f3a"/>' +
      '<path d="M44 48q6 5 12 0" fill="none" stroke="#2a2f3a" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="39" cy="46" r="3" fill="#f08a6a" opacity=".35"/><circle cx="61" cy="46" r="3" fill="#f08a6a" opacity=".35"/>' +
      PROPS[f.prop] + '</svg>';
  }

  // Bakgrundsscen: fyra figurer som står på en mjuk kulle, fast längst ned och bakom innehållet.
  function scene() {
    var h = '<div class="jx-scene" aria-hidden="true"><div class="jx-hill"></div><div class="jx-row">';
    for (var i = 0; i < 4; i++) h += '<span class="jx-slot" style="--d:' + (i * 0.35) + 's">' + figure(i) + '</span>';
    return h + '</div></div>';
  }

  // ---- Kugghjul ---------------------------------------------------------------
  function gear(cx, cy, ro, ri, n, hub) {
    var step = Math.PI * 2 / n, d = '', k, a;
    function pt(r, ang) { return (cx + r * Math.cos(ang)).toFixed(1) + ' ' + (cy + r * Math.sin(ang)).toFixed(1); }
    for (k = 0; k < n; k++) {
      a = k * step;
      d += (k ? 'L' : 'M') + pt(ri, a - 0.30 * step) + 'L' + pt(ro, a - 0.15 * step) + 'L' + pt(ro, a + 0.15 * step) + 'L' + pt(ri, a + 0.30 * step);
    }
    d += 'Z';
    d += 'M' + (cx + hub) + ' ' + cy + 'a' + hub + ' ' + hub + ' 0 1 0 ' + (-2 * hub) + ' 0a' + hub + ' ' + hub + ' 0 1 0 ' + (2 * hub) + ' 0Z';
    return d;
  }

  // ---- Laddningsskärm: kugghjul, rullband med jobb och en figur som tar emot ----
  function loading(msg) {
    var items =
      '<g class="ld-item" style="animation-delay:0s"><rect x="0" y="-14" width="18" height="14" rx="2" fill="#d9a96c"/><rect x="7" y="-14" width="4" height="14" fill="#e9c08a"/></g>' +
      '<g class="ld-item" style="animation-delay:-1.1s"><path d="M1 -15h16l-2 15h-12z" fill="#3b82c4"/><path d="M3 -15q6 -8 12 0" fill="none" stroke="#3b4252" stroke-width="1.6"/></g>' +
      '<g class="ld-item" style="animation-delay:-2.2s"><path d="M3 -8h12l-2 8h-8z" fill="#c2703a"/><path d="M9 -8q-7-4-6-12 6 1 6 8 0-8 7-10 1 9-7 14z" fill="#3aa86b"/></g>';
    var svg =
      '<svg class="ld-art" viewBox="0 0 320 210" role="img" aria-label="Joxat laddar">' +
        '<g class="ld-g1"><path fill-rule="evenodd" d="' + gear(72, 74, 42, 33, 10, 11) + '" fill="#e8630a" stroke="#e8630a" stroke-width="3" stroke-linejoin="round"/></g>' +
        '<g class="ld-g2"><path fill-rule="evenodd" d="' + gear(140, 104, 29, 22, 7, 8) + '" fill="#243b6b" stroke="#243b6b" stroke-width="3" stroke-linejoin="round"/></g>' +
        '<rect x="12" y="168" width="214" height="14" rx="7" fill="#3b4252"/>' +
        '<line class="ld-belt" x1="22" y1="175" x2="216" y2="175" stroke="#8b94a8" stroke-width="3" stroke-dasharray="8 10" stroke-linecap="round"/>' +
        '<circle class="ld-w" cx="19" cy="175" r="5" fill="none" stroke="#c4cada" stroke-width="2" stroke-dasharray="4 4"/><circle class="ld-w" cx="219" cy="175" r="5" fill="none" stroke="#c4cada" stroke-width="2" stroke-dasharray="4 4"/>' +
        '<g transform="translate(22 168)">' + items + '</g>' +
        '<g transform="translate(236 18) scale(.78)">' + figure(0, 'ld-fig').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') + '</g>' +
      '</svg>';
    var words = msg ? '<p class="ld-msg">' + msg + '</p>' :
      '<div class="ld-msgs" aria-live="polite"><span>Ställer i ordning Joxat…</span><span>Hämtar jobb i Växjö…</span><span>Nästan klart…</span></div>';
    return '<div class="ld" role="status">' + svg + '<div class="ld-bar" aria-hidden="true"><i></i></div>' + words + '</div>';
  }

  window.jxFigure = figure;
  window.jxScene = scene;
  window.jxLoading = loading;

  // Första bilden: ersätt texten i index.html direkt.
  var boot = document.querySelector('.boot');
  if (boot) boot.innerHTML = loading();
})();
