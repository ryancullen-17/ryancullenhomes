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
