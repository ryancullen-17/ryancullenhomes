/* Market dashboard: one area (plus up to two to compare), driven by the property type and period controls. */
(function () {
  var root = document.querySelector('[data-mkd]');
  if (!root) return;
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  var PER_YEAR = { ytd: 4, q: 4, m: 4, y25: 3, y24: 2, y23: 1, y22: 0 };
  var TYPE_LABEL = { all: 'all homes', sf: 'single-family homes', condo: 'condos', multi: '2–4 family homes' };
  var COLORS = ['#0F1C2E', '#B8892F', '#2F7A6D'];
  var STATE_KEY = 'state|Massachusetts';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  var state = { area: STATE_KEY, compare: [], type: 'all', period: ($('[data-mk-period]', document) || {}).value || 'ytd', metric: 'price', grain: 'm', showState: true };
  var meta = null, idx = null, byKey = {}, bySlug = {}, labels = {}, cache = {};

  // ---------- formatting ----------
  function usd(n) { return n == null ? '\u2013' : '$' + Math.round(n).toLocaleString('en-US'); }
  function usdK(n) { if (n == null) return '\u2013'; if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M'; return '$' + Math.round(n / 1000) + 'K'; }
  function num(n) { return n == null ? '\u2013' : Number(n).toLocaleString('en-US'); }
  function pct(n, d) { return n == null ? '\u2013' : (n * 100).toFixed(d == null ? 0 : d) + '%'; }
  function chg(n, d) { return n == null ? '\u2013' : (n >= 0 ? '+' : '\u2212') + Math.abs(n * 100).toFixed(d == null ? 1 : d) + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cls(v) { return v == null ? '' : v >= 0 ? 'up' : 'down'; }
  var METRIC = {
    price: { label: 'Median sold price', col: 1, axis: usdK, tip: usd },
    ppsf: { label: 'Median price per sq ft', col: 2, axis: usd, tip: usd },
    n: { label: 'Homes sold', col: 0, axis: num, tip: num, zero: true },
    dto: { label: 'Median days to offer', col: 3, axis: function (v) { return Math.round(v); }, tip: function (v) { return v == null ? '\u2013' : Math.round(v) + ' days'; }, zero: true },
    stl: { label: 'Median sale-to-list', col: 4, axis: function (v) { return (v * 100).toFixed(0) + '%'; }, tip: function (v) { return pct(v, 1); } },
    over: { label: 'Sold over asking', col: 5, axis: function (v) { return (v * 100).toFixed(0) + '%'; }, tip: function (v) { return pct(v); }, zero: true },
    cut: { label: 'Sales with a price cut', col: 6, axis: function (v) { return (v * 100).toFixed(0) + '%'; }, tip: function (v) { return pct(v); }, zero: true }
  };

  // ---------- data access ----------
  function areaName(key) { return key.split('|').slice(1).join('|'); }
  function areaKind(key) { return key.split('|')[0]; }
  function labelOf(key) {
    var k = areaKind(key), n = areaName(key);
    return k === 'state' ? 'Massachusetts (statewide)' : k === 'neighborhood' ? n + ' (Boston neighborhood)' : n;
  }
  function shortName(key) { return areaKind(key) === 'state' ? 'Massachusetts' : areaName(key); }
  function per(key, period, type) { var a = byKey[key]; var p = a && a.p[period || state.period]; return p ? p[type || state.type] : null; }
  function since(key, type, minN) {
    var a = byKey[key], t = a && a.tr && a.tr[type || state.type];
    if (!t) return null;
    var f = t[0], l = t[t.length - 1];
    if (!f[0] || !l[0] || f[1] < (minN || 1) || l[1] < (minN || 1)) return null;
    return l[0] / f[0] - 1;
  }
  function load(key) {
    if (cache[key]) return Promise.resolve(cache[key]);
    var slug = meta.slugs[key];
    if (!slug) return Promise.resolve(null);
    return fetch('/data/market/' + slug + '.json').then(function (r) { return r.json(); }).then(function (d) { cache[key] = d; return d; });
  }
  function T(d, type) { return d && d.types ? d.types[type || state.type] : null; }
  function yi() { return PER_YEAR[state.period] == null ? 4 : PER_YEAR[state.period]; }
  function yearLabel(i) { var y = meta.years[i]; return i === meta.years.length - 1 ? y + ' so far' : String(y); }
  function baseYear(i) { return i === 0 ? meta.years.length - 1 : 0; }

  // ---------- controls ----------
  var areaInput = $('[data-mkd-area]'), addInput = $('[data-mkd-add]'), chips = $('[data-mkd-chips]');
  function keyFromLabel(v) {
    v = (v || '').trim().toLowerCase();
    if (!v) return null;
    var hit = null;
    Object.keys(labels).some(function (k) { if (labels[k].toLowerCase() === v) { hit = k; return true; } return false; });
    if (hit) return hit;
    Object.keys(labels).some(function (k) { if (areaName(k).toLowerCase() === v || (k === STATE_KEY && v === 'massachusetts')) { hit = k; return true; } return false; });
    return hit;
  }
  function select(key, scroll) {
    if (!byKey[key]) return;
    state.area = key;
    state.compare = state.compare.filter(function (k) { return k !== key; });
    areaInput.value = labelOf(key);
    try { history.replaceState(null, '', key === STATE_KEY ? location.pathname : '#' + meta.slugs[key]); } catch (e) {}
    render();
    if (scroll) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  areaInput.addEventListener('change', function () { var k = keyFromLabel(areaInput.value); if (k) select(k); });
  areaInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var k = keyFromLabel(areaInput.value); if (k) select(k); } });
  areaInput.addEventListener('focus', function () { areaInput.select(); });
  function addCompare() {
    var k = keyFromLabel(addInput.value);
    if (!k || k === state.area || state.compare.indexOf(k) >= 0) { addInput.value = ''; return; }
    if (state.compare.length >= 2) state.compare.shift();
    state.compare.push(k); addInput.value = ''; render();
  }
  addInput.addEventListener('change', addCompare);
  addInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addCompare(); } });
  chips.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]'); if (!b) return;
    state.compare = state.compare.filter(function (k) { return k !== b.dataset.rm; }); render();
  });
  $$('[data-type]').forEach(function (b) { b.addEventListener('click', function () { state.type = b.dataset.type; render(); }); });
  var perSel = $('[data-mk-period]', document);
  if (perSel) perSel.addEventListener('change', function () { state.period = perSel.value; render(); });
  $('[data-mkd-metric]').addEventListener('change', function (e) { state.metric = e.target.value; drawTrend(); });
  $$('[data-grain]', root).forEach(function (b) { b.addEventListener('click', function () { state.grain = b.dataset.grain; drawTrend(); }); });
  $('[data-mkd-rank]').addEventListener('change', drawRank);
  $('[data-mkd-rank-kind]').addEventListener('change', drawRank);
  $('[data-mkd-ranklist]').addEventListener('click', function (e) { var b = e.target.closest('[data-key]'); if (b) select(b.dataset.key, true); });
  $('[data-mkd-legend]').addEventListener('click', function (e) { var b = e.target.closest('[data-toggle-state]'); if (b) { state.showState = !state.showState; drawTrend(); } });
  document.addEventListener('click', function (e) { var b = e.target.closest('.mk-open-dash'); if (b) select(b.dataset.area, true); });
  $$('[data-mkd-c]').forEach(function (el) { el.addEventListener('input', drawCost); el.addEventListener('change', drawCost); });

  // ---------- render ----------
  var token = 0;
  function render() {
    var my = ++token, keys = [state.area].concat(state.compare);
    if (keys.indexOf(STATE_KEY) < 0) keys.push(STATE_KEY);
    chips.innerHTML = state.compare.map(function (k, i) {
      return '<span class="mkd-chip" style="--c:' + COLORS[i + 1] + '">' + esc(shortName(k)) + '<button type="button" data-rm="' + esc(k) + '" aria-label="Remove ' + esc(shortName(k)) + '">&times;</button></span>';
    }).join('');
    addInput.hidden = false;
    Promise.all(keys.map(load)).then(function () {
      if (my !== token) return;
      drawSnapshot(); drawTrend(); drawBands(); drawBeds(); drawSpeed(); drawNeg(); drawSeason(); drawYears(); drawCost(true); drawRank();
    });
  }

  function drawSnapshot() {
    var k = state.area, r = per(k), s = per(STATE_KEY), isState = k === STATE_KEY, name = shortName(k);
    var plab = (idx.periods[state.period] || '').replace(/\s*\(.*\)$/, '');
    $('[data-mkd-title]').textContent = name + ' housing market' + (state.type === 'all' ? '' : ': ' + TYPE_LABEL[state.type]);
    var kp = $('[data-mkd-kpis]'), lede = $('[data-mkd-lede]');
    if (!r) {
      kp.innerHTML = ''; lede.textContent = 'No ' + TYPE_LABEL[state.type] + ' sold in ' + name + ' in this period. Try another property type or period.';
      $('[data-mkd-temp]').hidden = true; $('[data-mkd-facts]').innerHTML = ''; return;
    }
    var sc = since(k), ss = since(STATE_KEY);
    var vs = function (v, f) { return isState || v == null ? '' : '<em>Massachusetts: ' + f(v) + '</em>'; };
    var cards = [
      ['Median sold price', usd(r.price) + (r.sold < 8 ? '<sup title="Fewer than 8 sales">*</sup>' : ''), r.price_yoy == null ? '' : '<small class="' + cls(r.price_yoy) + '">' + chg(r.price_yoy) + ' vs. a year earlier</small>', vs(s && s.price, usd)],
      ['Homes sold', num(r.sold), r.sold_yoy == null ? '' : '<small class="' + cls(r.sold_yoy) + '">' + chg(r.sold_yoy) + ' vs. a year earlier</small>', ''],
      ['Median price per sq ft', usd(r.ppsf), '', vs(s && s.ppsf, usd)],
      ['Median days to offer', r.dto == null ? '\u2013' : num(r.dto), '<small>List date to accepted offer</small>', vs(s && s.dto, function (v) { return v + ' days'; })],
      ['Sold over asking', pct(r.above), '', vs(s && s.above, pct)],
      ['Median sale-to-list', pct(r.stl, 1), '', vs(s && s.stl, function (v) { return pct(v, 1); })],
      ['Sales with a price cut', pct(r.cut), '<small>Before going under agreement</small>', vs(s && s.cut, pct)],
      ['Median price change since 2022', sc == null ? '\u2013' : '<span class="' + cls(sc) + '">' + chg(sc) + '</span>', '<small>2026 so far vs. 2022</small>', vs(ss, chg)]
    ];
    kp.innerHTML = cards.map(function (c) { return '<div><span>' + c[0] + '</span><b>' + c[1] + '</b>' + c[2] + c[3] + '</div>'; }).join('');

    var parts = [], ONE = { all: 'home', sf: 'single-family home', condo: 'condo', multi: '2–4 family home' };
    var PL = { all: 'Homes', sf: 'Single-family homes', condo: 'Condos', multi: '2–4 family homes' };
    var td = T(cache[k]), yy = PER_YEAR[state.period], vs22 = null;
    if (td && /^(ytd|y25|y24|y23)$/.test(state.period) && td.y[yy] && td.y[0] && td.y[yy].n >= 5 && td.y[0].n >= 5) vs22 = td.y[yy].price / td.y[0].price - 1;
    var bits = [];
    if (r.price_yoy != null) bits.push((r.price_yoy >= 0 ? 'up ' : 'down ') + Math.abs(r.price_yoy * 100).toFixed(1) + '% from a year earlier');
    if (vs22 != null) bits.push(Math.abs(vs22 * 100).toFixed(1) + '% ' + (vs22 >= 0 ? 'above' : 'below') + ' 2022');
    parts.push('In ' + plab + ', the median ' + ONE[state.type] + ' in ' + name + ' sold for ' + usd(r.price) + (bits.length ? ', ' + bits.join(' and ') : '') + '.');
    parts.push(PL[state.type] + ' got an accepted offer in a median of ' + num(r.dto) + ' days, ' + pct(r.above) + ' sold over asking and ' + pct(r.cut) + ' had a price cut first.');
    if (!isState && s && s.price && r.price) parts.push('That median price is ' + Math.abs((r.price / s.price - 1) * 100).toFixed(0) + '% ' + (r.price >= s.price ? 'above' : 'below') + ' the statewide median of ' + usd(s.price) + '.');
    if (r.sold < 25) parts.push('With only ' + r.sold + ' sale' + (r.sold === 1 ? '' : 's') + ', these medians can swing a lot.');
    lede.textContent = parts.join(' ');

    // Competition percentile among towns with enough sales
    var temp = $('[data-mkd-temp]');
    if (isState || r.sold < 25) { temp.hidden = true; }
    else {
      var pool = idx.areas.filter(function (a) { var x = a.kind === 'town' && !a.partial && a.p[state.period] && a.p[state.period][state.type]; return x && x.sold >= 25; })
        .map(function (a) { return a.p[state.period][state.type]; });
      var rankOver = pool.filter(function (x) { return x.above != null && x.above < r.above; }).length / pool.length;
      var rankFast = pool.filter(function (x) { return x.dto != null && x.dto > r.dto; }).length / pool.length;
      var heat = (rankOver + rankFast) / 2, word = heat >= 0.75 ? 'More competitive than most towns' : heat >= 0.5 ? 'A bit more competitive than the typical town' : heat >= 0.25 ? 'A bit less competitive than the typical town' : 'Less competitive than most towns';
      temp.hidden = false;
      temp.innerHTML = '<div class="mkd-gauge"><span style="width:' + Math.round(heat * 100) + '%"></span></div><p><b>' + word + '.</b> More homes sold over asking here than in ' + pct(rankOver) +
        ' of Massachusetts towns, and offers came faster than in ' + pct(rankFast) + '. Based on ' + pool.length + ' towns with at least 25 sales of ' + TYPE_LABEL[state.type] + ' in the period.</p>';
    }
    // Facts
    var d = cache[k], i = yi(), y = (T(d) && T(d).y[i]) || {}, yc = (T(d, 'condo') && T(d, 'condo').y[i]) || {}, ym = (T(d, 'multi') && T(d, 'multi').y[i]) || {}, ys = (T(d, 'sf') && T(d, 'sf').y[i]) || {};
    var facts = [];
    if (y.sqft) facts.push(['Median size', num(y.sqft) + ' sq ft']);
    if (y.yb) facts.push(['Median year built', y.yb]);
    if (y.newc != null) facts.push(['Built in the last 2 years', pct(y.newc)]);
    if ((state.type === 'all' || state.type === 'condo') && yc.hoa) facts.push(['Median condo fee', usd(yc.hoa) + '/month']);
    if (y.tax) facts.push(['Median tax bill', usd(y.tax) + '/year']);
    if ((state.type === 'all' || state.type === 'multi') && ym.yield) facts.push(['Multi-family gross rent yield', pct(ym.yield, 1)]);
    if ((state.type === 'all' || state.type === 'sf') && ys.acre) facts.push(['Median single-family lot', ys.acre.toFixed(2) + ' acres']);
    $('[data-mkd-facts]').innerHTML = facts.map(function (f) { return '<li><span>' + f[0] + '</span><b>' + f[1] + '</b></li>'; }).join('') +
      (facts.length ? '<li class="mkd-facts-note">' + yearLabel(i) + ', ' + esc(name) + '</li>' : '');
  }

  // ---------- charts ----------
  function niceStep(span, target) {
    var raw = span / (target || 5), mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  function lineChart(el, xs, series, fmtAxis, fmtTip, opts) {
    opts = opts || {};
    var W = Math.max(300, el.clientWidth), H = W < 560 ? 250 : 320, padL = W < 560 ? 50 : 62, padR = 14, padT = 14, padB = 30;
    var all = []; series.forEach(function (s) { s.vals.forEach(function (v) { if (v != null) all.push(v); }); });
    if (!all.length) { el.innerHTML = '<p class="muted">Not enough sales to draw this.</p>'; return; }
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    if (opts.zero) lo = Math.min(0, lo);
    if (lo === hi) { lo = lo * 0.95; hi = hi * 1.05 || 1; }
    var step = niceStep(hi - lo, 5); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    var iw = W - padL - padR, ih = H - padT - padB, n = xs.length;
    var X = function (i) { return padL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw); }, Y = function (v) { return padT + ih - ((v - lo) / (hi - lo)) * ih; };
    var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    for (var v = lo; v <= hi + step / 2; v += step) s += '<line class="g" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="ax" x="' + (padL - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmtAxis(v) + '</text>';
    var lastYear = '';
    xs.forEach(function (x, i) {
      var yr = x.label.slice(0, 4);
      if (yr !== lastYear && (opts.grain === 'y' || x.label.length > 4 && /-01$|Q1$/.test(x.key))) {
        s += '<line class="yr" x1="' + X(i).toFixed(1) + '" x2="' + X(i).toFixed(1) + '" y1="' + padT + '" y2="' + (padT + ih) + '"/>';
        s += '<text class="ax" x="' + X(i).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle">' + yr + '</text>';
      } else if (opts.grain === 'y') s += '<text class="ax" x="' + X(i).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle">' + esc(x.label) + '</text>';
      lastYear = yr;
    });
    series.forEach(function (se) {
      var d = '', pen = false;
      se.vals.forEach(function (v, i) { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; });
      s += '<path d="' + d + '" fill="none" stroke="' + se.color + '" stroke-width="' + (se.main ? 2.6 : 2) + '"' + (se.dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round" stroke-linecap="round"/>';
      if (opts.grain === 'y' || n <= 12) se.vals.forEach(function (v, i) { if (v != null) s += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3.2" fill="' + se.color + '"/>'; });
    });
    s += '<line class="cur" x1="0" x2="0" y1="' + padT + '" y2="' + (padT + ih) + '" style="display:none"/></svg><div class="mkd-tip" hidden></div>';
    el.innerHTML = s;
    var svg = el.querySelector('svg'), cur = svg.querySelector('.cur'), tip = el.querySelector('.mkd-tip');
    function show(e) {
      var rc = svg.getBoundingClientRect(), px = (e.touches ? e.touches[0].clientX : e.clientX) - rc.left;
      var i = Math.max(0, Math.min(n - 1, Math.round(((px - padL) / iw) * (n - 1))));
      cur.setAttribute('x1', X(i)); cur.setAttribute('x2', X(i)); cur.style.display = '';
      tip.innerHTML = '<b>' + esc(xs[i].long || xs[i].label) + '</b>' + series.map(function (se) {
        return '<span><i style="background:' + se.color + '"></i>' + esc(se.name) + ': ' + fmtTip(se.vals[i]) + (se.ns && se.ns[i] != null ? ' <small>(' + num(se.ns[i]) + ' sold)</small>' : '') + '</span>';
      }).join('');
      tip.hidden = false;
      var tx = X(i) + 12, tw = tip.offsetWidth; if (tx + tw > W) tx = X(i) - tw - 12; if (tx < 0) tx = 4;
      tip.style.left = tx + 'px'; tip.style.top = padT + 'px';
    }
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', function () { cur.style.display = 'none'; tip.hidden = true; });
  }

  function drawTrend() {
    var M = METRIC[state.metric], keys = [state.area].concat(state.compare);
    if (state.showState && state.area !== STATE_KEY && keys.indexOf(STATE_KEY) < 0) keys.push(STATE_KEY);
    var grain = state.grain, note = '';
    if (grain === 'm' && keys.some(function (k) { var t = T(cache[k]); return t && !t.m; })) { grain = 'q'; note = 'Monthly lines are only drawn for areas with 600 or more sales since 2021, so this view is quarterly. '; }
    $$('[data-grain]', root).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.grain === grain ? 'true' : 'false'); });
    var xs;
    if (grain === 'm') xs = meta.months.map(function (m) { var p = m.split('-'); return { key: m, label: m, long: MONL[+p[1] - 1] + ' ' + p[0] }; });
    else if (grain === 'q') xs = meta.quarters.map(function (q) { return { key: q, label: q, long: 'Q' + q.slice(5) + ' ' + q.slice(0, 4) }; });
    else xs = meta.years.map(function (y, i) { return { key: String(y), label: yearLabel(i), long: yearLabel(i) }; });
    var series = keys.map(function (k, j) {
      var t = T(cache[k]), vals = [], ns = [];
      if (t) {
        if (grain === 'y') t.y.forEach(function (r) {
          ns.push(r ? r.n : 0);
          var v = !r ? null : state.metric === 'n' ? r.n : state.metric === 'over' ? r.over : state.metric === 'cut' ? r.cut : r[state.metric];
          vals.push(r && (state.metric === 'n' || r.n >= 5) ? v : null);
        });
        else (t[grain] || []).forEach(function (r) { ns.push(r[0]); vals.push(M.col === 0 ? r[0] : r[0] >= 5 ? r[M.col] : null); });
      }
      var isState = k === STATE_KEY && state.area !== STATE_KEY;
      return { name: shortName(k), vals: vals, ns: ns, color: isState ? '#8A94A3' : COLORS[j] || '#555', dash: isState, main: j === 0 };
    });
    $('[data-mkd-legend]').innerHTML = series.map(function (s) { return '<span><i style="background:' + s.color + (s.dash ? ';opacity:.8' : '') + '"></i>' + esc(s.name) + '</span>'; }).join('') +
      (state.area !== STATE_KEY ? '<button type="button" class="mkd-linkbtn" data-toggle-state>' + (state.showState ? 'Hide' : 'Show') + ' Massachusetts</button>' : '');
    $('[data-mkd-trend-sub]').textContent = M.label + ' for ' + TYPE_LABEL[state.type] + ', ' + (grain === 'm' ? 'monthly' : grain === 'q' ? 'quarterly' : 'by year') + ', July 2021 to December 2026';
    lineChart($('[data-mkd-trend]'), xs, series, M.axis, M.tip, { zero: M.zero, grain: grain });
    $('[data-mkd-trend-note]').textContent = note + 'Periods with fewer than 5 sales are left as gaps. The last ' + (grain === 'm' ? 'month' : grain === 'q' ? 'quarter' : 'year') + ' runs through December 29, 2026.';
  }

  function bars(rows, opts) {
    // rows: [label, value(0-1), compare value(0-1) or null, right text]
    var max = Math.max.apply(null, rows.map(function (r) { return Math.max(r[1] || 0, r[2] || 0); })) || 1;
    return '<div class="mkd-bars">' + rows.map(function (r) {
      return '<div class="mkd-barrow"><span class="mkd-bl">' + esc(r[0]) + '</span><span class="mkd-bt">' +
        '<i class="a" style="width:' + ((r[1] || 0) / max * 100).toFixed(1) + '%"></i>' +
        (r[2] != null ? '<i class="b" style="width:' + ((r[2] || 0) / max * 100).toFixed(1) + '%"></i>' : '') +
        '</span><span class="mkd-bv">' + r[3] + '</span></div>';
    }).join('') + '</div>' + (opts && opts.legend ? '<p class="mkd-blegend"><span><i class="a"></i>' + esc(opts.legend[0]) + '</span><span><i class="b"></i>' + esc(opts.legend[1]) + '</span></p>' : '');
  }
  function shares(arr) { var t = arr.reduce(function (a, b) { return a + b; }, 0); return { total: t, s: arr.map(function (v) { return t ? v / t : null; }) }; }

  function drawBands() {
    var t = T(cache[state.area]), el = $('[data-mkd-bands]'), ins = $('[data-mkd-bands-ins]');
    if (!t) { el.innerHTML = ''; ins.textContent = ''; return; }
    var i = yi(), b = baseYear(i), cur = shares(t.bands[i]), base = shares(t.bands[b]);
    if (!cur.total) { el.innerHTML = '<p class="muted">No sales in ' + yearLabel(i) + '.</p>'; ins.textContent = ''; return; }
    el.innerHTML = bars(meta.bands.map(function (lab, j) { return [lab, cur.s[j], base.total ? base.s[j] : null, pct(cur.s[j])]; }), { legend: [yearLabel(i) + ' (' + num(cur.total) + ' sales)', yearLabel(b)] });
    var under = function (sh) { return (sh.s[0] || 0) + (sh.s[1] || 0); }, mil = function (sh) { return sh.s.slice(4).reduce(function (a, v) { return a + (v || 0); }, 0); };
    ins.textContent = pct(under(cur)) + ' of ' + TYPE_LABEL[state.type] + ' sold for under $500K in ' + yearLabel(i) + (base.total ? ', compared with ' + pct(under(base)) + ' in ' + yearLabel(b) : '') + '. ' +
      pct(mil(cur)) + ' sold for $1M or more' + (base.total ? ' (' + pct(mil(base)) + ' in ' + yearLabel(b) + ')' : '') + '.';
  }

  function drawBeds() {
    var t = T(cache[state.area]), el = $('[data-mkd-beds]'), ins = $('[data-mkd-beds-ins]');
    if (!t) { el.innerHTML = ''; ins.textContent = ''; return; }
    var i = yi(), b = baseYear(i), cur = t.beds[i], base = t.beds[b];
    var rows = meta.beds.map(function (bd, j) {
      var c = cur[j], p = base[j], ok = c[0] >= 3, ch = ok && p[0] >= 3 && p[1] ? c[1] / p[1] - 1 : null;
      return '<tr><th scope="row">' + bd + ' bed' + (bd === '1' ? '' : 's') + '</th><td>' + (ok ? usd(c[1]) : '\u2013') + (ok && c[0] < 8 ? '<sup>*</sup>' : '') + '</td><td>' + (ok ? usd(c[2]) : '\u2013') + '</td><td>' + num(c[0]) + '</td><td class="' + cls(ch) + '">' + (ch == null ? '\u2013' : chg(ch)) + '</td></tr>';
    }).join('');
    el.innerHTML = '<table class="mkd-t"><thead><tr><th>Bedrooms</th><th>Median price</th><th>$/sq ft</th><th>Sold</th><th>vs. ' + yearLabel(b) + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
    var best = null;
    meta.beds.forEach(function (bd, j) { var c = cur[j], p = base[j]; if (c[0] >= 10 && p[0] >= 10 && p[1]) { var ch = c[1] / p[1] - 1; if (!best || ch > best.ch) best = { bd: bd, ch: ch }; } });
    var three = cur[2];
    ins.textContent = (three[0] >= 3 ? 'A typical 3-bedroom sold for ' + usd(three[1]) + ' in ' + yearLabel(i) + '. ' : '') +
      (best ? best.bd + '-bedroom ' + (state.type === 'condo' ? 'condos' : 'homes') + ' rose the most since ' + yearLabel(b) + ', ' + chg(best.ch) + '.' : '');
  }

  function drawSpeed() {
    var t = T(cache[state.area]), el = $('[data-mkd-speed]'), ins = $('[data-mkd-speed-ins]');
    if (!t) { el.innerHTML = ''; ins.textContent = ''; return; }
    var i = yi(), b = baseYear(i), cur = shares(t.dtob[i]), base = shares(t.dtob[b]), y = t.y[i] || {}, yb = t.y[b] || {};
    if (!cur.total) { el.innerHTML = ''; ins.textContent = ''; return; }
    el.innerHTML = bars(meta.dto_bins.map(function (lab, j) { return [lab, cur.s[j], base.total ? base.s[j] : null, pct(cur.s[j])]; }), { legend: [yearLabel(i), yearLabel(b)] }) +
      '<p class="small muted mkd-note">Median ' + num(y.dto) + ' days from list date to accepted offer and ' + num(y.mt) + ' days on market in ' + yearLabel(i) + (yb.dto != null ? ' (' + num(yb.dto) + ' and ' + num(yb.mt) + ' in ' + yearLabel(b) + ')' : '') + '.</p>';
    var wk = function (sh) { return sh.s[0] || 0; }, two = function (sh) { return (sh.s[0] || 0) + (sh.s[1] || 0); }, slow = function (sh) { return (sh.s[4] || 0) + (sh.s[5] || 0); };
    ins.textContent = pct(wk(cur)) + ' got an accepted offer within a week and ' + pct(two(cur)) + ' within two weeks in ' + yearLabel(i) + (base.total ? ' (' + pct(two(base)) + ' within two weeks in ' + yearLabel(b) + ')' : '') + '. ' +
      pct(slow(cur)) + ' took more than 60 days.';
  }

  function drawNeg() {
    var t = T(cache[state.area]), el = $('[data-mkd-neg]'), ins = $('[data-mkd-neg-ins]');
    if (!t || !t.y[yi()]) { el.innerHTML = ''; ins.textContent = ''; return; }
    var i = yi(), b = baseYear(i), y = t.y[i], yb = t.y[b];
    var at = Math.max(0, 1 - (y.over || 0) - (y.under || 0));
    el.innerHTML = '<div class="mkd-stack" role="img" aria-label="' + pct(y.over) + ' over asking, ' + pct(at) + ' at asking, ' + pct(y.under) + ' under asking">' +
      '<span class="o" style="width:' + pct(y.over, 1) + '">' + (y.over >= 0.12 ? pct(y.over) : '') + '</span><span class="e" style="width:' + pct(at, 1) + '">' + (at >= 0.12 ? pct(at) : '') + '</span><span class="u" style="width:' + pct(y.under, 1) + '">' + (y.under >= 0.12 ? pct(y.under) : '') + '</span></div>' +
      '<p class="mkd-blegend"><span><i class="o"></i>Over asking</span><span><i class="e"></i>At asking</span><span><i class="u"></i>Under asking</span></p>' +
      '<dl class="mkd-dl">' +
      '<div><dt>Typical amount over asking, when over</dt><dd>' + usd(y.prem) + (yb && yb.prem ? ' <small>(' + usd(yb.prem) + ' in ' + yearLabel(b) + ')</small>' : '') + '</dd></div>' +
      '<div><dt>Typical discount, when under</dt><dd>' + pct(y.disc, 1) + (yb && yb.disc ? ' <small>(' + pct(yb.disc, 1) + ' in ' + yearLabel(b) + ')</small>' : '') + '</dd></div>' +
      '<div><dt>Had a price cut before selling</dt><dd>' + pct(y.cut) + (yb ? ' <small>(' + pct(yb.cut) + ' in ' + yearLabel(b) + ')</small>' : '') + '</dd></div>' +
      '<div><dt>Typical price cut</dt><dd>' + pct(y.cutpct, 1) + ' of the original price</dd></div>' +
      '<div><dt>Sale price vs. original list price</dt><dd>' + pct(y.sto, 1) + '</dd></div></dl>';
    ins.textContent = 'In ' + yearLabel(i) + ', ' + pct(y.over) + ' of ' + TYPE_LABEL[state.type] + ' sold over asking' + (yb ? ' (' + pct(yb.over) + ' in ' + yearLabel(b) + ')' : '') + '. Buyers who paid over asking paid a median ' + usd(y.prem) + ' more.';
  }

  function drawSeason() {
    var el = $('[data-mkd-season]'), ins = $('[data-mkd-season-ins]'), note = $('[data-mkd-season-note]');
    var t = T(cache[state.area]), src = state.area, fallback = false;
    var enough = function (tt) { return tt && tt.season && tt.season.every(function (r) { return r[0] >= 15; }); };
    if (!enough(t)) { t = T(cache[STATE_KEY]); src = STATE_KEY; fallback = state.area !== STATE_KEY; }
    if (!t || !t.season) { el.innerHTML = ''; ins.textContent = ''; return; }
    var S = t.season, W = Math.max(300, el.clientWidth), H = W < 560 ? 230 : 270, padL = 42, padR = 40, padT = 16, padB = 28;
    var iw = W - padL - padR, ih = H - padT - padB, cw = iw / 12;
    var overs = S.map(function (r) { return r[3]; }), dtos = S.map(function (r) { return r[2]; });
    var oMax = Math.ceil(Math.max.apply(null, overs.filter(function (v) { return v != null; }).concat([0.1])) * 10) / 10;
    var dMax = Math.max.apply(null, dtos.filter(function (v) { return v != null; }).concat([5])); dMax = Math.ceil(dMax / 4) * 4;
    var Yo = function (v) { return padT + ih - (v / oMax) * ih; }, Yd = function (v) { return padT + ih - (v / dMax) * ih; };
    var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    for (var k = 0; k <= 4; k++) { var v = oMax * k / 4; s += '<line class="g" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + Yo(v).toFixed(1) + '" y2="' + Yo(v).toFixed(1) + '"/><text class="ax" x="' + (padL - 6) + '" y="' + (Yo(v) + 4).toFixed(1) + '" text-anchor="end">' + Math.round(v * 100) + '%</text><text class="ax" x="' + (W - padR + 6) + '" y="' + (Yd(dMax * k / 4) + 4).toFixed(1) + '">' + Math.round(dMax * k / 4) + 'd</text>'; }
    var ranked = S.map(function (r, j) { return { j: j, o: r[3] }; }).filter(function (x) { return x.o != null; }).sort(function (a, b) { return b.o - a.o; });
    var top = ranked.slice(0, 3).map(function (x) { return x.j; });
    S.forEach(function (r, j) {
      if (r[3] == null) return;
      var x = padL + j * cw + cw * 0.18, w = cw * 0.64;
      s += '<rect class="' + (top.indexOf(j) >= 0 ? 'hi' : 'col') + '" x="' + x.toFixed(1) + '" y="' + Yo(r[3]).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (padT + ih - Yo(r[3])).toFixed(1) + '" rx="3"/>';
      s += '<text class="ax" x="' + (padL + j * cw + cw / 2).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle">' + (cw < 30 ? MON[j].charAt(0) : MON[j]) + '</text>';
    });
    var d = ''; S.forEach(function (r, j) { if (r[2] != null) d += (d ? 'L' : 'M') + (padL + j * cw + cw / 2).toFixed(1) + ' ' + Yd(r[2]).toFixed(1); });
    s += '<path d="' + d + '" fill="none" stroke="#0F1C2E" stroke-width="1.6" stroke-dasharray="3 3"/>';
    S.forEach(function (r, j) { if (r[2] != null) s += '<circle cx="' + (padL + j * cw + cw / 2).toFixed(1) + '" cy="' + Yd(r[2]).toFixed(1) + '" r="3.6" fill="#fff" stroke="#0F1C2E" stroke-width="1.8"/>'; });
    s += '<rect class="hit" x="' + padL + '" y="' + padT + '" width="' + iw + '" height="' + ih + '" fill="transparent"/></svg><div class="mkd-tip" hidden></div>';
    el.innerHTML = s;
    var svg = el.querySelector('svg'), tip = el.querySelector('.mkd-tip');
    function show(e) {
      var rc = svg.getBoundingClientRect(), px = (e.touches ? e.touches[0].clientX : e.clientX) - rc.left, j = Math.max(0, Math.min(11, Math.floor((px - padL) / cw))), r = S[j];
      tip.innerHTML = '<b>Listed in ' + MONL[j] + '</b><span>Sold over asking: ' + pct(r[3]) + '</span><span>Median days to offer: ' + num(r[2]) + '</span><span>Median sale-to-list: ' + pct(r[4], 1) + '</span><span>Price vs. that year\u2019s median: ' + chg(r[1] == null ? null : r[1] - 1) + '</span><span><small>' + num(r[0]) + ' sales</small></span>';
      tip.hidden = false; var tx = padL + j * cw + cw + 6, tw = tip.offsetWidth; if (tx + tw > W) tx = padL + j * cw - tw - 6; tip.style.left = Math.max(4, tx) + 'px'; tip.style.top = padT + 'px';
    }
    svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', function () { tip.hidden = true; });
    var b0 = ranked[0], w0 = ranked[ranked.length - 1];
    var names = top.slice().sort(function (a, b) { return a - b; }).map(function (j) { return MONL[j]; });
    ins.textContent = (fallback ? shortName(state.area) + ' has too few sales per month for its own pattern, so this shows Massachusetts. ' : '') +
      'Homes listed in ' + names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + ' drew the most bidding: ' + pct(S[b0.j][3]) + ' of ' + MONL[b0.j] + ' listings sold over asking, with offers in a median ' + num(S[b0.j][2]) + ' days. ' +
      MONL[w0.j] + ' listings did least well: ' + pct(S[w0.j][3]) + ' over asking and ' + num(S[w0.j][2]) + ' days to an offer.';
    note.textContent = 'By the month a home was listed, for ' + (fallback ? 'all Massachusetts ' : '') + TYPE_LABEL[state.type] + ' listed in 2022 through 2025. Columns: share that sold over asking (gold marks the top three months). Dots: median days to an accepted offer. Spring listings also skew toward larger homes, so compare bidding and speed rather than price alone.';
  }

  function drawYears() {
    var d = cache[state.area], t = T(d), el = $('[data-mkd-years]');
    if (!t) { el.innerHTML = ''; return; }
    var tc = T(d, 'condo'), tm = T(d, 'multi');
    var defs = [
      ['Homes sold', function (r) { return r.n; }, num],
      ['Median sold price', function (r) { return r.price; }, usd, true],
      ['Median price per sq ft', function (r) { return r.ppsf; }, usd, true],
      ['Median days to offer', function (r) { return r.dto; }, num],
      ['Median days on market', function (r) { return r.mt; }, num],
      ['Sold over asking', function (r) { return r.over; }, pct],
      ['Median sale-to-list', function (r) { return r.stl; }, function (v) { return pct(v, 1); }],
      ['Sale vs. original list price', function (r) { return r.sto; }, function (v) { return pct(v, 1); }],
      ['Sales with a price cut', function (r) { return r.cut; }, pct],
      ['Typical price cut', function (r) { return r.cutpct; }, function (v) { return pct(v, 1); }],
      ['Typical amount over asking', function (r) { return r.prem; }, usd],
      ['Median size (sq ft)', function (r) { return r.sqft; }, num],
      ['Median tax bill', function (r) { return r.tax; }, usd, true]
    ];
    var extra = [];
    if ((state.type === 'all' || state.type === 'condo') && tc) extra.push(['Median condo fee (monthly)', tc.y, function (r) { return r.hoa; }, usd, true]);
    if ((state.type === 'all' || state.type === 'multi') && tm) extra.push(['Multi-family gross rent yield', tm.y, function (r) { return r['yield']; }, function (v) { return pct(v, 1); }]);
    var head = '<thead><tr><th scope="col">' + esc(shortName(state.area)) + '</th>' + meta.years.map(function (y, i) { return '<th scope="col">' + yearLabel(i) + '</th>'; }).join('') + '<th scope="col">Change since 2022</th></tr></thead>';
    function line(label, ys, get, fmt, growth) {
      var vals = ys.map(function (r) { return r ? get(r) : null; });
      if (vals.every(function (v) { return v == null; })) return '';
      var f = vals[0], l = vals[vals.length - 1], ch = growth && f && l ? '<span class="' + cls(l / f - 1) + '">' + chg(l / f - 1) + '</span>' : '';
      return '<tr><th scope="row">' + label + '</th>' + vals.map(function (v) { return '<td>' + (v == null ? '\u2013' : fmt(v)) + '</td>'; }).join('') + '<td>' + ch + '</td></tr>';
    }
    el.innerHTML = head + '<tbody>' + defs.map(function (dd) { return line(dd[0], t.y, dd[1], dd[2], dd[3]); }).join('') + extra.map(function (e) { return line(e[0], e[1], e[2], e[3], e[4]); }).join('') + '</tbody>';
  }

  var costTouched = false;
  function drawCost(fromRender) {
    var out = $('[data-mkd-costout]'), priceEl = $('#mkd-price');
    var r = per(state.area), t = T(cache[state.area]), y = t && t.y[yi()];
    if (fromRender === true || !priceEl.value) { costTouched = false; priceEl.value = r && r.price ? Math.round(r.price).toLocaleString('en-US') : ''; }
    var price = parseFloat((priceEl.value || '').replace(/[^0-9.]/g, '')), down = parseFloat($('#mkd-down').value) / 100, rate = parseFloat($('#mkd-rate').value) / 100 / 12, nper = parseInt($('#mkd-term').value, 10) * 12;
    if (!(price > 0) || !(down >= 0 && down < 1) || !(rate >= 0)) { out.innerHTML = '<p class="muted">Enter a price, down payment and rate.</p>'; return; }
    var loan = price * (1 - down), pi = rate ? loan * rate / (1 - Math.pow(1 + rate, -nper)) : loan / nper;
    var taxRate = y && y.tax && y.price ? y.tax / y.price : null, tax = taxRate ? price * taxRate / 12 : null;
    var tc = T(cache[state.area], 'condo'), hoaY = state.type === 'condo' && tc && tc.y[yi()] ? tc.y[yi()].hoa : null;
    var total = pi + (tax || 0) + (hoaY || 0);
    out.innerHTML = '<div class="mkd-costrows">' +
      '<div><span>Principal and interest</span><b>' + usd(pi) + '</b></div>' +
      '<div><span>Property tax</span><b>' + (tax ? usd(tax) : '\u2013') + '</b></div>' +
      (state.type === 'condo' ? '<div><span>Condo fee</span><b>' + (hoaY ? usd(hoaY) : '\u2013') + '</b></div>' : '') +
      '<div class="tot"><span>Estimated monthly total</span><b>' + usd(total) + '</b></div></div>' +
      '<p class="small">Cash for the down payment: <b>' + usd(price * down) + '</b> · Loan: ' + usd(loan) + ' · Household income to keep this under 30% of gross pay: <b>' + usd(total * 12 / 0.3) + '</b> a year</p>';
  }

  function drawRank() {
    var sel = $('[data-mkd-rank]').value.split(':'), key = sel[0], dir = +sel[1], kind = $('[data-mkd-rank-kind]').value;
    var list = idx.areas.filter(function (a) { return a.kind === kind && !a.partial; }).map(function (a) {
      var k = a.kind + '|' + a.name, r = a.p[state.period] && a.p[state.period][state.type];
      if (!r || r.sold < 25) return null;
      var v;
      if (key === 'since') v = since(k, state.type, 25);
      else if (key === 'price_yoy') { var prev = r.sold_yoy == null ? 0 : r.sold / (1 + r.sold_yoy); v = prev >= 25 ? r.price_yoy : null; }
      else v = r[key];
      return v == null ? null : { k: k, name: a.name, v: v, r: r };
    }).filter(Boolean).sort(function (a, b) { return dir * (a.v - b.v); }).slice(0, 10);
    var f = key === 'price' || key === 'ppsf' ? usd : key === 'dto' ? function (v) { return v + ' days'; } : key === 'sold' ? num : key === 'above' || key === 'cut' ? pct : chg;
    var mx = Math.max.apply(null, list.map(function (x) { return Math.abs(x.v); })) || 1;
    $('[data-mkd-ranklist]').innerHTML = list.length ? list.map(function (x) {
      return '<li><button type="button" data-key="' + esc(x.k) + '"><span class="n">' + esc(x.name) + '</span><span class="mkd-rbar"><i style="width:' + (Math.abs(x.v) / mx * 100).toFixed(1) + '%"></i></span><span class="v ' + (key === 'since' || key === 'price_yoy' ? cls(x.v) : '') + '">' + f(x.v) + '</span></button></li>';
    }).join('') : '<li class="muted">Not enough areas with 25 or more sales for this view.</li>';
  }

  var lastW = 0;
  if (window.ResizeObserver) new ResizeObserver(function () { var w = root.clientWidth; if (meta && Math.abs(w - lastW) > 8) { lastW = w; drawTrend(); drawSeason(); } }).observe(root);

  Promise.all([fetch('/data/market/index.json').then(function (r) { return r.json(); }), fetch('/data/market-ma.json').then(function (r) { return r.json(); })]).then(function (res) {
    meta = res[0]; idx = res[1];
    idx.areas.forEach(function (a) { var k = a.kind + '|' + a.name; byKey[k] = a; labels[k] = labelOf(k); });
    Object.keys(meta.slugs).forEach(function (k) { bySlug[meta.slugs[k]] = k; });
    var h = (location.hash || '').slice(1), start = bySlug[h] && byKey[bySlug[h]] ? bySlug[h] : STATE_KEY;
    state.area = start; areaInput.value = labelOf(start);
    render();
  }).catch(function () { root.classList.add('mkd-failed'); });
  window.addEventListener('hashchange', function () { var k = bySlug[(location.hash || '').slice(1)]; if (k && k !== state.area) select(k); });
})();
