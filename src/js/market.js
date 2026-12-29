(function () {
  var root = document.querySelector('[data-mk-controls]');
  if (!root) return;
  var $ = function (s) { return document.querySelector(s); };
  var body = $('[data-mk-body]'), table = $('[data-mk-table]'), countEl = $('[data-mk-count]');
  var search = $('[data-mk-search]'), kindSel = $('[data-mk-kind]'), sortSel = $('[data-mk-sort]'), perSel = $('[data-mk-period]');
  var mapEl = $('[data-mk-map]'), mapNote = $('[data-mk-mapnote]'), tableWrap = $('[data-mk-tablewrap]');
  var summary = $('[data-mk-summary]'), summaryNote = $('[data-mk-summary-note]');
  var state = { type: 'all', period: perSel.value, sort: 'name', dir: 1, view: 'table' };
  var data = null, areas = [], map = null, layer = null;
  var TYPE_LABEL = { all: 'single-family, condo and 2–4 family combined', sf: 'single-family homes', condo: 'condos', multi: '2–4 family homes' };

  function usd(n) { return n == null ? '\u2013' : '$' + Math.round(n).toLocaleString('en-US'); }
  function num(n) { return n == null ? '\u2013' : Number(n).toLocaleString('en-US'); }
  function pct(n, d) { return n == null ? '\u2013' : (n * 100).toFixed(d == null ? 1 : d) + '%'; }
  function chg(n) { return (n >= 0 ? '+' : '') + (n * 100).toFixed(1) + '%'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function row(a) { var p = a.p[state.period]; return p ? p[state.type] : null; }

  function rows() {
    var q = (search.value || '').trim().toLowerCase(), k = kindSel.value;
    return areas.filter(function (a) {
      if (a.kind === 'state' || !row(a)) return false;
      if (k && a.kind !== k) return false;
      if (q && (a.name + ' ' + a.parent).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (x, y) {
      if (state.sort === 'name') return state.dir * x.label.localeCompare(y.label);
      var a = row(x)[state.sort], b = row(y)[state.sort];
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

  function render() {
    var list = rows(), html = '';
    list.forEach(function (a) {
      var r = row(a);
      var yoy = r.price_yoy == null ? '' : '<small class="' + (r.price_yoy >= 0 ? 'up' : 'down') + '">' + chg(r.price_yoy) + ' yr</small>';
      var thin = r.sold < 8 ? '<span class="mk-thin" title="Fewer than 8 sales">*</span>' : '';
      var part = a.partial ? '<span class="mk-thin" title="Partial MLS PIN coverage">&dagger;</span>' : '';
      html += '<tr><th scope="row">' + esc(a.name) + part + (a.parent ? '<small>' + esc(a.parent) + '</small>' : '') + '</th>' +
        '<td data-label="Median sold price">' + usd(r.price) + thin + yoy + '</td>' +
        '<td data-label="Sold">' + num(r.sold) + '</td>' +
        '<td data-label="Median days on market">' + num(r.dom) + '</td>' +
        '<td data-label="Median $/sq ft">' + usd(r.ppsf) + '</td>' +
        '<td data-label="Sale-to-list">' + pct(r.stl) + '</td>' +
        '<td data-label="Sold over asking">' + pct(r.above, 0) + '</td></tr>';
    });
    body.innerHTML = html || '<tr><td colspan="7" class="muted">No sales match. Try another search, property type or time period.</td></tr>';
    countEl.textContent = list.length + ' ' + (list.length === 1 ? 'area' : 'areas') + ' shown';
    table.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.setAttribute('aria-sort', th.dataset.sort === state.sort ? (state.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    renderSummary();
    if (state.view === 'map') drawMap(list);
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
      var r = row(a);
      L.circleMarker([a.lat, a.lon], { radius: 6, weight: 1, color: '#0F1C2E', fillColor: color(r.price, lo, hi), fillOpacity: .9 })
        .bindPopup('<b>' + esc(a.name) + '</b>' + (a.partial ? ' (partial MLS PIN coverage)' : '') + '<br>Median sold: ' + usd(r.price) +
          (r.price_yoy == null ? '' : ' (' + chg(r.price_yoy) + ' yr)') + '<br>Sold: ' + num(r.sold) + ' · Days on market: ' + num(r.dom) +
          '<br>Sale-to-list: ' + pct(r.stl))
        .addTo(layer);
    });
    setTimeout(function () { map.invalidateSize(); }, 50);
  }

  function loadLeaflet(cb) {
    if (window.L) return cb();
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; s.onload = cb; document.head.appendChild(s);
  }

  root.querySelectorAll('[data-type]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.type = b.dataset.type;
      root.querySelectorAll('[data-type]').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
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
  sortSel.addEventListener('change', function () { var v = sortSel.value.split(':'); state.sort = v[0]; state.dir = +v[1]; render(); });
  perSel.addEventListener('change', function () { state.period = perSel.value; render(); });
  [search, kindSel].forEach(function (el) { el.addEventListener('input', render); });

  fetch('/data/market-ma.json').then(function (r) { return r.json(); }).then(function (d) {
    data = d;
    areas = (d.areas || []).map(function (a) { a.label = a.name + ' ' + (a.parent || ''); return a; });
    render();
  }).catch(function () {});
})();
