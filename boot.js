/* Joxat Sweden – egna figurer och laddningsskärm.
   Laddas först i index.html så att laddningsskärmen syns direkt. Allt är ritat för Joxat
   (inga lånade karaktärer). Rörelsen är ren CSS och stängs av med "minska rörelse". */
(function () {
  'use strict';

  // ---- 3D-tecknade (lera) figurer i helkropp, ritade som SVG (viewBox 0 0 120 230) ----
  function shade(h, a) { var n = parseInt(h.slice(1), 16); function f(c) { return Math.max(0, Math.min(255, Math.round(a < 0 ? c * (1 + a) : c + (255 - c) * a))); } return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); }
  var _kit = 0;
  function kit() {
    var used = {}, pre = 'jx' + (++_kit) + '_';
    return {
      g: function (c) { used[c] = 1; return 'url(#' + pre + c.slice(1) + ')'; },
      defs: function () { return '<defs>' + Object.keys(used).map(function (c) { return '<radialGradient id="' + pre + c.slice(1) + '" cx=".34" cy=".26" r=".9"><stop offset="0" stop-color="' + shade(c, .4) + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + shade(c, -.3) + '"/></radialGradient>'; }).join('') + '</defs>'; }
    };
  }
  var WHO = { old: { skin: '#E9BC98', hair: '#E4E6EC' }, girl: { skin: '#F6D0B0', hair: '#8A4B2A' }, boy: { skin: '#C98D62', hair: '#2B2118' } };

  function prop(k, p, o) {
    var g = k.g;
    switch (p) {
      case 'can': return '<path d="M84 138l-17-12 4-4 17 10z" fill="' + g('#3E8BE0') + '"/><rect x="82" y="130" width="26" height="22" rx="6" fill="' + g('#3E8BE0') + '"/><path d="M86 130q10-16 20 0" fill="none" stroke="#2b5c99" stroke-width="3"/><circle cx="62" cy="128" r="2" fill="#9FD3F5"/><circle cx="58" cy="136" r="2" fill="#9FD3F5"/><circle cx="64" cy="140" r="2" fill="#9FD3F5"/>';
      case 'rake': return '<rect x="97" y="98" width="4" height="116" rx="2" fill="#8B5A2B"/><rect x="86" y="198" width="26" height="6" rx="3" fill="' + g('#9A7650') + '"/><path d="M89 204v8M95 204v8M101 204v8M107 204v8" stroke="#8B5A2B" stroke-width="3" stroke-linecap="round"/><path d="M20 206q8-14 14 0z" fill="' + g('#E9A23B') + '"/><path d="M104 214q6-10 12 0z" fill="' + g('#D2691E') + '"/>';
      case 'shovel': return '<rect x="97" y="94" width="5" height="108" rx="2.5" fill="#9A7650"/><path d="M84 198h30l-4 20h-22z" fill="' + g('#58A6EA') + '"/><circle cx="26" cy="212" r="9" fill="' + g('#FFFFFF') + '"/><circle cx="36" cy="214" r="7" fill="' + g('#FFFFFF') + '"/>';
      case 'spray': return '<path d="M84 186h26l-4 28h-18z" fill="' + g('#58B7E8') + '"/><path d="M88 186q9-14 18 0" fill="none" stroke="#3b4252" stroke-width="3"/><rect x="84" y="124" width="14" height="26" rx="5" fill="' + g('#E0569B') + '"/><rect x="88" y="116" width="8" height="10" rx="3" fill="' + g('#F5F5F8') + '"/><circle cx="26" cy="196" r="4" fill="#fff" opacity=".9"/><circle cx="20" cy="206" r="3" fill="#fff" opacity=".9"/>';
      case 'bag': return '<path d="M84 142h26l-3 38h-20z" fill="' + g('#F5A524') + '"/><path d="M89 142q8-14 16 0" fill="none" stroke="#B26B00" stroke-width="3"/><path d="M96 142c-8-2-12-12-8-18 8 2 12 8 8 18z" fill="' + g('#4FB06D') + '"/><circle cx="104" cy="138" r="5" fill="' + g('#E2564C') + '"/>';
      case 'box': return '<rect x="32" y="112" width="56" height="44" rx="5" fill="' + g('#D9A25E') + '"/><rect x="32" y="112" width="56" height="11" rx="4" fill="' + g('#C2924F') + '"/><rect x="54" y="112" width="12" height="44" fill="#EBC995" opacity=".9"/>';
      case 'laptop': return '<path d="M38 128l5-36h34l5 36z" fill="' + g('#2F3A55') + '"/><path d="M45 124l4-28h22l4 28z" fill="' + g('#58B7E8') + '"/><rect x="32" y="128" width="56" height="9" rx="4" fill="' + g('#B7BECE') + '"/>';
      case 'dog': return '<ellipse cx="100" cy="204" rx="17" ry="11" fill="' + g('#C99A63') + '"/><circle cx="116" cy="192" r="10" fill="' + g('#D9AD78') + '"/><ellipse cx="124" cy="186" rx="4" ry="8" fill="' + g('#8A5A33') + '" transform="rotate(25 124 186)"/><circle cx="119" cy="191" r="1.6" fill="#222"/><circle cx="123" cy="195" r="2" fill="#222"/><rect x="88" y="208" width="6" height="12" rx="3" fill="' + g('#C99A63') + '"/><rect x="104" y="208" width="6" height="12" rx="3" fill="' + g('#C99A63') + '"/><path d="M84 198q-10-10-4-18" fill="none" stroke="#C99A63" stroke-width="5" stroke-linecap="round"/>';
      case 'calendar': return '<rect x="36" y="110" width="48" height="44" rx="6" fill="#fff"/><rect x="36" y="110" width="48" height="13" rx="6" fill="' + g('#E8630A') + '"/><path d="M46 132h6M58 132h6M70 132h6M46 142h6M58 142h6M70 142h6" stroke="#9aa3b5" stroke-width="3" stroke-linecap="round"/><circle cx="58" cy="142" r="5" fill="none" stroke="#E8630A" stroke-width="2"/>';
      case 'coins': return '<ellipse cx="60" cy="150" rx="17" ry="6" fill="' + g('#F2B632') + '"/><ellipse cx="60" cy="143" rx="17" ry="6" fill="' + g('#F7C84F') + '"/><ellipse cx="60" cy="136" rx="17" ry="6" fill="' + g('#F2B632') + '"/><ellipse cx="60" cy="129" rx="17" ry="6" fill="' + g('#F7C84F') + '"/><text x="60" y="132" font-size="9" font-weight="700" text-anchor="middle" fill="#9a6a00">kr</text>';
      case 'cog': return '<path fill-rule="evenodd" d="' + gear(98, 124, 16, 11, 8, 4.5) + '" fill="' + g('#8E9BB5') + '"/><rect x="63" y="124" width="26" height="6" rx="3" fill="' + g('#B7BECE') + '" transform="rotate(-30 76 127)"/>';
      case 'clip': return '<rect x="36" y="108" width="46" height="52" rx="6" fill="' + g('#9A7650') + '"/><rect x="41" y="115" width="36" height="41" rx="3" fill="#fff"/><path d="M46 124h26M46 133h26M46 142h18" stroke="#9aa3b5" stroke-width="3" stroke-linecap="round"/><rect x="50" y="104" width="18" height="8" rx="3" fill="' + g('#58606f') + '"/>';
      case 'pack': return '<rect x="22" y="90" width="22" height="46" rx="9" fill="' + g('#E8630A') + '"/><rect x="26" y="112" width="14" height="14" rx="4" fill="' + g('#F5A15B') + '"/>';
      case 'lens': return '<circle cx="98" cy="122" r="12" fill="#CFE9FB" fill-opacity=".55" stroke="' + shade('#58606f', 0) + '" stroke-width="4"/><path d="M107 131l11 11" stroke="#58606f" stroke-width="5" stroke-linecap="round"/>';
      case 'card': return '<rect x="36" y="116" width="48" height="32" rx="5" fill="' + g('#FFFFFF') + '"/><circle cx="50" cy="130" r="7" fill="' + g('#E9BC98') + '"/><path d="M62 126h16M62 133h12" stroke="#9aa3b5" stroke-width="3" stroke-linecap="round"/><circle cx="76" cy="142" r="5" fill="' + g('#2f9e6e') + '"/>';
      case 'bell': return '<path d="M44 150q0-28 16-28t16 28z" fill="' + g('#F2B632') + '"/><rect x="40" y="148" width="40" height="6" rx="3" fill="' + g('#F7C84F') + '"/><circle cx="60" cy="158" r="4" fill="' + g('#D99A12') + '"/>';
      case 'shield': return '<path d="M60 108l24 8v18q0 16-24 26-24-10-24-26v-18z" fill="' + g('#2f9e6e') + '"/><path d="M50 134l8 8 14-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
      case 'hand': return '';
    }
    return '';
  }

  function hat(k, h) {
    var g = k.g;
    if (h === 'straw') return '<ellipse cx="60" cy="38" rx="36" ry="7.5" fill="' + g('#E9C46A') + '"/><path d="M40 38c0-20 40-20 40 0z" fill="' + g('#E9C46A') + '"/><path d="M41 36h38" stroke="#C0392B" stroke-width="4"/>';
    if (h === 'beanie') return '<path d="M36 44c0-26 48-26 48 0z" fill="' + g('#F5821F') + '"/><rect x="36" y="40" width="48" height="8" rx="4" fill="' + g('#F8A75A') + '"/><circle cx="60" cy="22" r="6" fill="' + g('#FFFFFF') + '"/>';
    if (h === 'cap') return '<path d="M36 44c0-24 48-24 48 0z" fill="' + g('#2E3A59') + '"/><path d="M62 42h30c0 6-12 9-30 7z" fill="' + g('#243050') + '"/>';
    if (h === 'flat') return '<path d="M34 42q0-22 26-22t26 22z" fill="' + g('#7A6A58') + '"/><path d="M56 40h36q0 6-18 6z" fill="' + g('#6A5B4B') + '"/>';
    if (h === 'band') return '<path d="M36 46c-2-24 50-24 48 0-9-9-39-9-48 0z" fill="' + g('#E0569B') + '"/>';
    return '';
  }

  // en figur; o = {who,outfit,pants,hat,prop,pose,scarf}
  function char(k, o) {
    var g = k.g, w = o.skin ? { skin: o.skin, hair: o.hair || WHO[o.who].hair } : WHO[o.who], P = o.pants, S = o.outfit, pose = o.pose || 'wave', old = o.who === 'old';
    var s = '<ellipse cx="60" cy="222" rx="38" ry="6" fill="rgba(0,0,0,.16)"/>';
    if (o.prop === 'pack') s += prop(k, 'pack', o);
    if (o.prop === 'dog' || o.prop === 'rake' || o.prop === 'shovel' || o.prop === 'spray') s += '';
    s += '<rect x="42" y="128" width="16" height="82" rx="8" fill="' + g(P) + '"/><rect x="62" y="128" width="16" height="82" rx="8" fill="' + g(P) + '"/>';
    s += '<ellipse cx="48" cy="212" rx="13" ry="7" fill="' + g('#3A3F4D') + '"/><ellipse cx="72" cy="212" rx="13" ry="7" fill="' + g('#3A3F4D') + '"/>';
    s += '<path d="M30 142c0-36 12-62 30-62s30 26 30 62z" fill="' + g(S) + '"/>';
    if (old) s += '<path d="M60 86v54" stroke="' + shade(S, -.35) + '" stroke-width="2"/><circle cx="64" cy="104" r="2" fill="' + shade(S, -.5) + '"/><circle cx="64" cy="118" r="2" fill="' + shade(S, -.5) + '"/><circle cx="64" cy="132" r="2" fill="' + shade(S, -.5) + '"/>';
    else s += '<path d="M38 100c4-8 10-12 16-13" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3" stroke-linecap="round"/>';
    var handL, handR;
    if (pose === 'hold') {
      s += '<ellipse cx="38" cy="118" rx="8" ry="25" fill="' + g(S) + '" transform="rotate(-18 38 118)"/><ellipse cx="82" cy="118" rx="8" ry="25" fill="' + g(S) + '" transform="rotate(18 82 118)"/>';
      handL = [47, 140]; handR = [73, 140];
    } else if (pose === 'side') {
      s += '<ellipse cx="29" cy="118" rx="8" ry="26" fill="' + g(S) + '" transform="rotate(8 29 118)"/><ellipse cx="91" cy="118" rx="8" ry="26" fill="' + g(S) + '" transform="rotate(-8 91 118)"/>';
      handL = [25, 143]; handR = [94, 143];
    } else {
      s += '<ellipse cx="29" cy="118" rx="8" ry="26" fill="' + g(S) + '" transform="rotate(8 29 118)"/><ellipse cx="96" cy="98" rx="8" ry="26" fill="' + g(S) + '" transform="rotate(30 96 98)"/>';
      handL = [25, 143]; handR = [109, 74];
    }
    if (o.prop && o.prop !== 'pack') s += prop(k, o.prop, o);
    s += '<circle cx="' + handL[0] + '" cy="' + handL[1] + '" r="6.5" fill="' + g(w.skin) + '"/><circle cx="' + handR[0] + '" cy="' + handR[1] + '" r="6.5" fill="' + g(w.skin) + '"/>';
    if (o.scarf) s += '<ellipse cx="60" cy="84" rx="19" ry="7" fill="' + g(o.scarf) + '"/><rect x="66" y="84" width="9" height="22" rx="4" fill="' + g(o.scarf) + '"/>';
    s += '<rect x="53" y="72" width="14" height="14" rx="5" fill="' + g(w.skin) + '"/>';
    s += '<circle cx="35" cy="58" r="5.5" fill="' + g(w.skin) + '"/><circle cx="85" cy="58" r="5.5" fill="' + g(w.skin) + '"/>';
    s += '<circle cx="60" cy="56" r="25" fill="' + g(w.skin) + '"/>';
    if (old) {
      s += '<ellipse cx="38" cy="52" rx="6" ry="11" fill="' + g(w.hair) + '"/><ellipse cx="82" cy="52" rx="6" ry="11" fill="' + g(w.hair) + '"/><path d="M42 40q18-10 36 0" fill="none" stroke="' + shade(w.hair, -.1) + '" stroke-width="3" stroke-linecap="round"/>';
    } else if (o.who === 'girl') {
      s += '<path d="M34 58c-5-32 52-36 52 0-7-13-15-19-26-19s-19 6-26 19z" fill="' + g(w.hair) + '"/><ellipse cx="92" cy="72" rx="7" ry="17" fill="' + g(w.hair) + '" transform="rotate(-18 92 72)"/><circle cx="87" cy="55" r="3.4" fill="#E2564C"/>';
    } else {
      s += '<path d="M34 56c-4-30 52-32 52 0-8-10-16-14-26-14s-18 4-26 14z" fill="' + g(w.hair) + '"/>';
    }
    s += '<circle cx="51" cy="58" r="2.8" fill="#2b2118"/><circle cx="69" cy="58" r="2.8" fill="#2b2118"/><circle cx="52" cy="57" r="1" fill="#fff"/><circle cx="70" cy="57" r="1" fill="#fff"/>';
    s += '<path d="M52 68c4 5 12 5 16 0" fill="none" stroke="#2b2118" stroke-width="2.2" stroke-linecap="round"/><circle cx="43" cy="66" r="3.6" fill="#F08A7A" opacity=".45"/><circle cx="77" cy="66" r="3.6" fill="#F08A7A" opacity=".45"/>';
    if (old) s += '<path d="M50 66c5-5 15-5 20 0-5 3-7-1-10-1s-5 4-10 1z" fill="' + g('#EEF0F5') + '"/><circle cx="51" cy="58" r="8" fill="none" stroke="#58606f" stroke-width="2.2"/><circle cx="69" cy="58" r="8" fill="none" stroke="#58606f" stroke-width="2.2"/><path d="M59 58h2" stroke="#58606f" stroke-width="2.2"/>';
    s += hat(k, o.hat);
    return s;
  }

  // ---- Roller: vilken figur, vilken sak och en hälsning för varje del av appen ----
  var ROLES = {
    start: { m: { who: 'old', outfit: '#6C8EBF', pants: '#4A4F5C', hat: 'flat', pose: 'wave' }, t: 'Hej och välkommen!' },
    kund: { m: { who: 'old', outfit: '#6C8EBF', pants: '#4A4F5C', hat: 'flat', pose: 'wave' }, t: 'Vad behöver du hjälp med idag?' },
    joxare: { m: { who: 'girl', outfit: '#F5821F', pants: '#2B3A5C', pose: 'wave', prop: 'pack' }, t: 'Redo att hjälpa till?' },
    'kund-workers': { m: { who: 'old', outfit: '#8E6CE0', pants: '#4A4F5C', pose: 'side', prop: 'lens' }, t: 'Vem passar dig bäst?' },
    'kund-new': { m: { who: 'girl', outfit: '#3E7BE0', pants: '#2B3A5C', pose: 'hold', prop: 'clip' }, t: 'Berätta vad som ska göras.' },
    'kund-schema': { m: { who: 'girl', outfit: '#34B3A0', pants: '#2B3A5C', pose: 'hold', prop: 'calendar' }, t: 'Här ser du dina bokningar.' },
    'kund-settings': { m: { who: 'old', outfit: '#5A6B8C', pants: '#3D4350', hat: 'flat', pose: 'side', prop: 'cog' }, t: 'Ställ in det som passar dig.' },
    'joxare-schema': { m: { who: 'girl', outfit: '#34B3A0', pants: '#2B3A5C', pose: 'hold', prop: 'calendar' }, t: 'Dina kommande jobb.' },
    'joxare-wallet': { m: { who: 'girl', outfit: '#C9732F', pants: '#2B3A5C', pose: 'hold', prop: 'coins' }, t: 'Dina intjänade pengar.' },
    'joxare-profile': { m: { who: 'girl', outfit: '#8E6CE0', pants: '#2B3A5C', pose: 'hold', prop: 'card' }, t: 'Så ser kunderna dig.' },
    'joxare-settings': { m: { who: 'old', outfit: '#5A6B8C', pants: '#3D4350', hat: 'flat', pose: 'side', prop: 'cog' }, t: 'Ställ in det som passar dig.' },
    admin: { m: { who: 'old', outfit: '#2F9E6E', pants: '#3D4350', pose: 'hold', prop: 'shield' }, t: 'Allt under kontroll.' },
    tradgard: { m: { who: 'old', outfit: '#4FB06D', pants: '#5B4A3A', hat: 'straw', pose: 'side', prop: 'can' }, t: 'Trädgården blir fin!' },
    sno: { m: { who: 'girl', outfit: '#3E8BE0', pants: '#2B3A5C', hat: 'beanie', pose: 'side', prop: 'shovel', scarf: '#E2564C' }, t: 'Vi skottar fram!' },
    stad: { m: { who: 'girl', outfit: '#E0569B', pants: '#2B3A5C', hat: 'band', pose: 'side', prop: 'spray' }, t: 'Skinande rent!' },
    arenden: { m: { who: 'old', outfit: '#8E6CE0', pants: '#4A4F5C', hat: 'flat', pose: 'side', prop: 'bag' }, t: 'Vi handlar åt dig.' },
    bara: { m: { who: 'boy', outfit: '#E2564C', pants: '#2E3A59', hat: 'cap', pose: 'hold', prop: 'box' }, t: 'Tunga lyft? Vi tar det!' },
    teknik: { m: { who: 'girl', outfit: '#34B3A0', pants: '#2B3A5C', pose: 'hold', prop: 'laptop' }, t: 'Tekniken ska vara enkel.' },
    djur: { m: { who: 'old', outfit: '#F0B429', pants: '#5B4A3A', hat: 'flat', pose: 'side', prop: 'dog' }, t: 'Vovve väntar på promenad!' },
    annat: { m: { who: 'girl', outfit: '#5A6B8C', pants: '#2B3A5C', pose: 'hold', prop: 'clip' }, t: 'Berätta, så fixar vi det.' }
  };
  ROLES.login = ROLES.kund;
  var HELP = {
    old: { who: 'old', outfit: '#6C8EBF', pants: '#4A4F5C', hat: 'flat', pose: 'wave' },
    girl: { who: 'girl', outfit: '#F5821F', pants: '#2B3A5C', pose: 'wave' }
  };

  function pair(key, half) {
    var r = ROLES[key] || ROLES.kund, k = kit();
    var m = r.m, h = HELP[m.who === 'old' ? 'girl' : 'old'];
    var svg = '<svg class="jx-pair" viewBox="0 0 250 ' + (half ? 148 : 232) + '" aria-hidden="true" focusable="false">DEFS' +
      '<g transform="translate(118 8) scale(.96)"><g class="jx-lean jx-lean-r">' + char(k, h) + '</g></g>' +
      '<g transform="translate(6 0)"><g class="jx-lean jx-lean-l">' + char(k, m) + '</g></g></svg>';
    return { svg: svg.replace('DEFS', k.defs()), t: r.t };
  }

  // Fast bakgrund för en sida: figurerna står längst ned bakom innehållet.
  function bg() { return ''; }
  // Rad av halva figurer längst ned, bakom menyraden (som hos Yepstr, men egna figurer)
  function strip() { return ''; }
  function stripOld() {
    var k = kit(), L = [
      { who: 'boy', skin: '#8D5A3B', hair: '#1F1F1F', outfit: '#E2564C', pants: '#2E3A59', pose: 'side' },
      { who: 'girl', skin: '#C98D62', hair: '#2B2118', outfit: '#34B3A0', pants: '#2B3A5C', pose: 'side' },
      { who: 'old', outfit: '#6C8EBF', pants: '#4A4F5C', hat: 'flat', pose: 'side' },
      { who: 'girl', outfit: '#F5821F', pants: '#2B3A5C', pose: 'side' },
      { who: 'boy', skin: '#F6D0B0', hair: '#D9B26A', outfit: '#8E6CE0', pants: '#2E3A59', hat: 'cap', pose: 'side' }
    ], g = '', i;
    for (i = 0; i < L.length; i++) g += '<g transform="translate(' + (6 + i * 108) + ' ' + (i % 2 ? 14 : 4) + ') scale(.82)">' + char(k, L[i]) + '</g>';
    return '<div class="jx-strip" aria-hidden="true"><svg viewBox="0 0 560 120" preserveAspectRatio="xMidYMax slice" focusable="false">' + k.defs() + g + '</svg></div>';
  }
  // Avslutande bild längst ned på sidan (som en bookend), samma par som överst
  function end(key) { var p = pair(key, false); return '<div class="jx-end" aria-hidden="true">' + p.svg + '</div>'; }
  function bgOld(key, nonav) {
    var p = pair(key);
    return '<div class="jx-bg' + (nonav ? ' nonav' : '') + '" aria-hidden="true">' + p.svg + '</div>';
  }
  // En enda figur (för kort och knappar)
  function one(key, px) {
    var c, r = ROLES[key] || ROLES.kund, k = kit(), o = {}; for (var x in r.m) o[x] = r.m[x];
    if (o.pose === 'wave' && key !== 'kund' && key !== 'joxare' && key !== 'start') o.pose = 'side';
    return '<svg class="jx-one" viewBox="0 0 130 138" width="' + px + '" height="' + Math.round(px * 138 / 130) + '" aria-hidden="true" focusable="false">' + (c = char(k, o), k.defs() + c) + '</svg>';
  }
  // Liten figur för tomma lägen: växlar mellan gamling och tjej, höjer axlarna
  var _mini = 0;
  function crowd() {
    var k = kit(), L = [
      { who: 'boy', skin: '#8D5A3B', hair: '#1F1F1F', outfit: '#E2564C', pants: '#2E3A59', pose: 'side' },
      { who: 'girl', skin: '#C98D62', hair: '#2B2118', outfit: '#34B3A0', pants: '#2B3A5C', pose: 'side' },
      { who: 'old', outfit: '#6C8EBF', pants: '#4A4F5C', hat: 'flat', pose: 'side' },
      { who: 'girl', outfit: '#F5821F', pants: '#2B3A5C', pose: 'side' },
      { who: 'boy', skin: '#F6D0B0', hair: '#D9B26A', outfit: '#8E6CE0', pants: '#2E3A59', hat: 'cap', pose: 'side' }
    ], g = '', i;
    for (i = 0; i < L.length; i++) g += '<g transform="translate(' + (6 + i * 108) + ' ' + (i % 2 ? 14 : 4) + ') scale(.82)">' + char(k, L[i]) + '</g>';
    return '<svg class="jx-crowd" viewBox="0 0 560 112" focusable="false">' + k.defs() + g + '</svg>';
  }
  function mini() { return crowd(); }
  function miniOld() {
    var c, k = kit(), o = _mini++ % 2 ? { who: 'girl', outfit: '#3E7BE0', pants: '#2B3A5C', pose: 'wave' } : { who: 'old', outfit: '#8E6CE0', pants: '#4A4F5C', hat: 'flat', pose: 'wave' };
    return '<svg class="jx-mini" viewBox="0 0 130 230" height="96" width="54" aria-hidden="true" focusable="false">' + (c = char(k, o), k.defs() + c) + '</svg>';
  }
  // Banner överst på en sida: pratbubbla till vänster, paret till höger
  function hero(key) {
    var p = pair(key, true);
    var pill = key === 'kund' ? '<a class="jx-search" href="#kund-new"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>Sök tjänst<span class="jx-ex">, t.ex. snöskottning</span></a>' : '';
    return '<section class="jx-hero' + (pill ? ' has-pill' : '') + '"><div class="jx-hero-t">' + p.t + '</div><div class="jx-hero-art" aria-hidden="true">' + p.svg + '</div>' + pill + '</section>';
  }
  // Inloggning: två figurer som hjälper varandra, tätt ihop
  function helpers(role) {
    var k = kit(), kundSide = role !== 'joxare';
    var A = kundSide ? { who: 'old', outfit: '#6C8EBF', pants: '#4A4F5C', hat: 'flat', pose: 'hold', prop: 'laptop' } : { who: 'girl', outfit: '#8E6CE0', pants: '#2B3A5C', pose: 'hold', prop: 'card' };
    var B = kundSide ? { who: 'girl', outfit: '#F5821F', pants: '#2B3A5C', pose: 'wave' } : { who: 'old', outfit: '#2F9E6E', pants: '#4A4F5C', hat: 'flat', pose: 'wave' };
    var t = kundSide ? 'Jag hjälper dig logga in!' : 'Tillsammans fixar vi det!';
    var svg = '<svg class="jx-pair" viewBox="0 0 220 150" aria-hidden="true" focusable="false">DEFS<g transform="translate(96 6) scale(.97)">' + char(k, B) + '</g><g transform="translate(0 0)">' + char(k, A) + '</g></svg>';
    return '<section class="jx-hero jx-help" aria-hidden="true"><div class="jx-hero-t">' + t + '</div>' + svg.replace('DEFS', k.defs()) + '</section>';
  }
  function figure(i, cls) {
    var k = kit(), o = ROLES[['kund', 'tradgard', 'bara', 'teknik'][i % 4]].m;
    var inner = char(k, o);
    return '<svg class="jx-fig ' + (cls || '') + '" viewBox="0 0 120 230" aria-hidden="true" focusable="false">' + k.defs() + inner + '</svg>';
  }
  // en hel figur för en roll, till startsidan
  function person(key, cls) {
    var k = kit(), r = ROLES[key] || ROLES.kund, o = {}; for (var x in r.m) o[x] = r.m[x];
    return '<svg class="jx-person ' + (cls || '') + '" viewBox="0 0 120 232" aria-hidden="true" focusable="false">' + (function () { var c = char(k, o); return k.defs() + c; })() + '</svg>';
  }
  function scene() { return bg('login', true); }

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
  function ldChar() { var k = kit(), o = { who: 'girl', outfit: '#F5821F', pants: '#2B3A5C', pose: 'wave' }, c = char(k, o); return '<svg class="ld-fig" x="228" y="6" width="84" height="160" viewBox="0 0 120 230">' + k.defs() + c + '</svg>'; }
  function loading(msg) {
    var logo = '<svg viewBox="0 0 120 120" width="76" height="76" aria-hidden="true"><defs><radialGradient id="ldlg" cx="30%" cy="18%" r="95%"><stop offset="0" stop-color="#FFC27A"/><stop offset=".45" stop-color="#F5821F"/><stop offset="1" stop-color="#B9460C"/></radialGradient></defs><rect width="120" height="120" rx="28" fill="url(#ldlg)"/><g transform="translate(6 0) skewX(-8)"><path d="M26 56 H40 M20 68 H35" stroke="#fff" stroke-opacity=".75" stroke-width="6" stroke-linecap="round"/><circle cx="68" cy="30" r="9.5" fill="#fff"/><path d="M66 48 V78 Q66 94 50 94 Q42 94 37 89" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/></g></svg>';
    var words = msg ? '<p class="ld2-msg">' + msg + '</p>' :
      '<div class="ld2-msgs" aria-live="polite"><span>Ställer i ordning Joxat…</span><span>Hämtar jobb i Växjö…</span><span>Nästan klart…</span></div>';
    return '<div class="ld2" role="status" aria-label="Joxat laddar">' +
      '<div class="ld2-mark"><i class="ld2-w"></i><i class="ld2-w"></i><i class="ld2-w"></i><span class="ld2-logo">' + logo + '</span></div>' +
      '<div class="ld2-name">joxat</div>' +
      '<div class="ld2-figs" aria-hidden="true"><span class="ld2-f a">' + person('kund') + '</span><span class="ld2-f b">' + person('joxare') + '</span></div>' +
      '<div class="ld2-bar" aria-hidden="true"><i></i></div>' + words + '</div>';
  }

  window.jxFigure = figure;
  window.jxPerson = person;
  window.jxScene = scene;
  window.jxBg = bg;
  window.jxOne = one;
  window.jxMini = mini;
  window.jxHero = hero;
  window.jxEnd = end;
  window.jxStrip = strip;
  window.jxHelp = helpers;
  window.jxLoading = loading;

  // Första bilden: ersätt texten i index.html direkt.
  var boot = document.querySelector('.boot');
  if (boot) boot.innerHTML = loading();
})();

