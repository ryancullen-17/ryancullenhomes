(function () {
  var root = document.querySelector('[data-mk-controls]');
  if (!root) return;
  var body = document.querySelector('[data-mk-body]');
  var table = document.querySelector('[data-mk-table]');
  var countEl = document.querySelector('[data-mk-count]');
  var search = document.querySelector('[data-mk-search]');
  var kindSel = document.querySelector('[data-mk-kind]');
  var metroSel = document.querySelector('[data-mk-metro]');
  var mapEl = document.querySelector('[data-mk-map]');
  var mapNote = document.querySelector('[data-mk-mapnote]');
  var tableWrap = document.querySelector('[data-mk-tablewrap]');
  var sortSel = document.querySelector('[data-mk-sort]');
  var state = { type: 'all', sort: 'name', dir: 1, view: 'table' };
  var areas = [], map = null, layer = null;

  function usd(n) { return n == null ? '\u2013' : '$' + Math.round(n).toLocaleString('en-US'); }
  function num(n, d) { return n == null ? '\u2013' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function pct(n) { return n == null ? '\u2013' : (n * 100).toFixed(1) + '%'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function rows() {
    var q = (search.value || '').trim().toLowerCase();
    var k = kindSel.value, mt = metroSel.value;
    return areas.filter(function (a) {
      if (!a.t[state.type]) return false;
      if (k && a.kind !== k) return false;
      if (mt && a.metro !== mt) return false;
      if (q && (a.name + ' ' + a.parent).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (x, y) {
      if (state.sort === 'name') return state.dir * x.label.localeCompare(y.label);
      var a = x.t[state.type][state.sort], b = y.t[state.type][state.sort];
      if (a == null && b == null) return x.label.localeCompare(y.label);
      if (a == null) return 1; if (b == null) return -1;
      return state.dir * (a - b);
    });
  }

  function render() {
    var list = rows(), html = '';
    list.forEach(function (a) {
      var r = a.t[state.type];
      var yoy = r.price_yoy == null ? '' : '<small class="' + (r.price_yoy >= 0 ? 'up' : 'down') + '">' + (r.price_yoy >= 0 ? '+' : '') + (r.price_yoy * 100).toFixed(1) + '% yr</small>';
      var thin = r.sold != null && r.sold < 8 ? '<span class="mk-thin" title="Fewer than 8 sales">*</span>' : '';
      html += '<tr><th scope="row">' + esc(a.name) + (a.parent ? '<small>' + esc(a.parent) + '</small>' : '') + '</th>' +
        '<td data-label="Median sold price">' + usd(r.price) + thin + yoy + '</td>' +
        '<td data-label="For sale">' + num(r.forsale) + '</td>' +
        '<td data-label="Sold">' + num(r.sold) + '</td>' +
        '<td data-label="Median days on market">' + num(r.dom) + '</td>' +
        '<td data-label="Months of inventory">' + num(r.mos, 1) + '</td>' +
        '<td data-label="Median $/sq ft">' + usd(r.ppsf) + '</td>' +
        '<td data-label="Avg. sale-to-list">' + pct(r.stl) + '</td></tr>';
    });
    body.innerHTML = html || '<tr><td colspan="8" class="muted">No areas match. Try another search or property type.</td></tr>';
    countEl.textContent = list.length + ' ' + (list.length === 1 ? 'area' : 'areas') + ' shown';
    table.querySelectorAll('th[data-sort]').forEach(function (th) {
      th.setAttribute('aria-sort', th.dataset.sort === state.sort ? (state.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    if (state.view === 'map') drawMap(list);
  }

  function color(p, lo, hi) {
    if (p == null) return '#9AA3AF';
    var t = Math.max(0, Math.min(1, (Math.log(p) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))));
    var stops = [[0xE4, 0xD3, 0xAE], [0xC8, 0xA9, 0x6A], [0x7D, 0x62, 0x30], [0x1B, 0x2B, 0x44]];
    var i = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1))), f = t * (stops.length - 1) - i;
    var c = stops[i].map(function (v, j) { return Math.round(v + (stops[i + 1][j] - v) * f); });
    return 'rgb(' + c.join(',') + ')';
  }

  function drawMap(list) {
    if (!window.L) return;
    if (!map) {
      map = L.map(mapEl, { scrollWheelZoom: false }).setView([42.25, -71.8], 8);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 13, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    }
    if (layer) layer.remove();
    layer = L.layerGroup().addTo(map);
    var prices = list.map(function (a) { return a.t[state.type].price; }).filter(function (p) { return p; }).sort(function (a, b) { return a - b; });
    var lo = prices[Math.floor(prices.length * .05)] || 300000, hi = prices[Math.floor(prices.length * .95)] || 1500000;
    list.forEach(function (a) {
      if (a.lat == null) return;
      var r = a.t[state.type];
      L.circleMarker([a.lat, a.lon], { radius: 6, weight: 1, color: '#0F1C2E', fillColor: color(r.price, lo, hi), fillOpacity: .9 })
        .bindPopup('<b>' + esc(a.name) + '</b><br>Median sold: ' + usd(r.price) + '<br>For sale: ' + num(r.forsale) + ' · Sold: ' + num(r.sold) + '<br>Days on market: ' + num(r.dom) + ' · Months of inventory: ' + num(r.mos, 1))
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
  [search, kindSel, metroSel].forEach(function (el) { el.addEventListener('input', render); });

  fetch('/data/market-ma.json').then(function (r) { return r.json(); }).then(function (d) {
    areas = (d.areas || []).map(function (a) { a.label = a.name + ' ' + (a.parent || ''); return a; });
    var metros = {};
    areas.forEach(function (a) { if (a.metro) metros[a.metro] = 1; });
    Object.keys(metros).sort().forEach(function (m) { var o = document.createElement('option'); o.value = m; o.textContent = m + ' metro'; metroSel.appendChild(o); });
    render();
  }).catch(function () {});
})();
