// Mobile menu
(function () {
  var btn = document.querySelector(".menu-btn");
  var nav = document.getElementById("nav");
  if (!btn || !nav) return;
  btn.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Close" : "Menu";
  });
})();

// Listing status filters
(function () {
  var group = document.querySelector("[data-filters]");
  if (!group) return;
  var cards = Array.prototype.slice.call(document.querySelectorAll(".grid-listings [data-status]"));
  group.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var f = b.getAttribute("data-filter");
    group.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    cards.forEach(function (c) { c.hidden = !(f === "all" || c.getAttribute("data-status") === f); });
  });
})();

// Listing filters: neighborhood, bedrooms, type, and price sort
(function () {
  var bar = document.querySelector("[data-filterbar]");
  if (!bar) return;
  var grid = document.querySelector(".grid-listings");
  var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
  var original = cards.slice();
  var count = bar.querySelector("[data-count]");
  function apply() {
    var f = {};
    bar.querySelectorAll("select[data-key]").forEach(function (s) { f[s.getAttribute("data-key")] = s.value; });
    var shown = 0;
    cards.forEach(function (c) {
      var ok = Object.keys(f).every(function (k) { return !f[k] || c.getAttribute("data-" + k) === f[k]; });
      c.hidden = !ok; if (ok) shown++;
    });
    var dir = bar.querySelector("[data-sort]").value;
    var list = dir ? cards.slice().sort(function (a, b) {
      var d = Number(a.getAttribute("data-price")) - Number(b.getAttribute("data-price"));
      return dir === "asc" ? d : -d;
    }) : original;
    list.forEach(function (c) { grid.appendChild(c); });
    if (count) count.textContent = shown;
  }
  bar.addEventListener("change", apply);
})();

// Resources drop-down
(function () {
  var groups = Array.prototype.slice.call(document.querySelectorAll(".nav-group"));
  if (!groups.length) return;
  function closeAll(except) {
    groups.forEach(function (g) { if (g !== except) { g.classList.remove("open"); g.querySelector(".nav-drop").setAttribute("aria-expanded", "false"); } });
  }
  groups.forEach(function (g) {
    var b = g.querySelector(".nav-drop");
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = !g.classList.contains("open");
      closeAll(g);
      g.classList.toggle("open", open);
      b.setAttribute("aria-expanded", String(open));
    });
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".nav-group")) closeAll(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeAll(); });
})();