/* Visa lösenord: varje lösenordsfält får en ögonknapp. Större text: sparas på enheten. */
(function () {
  var EYE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function wrap(inp) {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    var box = document.createElement('span'); box.className = 'pwbox';
    inp.parentNode.insertBefore(box, inp); box.appendChild(inp);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pweye'; b.setAttribute('aria-label', 'Visa lösenord'); b.innerHTML = EYE;
    b.addEventListener('click', function (e) { e.preventDefault(); var show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = show ? EYE_OFF : EYE; b.setAttribute('aria-label', show ? 'Dölj lösenord' : 'Visa lösenord'); inp.focus(); });
    box.appendChild(b);
  }
  function scan() { var l = document.querySelectorAll('input[type=password]:not([data-eye])'); for (var i = 0; i < l.length; i++) wrap(l[i]); }
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', scan); scan();
  try { if (localStorage.getItem('jx-bigtext') === '1') document.documentElement.classList.add('bigtext'); } catch (e) {}
  window.jxBigText = function (on) { document.documentElement.classList.toggle('bigtext', !!on); try { localStorage.setItem('jx-bigtext', on ? '1' : '0'); } catch (e) {} };
})();

/* Ingen internetanslutning: tydlig banner överst tills nätet är tillbaka */
(function () {
  function bar(on) {
    var b = document.getElementById('jx-offline');
    if (!on) { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement('div'); b.id = 'jx-offline'; b.setAttribute('role', 'alert');
    b.textContent = 'Ingen internetanslutning. Det du gör sparas inte förrän du är online igen.';
    document.body.appendChild(b);
  }
  addEventListener('offline', function () { bar(true); });
  addEventListener('online', function () { bar(false); });
  addEventListener('DOMContentLoaded', function () { if (navigator.onLine === false) bar(true); });
})();
