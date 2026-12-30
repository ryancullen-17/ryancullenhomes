(function () {
  var root = document.querySelector('[data-mk-controls]');
  if (!root) return;
  var $ = function (s) { return document.querySelector(s); };
  var body = $('[data-mk-body]'), table = $('[data-mk-table]'), countEl = $('[data-mk-count]');
  var search = $('[data-mk-search]'), kindSel = $('[data-mk-kind]'), sortSel = $('[data-mk-sort]'), perSel = $('[data-mk-period]');
  var mapEl = $('[data-mk-map]'), mapNote = $('[data-mk-mapnote]'), tableWrap = $('[data-mk-tablewrap]');
  var summary = $('[data-mk-summary]'), summaryNote = $('[data-mk-summary-note]');
  var chartEl = $('[data-mk-chart]'), trendTitle = $('[data-mk-trend-title]'), trendLede = $('[data-mk-trend-lede]');
  var state = { type: 'all', period: perSel.value, sort: 'name', dir: 1, view: 'table', open: {} };
  var data = null, areas = [], map = null, layer = null;
  var TYPE_LABEL = { all: 'single-family, condo and 2–4 family combined', sf: 'single-family homes', condo: 'condos', multi: '2–4 family homes' };
  var TYPE_SHORT = { all: 'All homes', sf: 'Single-family', condo: 'Condo', multi: '2–4 family' };

  function usd(n) { return n == null ? '\u2013' : '$' + Math.round(n).toLocaleString('en-US'); }
  function usdK(n) { return n >= 1e6 ? '$' + (n / 1e6).toFixed(n % 1e6 ? 2 : 1).replace(/0$/, '') + 'M' : '$' + Math.round(n / 1000) + 'K'; }
  function num(n) { return n == null ? '\u2013' : Number(n).toLocaleString('en-US'); }
  function pct(n, d) { return n == null ? '\u2013' : (n * 100).toFixed(d == null ? 1 : d) + '%'; }
  function chg(n) { return (n >= 0 ? '+' : '') + (n * 100).toFixed(1) + '%'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function row(a) { var p = a.p[state.period]; return p ? p[state.type] : null; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function monthLabel(ym) { var p = ym.split('-'); return MON[+p[1] - 1] + ' ' + p[0]; }

  // Change in median price from 2022 to 2026 so far, for the chosen property type
  function since(a) {
    var t = a.tr && a.tr[state.type];
    if (!t) return null;
    var f = t[0], l = t[t.length - 1];
    if (!f[0] || !l[0]) return null;
    return { v: l[0] / f[0] - 1, thin: f[1] < 8 || l[1] < 8, few: f[1] < 25 || l[1] < 25 };
  }
  function spark(a, w, h) {
    var t = a.tr && a.tr[state.type];
    if (!t) return '';
    var pts = t.map(function (p, i) { return p[0] ? [i, p[0]] : null; }).filter(Boolean);
    if (pts.length < 2) return '';
    var lo = Math.min.apply(null, pts.map(function (p) { return p[1]; })), hi = Math.max.apply(null, pts.map(function (p) { return p[1]; }));
    var span = hi - lo || 1, n = t.length - 1;
    var xy = pts.map(function (p) { return [(p[0] / n) * (w - 4) + 2, h - 2 - ((p[1] - lo) / span) * (h - 4)]; });
    var last = xy[xy.length - 1];
    return '<svg class="mk-spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' +
      '<polyline fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" points="' +
      xy.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' +
      '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.4" fill="currentColor"/></svg>';
  }

  function rows() {
    var q = (search.value || '').trim().toLowerCase(), k = kindSel.value;
    return areas.filter(function (a) {
      if (a.kind === 'state' || !row(a)) return false;
      if (k && a.kind !== k) return false;
      if (q && (a.name + ' ' + a.parent).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (x, y) {
      if (state.sort === 'name') return state.dir * x.label.localeCompare(y.label);
      var a, b;
      // areas with under 25 sales in 2022 or 2026, and partly covered towns, go last when ranking by change since 2022
      if (state.sort === 'since') { a = since(x); b = since(y); a = a && !a.few && !x.partial ? a.v : null; b = b && !b.few && !y.partial ? b.v : null; }
      else { a = row(x)[state.sort]; b = row(y)[state.sort]; }
      if (a == null && b == null) return x.label.localeCompare(y.label);
      if (a == null) return 1; if (b == null) return -1;
      return state.dir * (a - b);
    });
  }

  function renderSummary() {
    var s = areas[0] && areas[0].kind === 'state' ? row(areas[0]) : null;
    if (!s || !summary) return;
    var note = function (v) { return v == null ? '' : chg(v) + ' vs. same period last year'; };
    summary.innerHTML =
      '<div><span class="mk-k">Statewide median sold price</span><b>' + usd(s.price) + '</b><small>' + note(s.price_yoy) + '</small></div>' +
      '<div><span class="mk-k">Homes sold</span><b>' + num(s.sold) + '</b><small>' + note(s.sold_yoy) + '</small></div>' +
      '<div><span class="mk-k">Median days on market</span><b>' + num(s.dom) + '</b><small>MLS market time</small></div>' +
      '<div><span class="mk-k">Sold over asking</span><b>' + pct(s.above, 0) + '</b><small>Median sale-to-list ' + pct(s.stl) + '</small></div>';
    summaryNote.textContent = data.periods[state.period] + ', ' + TYPE_LABEL[state.type] + '.';
  }

  function detail(a) {
    var t = (a.tr && a.tr[state.type]) || [], yrs = data.years || [];
    var cells = t.map(function (p, i) {
      var prev = i ? t[i - 1][0] : null;
      var c = p[0] && prev ? '<small class="' + (p[0] >= prev ? 'up' : 'down') + '">' + chg(p[0] / prev - 1) + '</small>' : '';
      return '<div><span class="mk-k">' + esc(yrs[i] || '') + (i === t.length - 1 ? ' so far' : '') + '</span><b>' + usd(p[0]) + (p[1] && p[1] < 8 ? '<span class="mk-thin" title="Fewer than 8 sales">*</span>' : '') + '</b>' + c + '<em>' + num(p[1]) + ' sold</em></div>';
    }).join('');
    return '<tr class="mk-detail"><td colspan="8"><div class="mk-years">' + (cells || '<p class="muted">No yearly figures for this property type.</p>') +
      '</div><p class="small muted">Median sold price by year for ' + TYPE_LABEL[state.type] + ' in ' + esc(a.name) + '. The small figure is the change from the year before. <button type="button" class="mkd-linkbtn mk-open-dash" data-area="' + esc(a.kind + '|' + a.name) + '">Open the full dashboard for ' + esc(a.name) + '</button></p></td></tr>';
  }

  function render() {
    var list = rows(), html = '';
    list.forEach(function (a) {
      var r = row(a), sc = since(a), open = !!state.open[a.label];
      var yoy = r.price_yoy == null ? '' : '<small class="' + (r.price_yoy >= 0 ? 'up' : 'down') + '">' + chg(r.price_yoy) + ' yr</small>';
      var thin = r.sold < 8 ? '<span class="mk-thin" title="Fewer than 8 sales">*</span>' : '';
      var part = a.partial ? '<span class="mk-thin" title="Partial MLS PIN coverage">&dagger;</span>' : '';
      var sinceCell = sc == null ? '\u2013' : '<span class="mk-since"><span class="' + (sc.v >= 0 ? 'up' : 'down') + '">' + chg(sc.v) + '</span>' +
        (sc.thin ? '<span class="mk-thin" title="Fewer than 8 sales in 2022 or 2026">*</span>' : '') + spark(a, 64, 22) + '</span>';
      html += '<tr' + (open ? ' class="is-open"' : '') + '><th scope="row"><button type="button" class="mk-name" data-key="' + esc(a.label) + '" aria-expanded="' + open + '">' +
        esc(a.name) + part + '</button>' + (a.parent ? '<small>' + esc(a.parent) + '</small>' : '') + '</th>' +
        '<td data-label="Median sold price">' + usd(r.price) + thin + yoy + '</td>' +
        '<td data-label="Since 2022">' + sinceCell + '</td>' +
        '<td data-label="Sold">' + num(r.sold) + '</td>' +
        '<td data-label="Median days on market">' + num(r.dom) + '</td>' +
        '<td data-label="Median $/sq ft">' + usd(r.ppsf) + '</td>' +
        '<td data-label="Sale-to-list">' + pct(r.stl) + '</td>' +
        '<td data-label="Sold over asking">' + pct(r.above, 0) + '</td></tr>' + (open ? detail(a) : '');
    });
    body.innerHTML = html || '<tr><td colspan="8" class="muted">No sales match. Try another search, property type or time period.</td></tr>';
    countEl.textContent = list.length + ' ' + (list.length === 1 ? 'area' : 'areas') + ' shown · tap a name for yearly prices since 2022';
    table.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.setAttribute('aria-sort', th.dataset.sort === state.sort ? (state.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    renderSummary();
    drawChart();
    if (state.view === 'map') drawMap(list);
  }

  // Statewide month-by-month chart: line = median price, bars = sales
  var tip = null;
  function drawChart() {
    if (!chartEl || !data || !data.monthly) return;
    var M = data.monthly, months = M.months, pts = M[state.type] || [];
    var W = Math.max(300, chartEl.clientWidth), H = W < 560 ? 240 : 300, padL = W < 560 ? 46 : 58, padR = 12, padT = 14, padB = 28;
    var prices = pts.map(function (p) { return p[0]; }).filter(Boolean), counts = pts.map(function (p) { return p[1]; });
    if (!prices.length) { chartEl.innerHTML = ''; return; }
    var lo = Math.min.apply(null, prices), hi = Math.max.apply(null, prices), cmax = Math.max.apply(null, counts) || 1;
    var step = [10000, 25000, 50000, 100000, 250000].filter(function (s) { return (hi - lo) / s <= 6; })[0] || 500000;
    lo = Math.floor(lo * 0.97 / step) * step; hi = Math.ceil(hi * 1.02 / step) * step;
    var iw = W - padL - padR, ih = H - padT - padB, n = months.length;
    var x = function (i) { return padL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw); };
    var y = function (v) { return padT + ih - ((v - lo) / (hi - lo)) * ih; };
    var bw = Math.max(1.5, iw / n - 2), barH = ih * 0.28;
    var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
    for (var v = lo; v <= hi + 1; v += step) {
      s += '<line class="mk-grid" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>' +
        '<text class="mk-ax" x="' + (padL - 8) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + usdK(v) + '</text>';
    }
    months.forEach(function (m, i) {
      var h = (counts[i] / cmax) * barH;
      s += '<rect class="mk-bar" x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + (padT + ih - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
      if (m.slice(5) === '01') s += '<line class="mk-yr" x1="' + x(i).toFixed(1) + '" x2="' + x(i).toFixed(1) + '" y1="' + padT + '" y2="' + (padT + ih) + '"/>' +
        '<text class="mk-ax" x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + m.slice(0, 4) + '</text>';
    });
    var d = '';
    pts.forEach(function (p, i) { if (p[0]) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[0]).toFixed(1); });
    s += '<path class="mk-line" d="' + d + '"/><line class="mk-cursor" data-cursor x1="0" x2="0" y1="' + padT + '" y2="' + (padT + ih) + '" style="display:none"/>' +
      '<circle class="mk-dot" data-dot r="4.5" cx="0" cy="0" style="display:none"/></svg><div class="mk-tip" data-tip hidden></div>';
    chartEl.innerHTML = s;
    tip = chartEl.querySelector('[data-tip]');
    var svg = chartEl.querySelector('svg'), cur = svg.querySelector('[data-cursor]'), dot = svg.querySelector('[data-dot]');
    function show(e) {
      var r = svg.getBoundingClientRect(), px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      var i = Math.max(0, Math.min(n - 1, Math.round(((px - padL) / iw) * (n - 1)))), p = pts[i];
      if (!p || !p[0]) return;
      cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.style.display = '';
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(p[0])); dot.style.display = '';
      tip.hidden = false;
      tip.innerHTML = '<b>' + monthLabel(months[i]) + (i === n - 1 && data.asof.slice(0, 7) === months[i] ? ' (to the ' + (+data.asof.slice(8)) + 'th)' : '') + '</b>' + usd(p[0]) + ' median<br>' + num(p[1]) + ' sold';
      var tx = x(i) + 12, tw = tip.offsetWidth;
      if (tx + tw > W) tx = x(i) - tw - 12;
      tip.style.left = tx + 'px'; tip.style.top = Math.max(0, y(p[0]) - 30) + 'px';
    }
    function hide() { cur.style.display = 'none'; dot.style.display = 'none'; tip.hidden = true; }
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', hide);

    var st = areas[0] && areas[0].tr ? areas[0].tr[state.type] : null;
    trendTitle.textContent = 'Massachusetts median sold price, month by month' + (state.type === 'all' ? '' : ': ' + TYPE_SHORT[state.type].toLowerCase() + (state.type === 'multi' ? ' homes' : state.type === 'condo' ? 's' : ' homes'));
    if (st && st[0][0] && st[st.length - 1][0]) {
      var a = st[0][0], b = st[st.length - 1][0], c = b / a - 1;
      trendLede.textContent = 'The statewide median for ' + TYPE_LABEL[state.type] + ' was ' + usd(a) + ' in 2022 and is ' + usd(b) + ' in 2026 so far, ' + (c >= 0 ? 'up ' : 'down ') + Math.abs(c * 100).toFixed(1) + '%.';
    }
  }

  function color(p, lo, hi) {
    if (p == null) return '#9AA3AF';
    var t = Math.max(0, Math.min(1, (Math.log(p) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))));
    var stops = [[0xE4, 0xD3, 0xAE], [0xC8, 0xA9, 0x6A], [0x7D, 0x62, 0x30], [0x1B, 0x2B, 0x44]];
    var i = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1))), f = t * (stops.length - 1) - i;
    return 'rgb(' + stops[i].map(function (v, j) { return Math.round(v + (stops[i + 1][j] - v) * f); }).join(',') + ')';
  }

  function drawMap(list) {
    if (!window.L) return;
    if (!map) {
      map = L.map(mapEl, { scrollWheelZoom: false }).setView([42.2, -71.7], 8);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 13, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    }
    if (layer) layer.remove();
    layer = L.layerGroup().addTo(map);
    var prices = list.map(function (a) { return row(a).price; }).filter(Boolean).sort(function (a, b) { return a - b; });
    var lo = prices[Math.floor(prices.length * .05)] || 300000, hi = prices[Math.floor(prices.length * .95)] || 1500000;
    list.forEach(function (a) {
      if (a.lat == null) return;
      var r = row(a), sc = since(a);
      L.circleMarker([a.lat, a.lon], { radius: 6, weight: 1, color: '#0F1C2E', fillColor: color(r.price, lo, hi), fillOpacity: .9 })
        .bindPopup('<b>' + esc(a.name) + '</b>' + (a.partial ? ' (partial MLS PIN coverage)' : '') + '<br>Median sold: ' + usd(r.price) +
          (r.price_yoy == null ? '' : ' (' + chg(r.price_yoy) + ' yr)') + (sc ? '<br>Since 2022: ' + chg(sc.v) : '') +
          '<br>Sold: ' + num(r.sold) + ' · Days on market: ' + num(r.dom) + '<br>Sale-to-list: ' + pct(r.stl))
        .addTo(layer);
    });
    setTimeout(function () { map.invalidateSize(); }, 50);
  }

  function loadLeaflet(cb) {
    if (window.L) return cb();
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; s.onload = cb; document.head.appendChild(s);
  }

  document.querySelectorAll('[data-type]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.type = b.dataset.type;
      document.querySelectorAll('[data-type]').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      render();
    });
  });
  root.querySelectorAll('[data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.view = b.dataset.view;
      root.querySelectorAll('[data-view]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      var isMap = state.view === 'map';
      mapEl.hidden = !isMap; mapNote.hidden = !isMap; tableWrap.hidden = isMap;
      if (isMap) loadLeaflet(render); else render();
    });
  });
  table.querySelectorAll('th[data-sort]').forEach(function (th) {
    th.tabIndex = 0;
    function go() { var k = th.dataset.sort; if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'name' ? 1 : -1; } render(); }
    th.addEventListener('click', go);
    th.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  body.addEventListener('click', function (e) {
    var b = e.target.closest('.mk-name');
    if (!b) return;
    var k = b.dataset.key; state.open[k] = !state.open[k]; render();
    var again = body.querySelector('.mk-name[data-key="' + k.replace(/"/g, '\\"') + '"]'); if (again) again.focus();
  });
  sortSel.addEventListener('change', function () { var v = sortSel.value.split(':'); state.sort = v[0]; state.dir = +v[1]; render(); });
  perSel.addEventListener('change', function () { state.period = perSel.value; render(); });
  [search, kindSel].forEach(function (el) { el.addEventListener('input', render); });
  if (window.ResizeObserver && chartEl) { var lastW = 0; new ResizeObserver(function () { var w = chartEl.clientWidth; if (w && Math.abs(w - lastW) > 4) { lastW = w; drawChart(); } }).observe(chartEl); }

  fetch('/data/market-ma.json').then(function (r) { return r.json(); }).then(function (d) {
    data = d;
    areas = (d.areas || []).map(function (a) { a.label = a.name + ' ' + (a.parent || ''); return a; });
    render();
  }).catch(function () {});
})();
