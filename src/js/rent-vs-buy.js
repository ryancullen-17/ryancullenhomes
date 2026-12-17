// Rent vs. buy calculator for ryancullenhomes.com
(function () {
  var form = document.getElementById("calc");
  if (!form) return;

  var $ = function (id) { return document.getElementById(id); };
  var num = function (id) {
    var v = parseFloat(String($(id).value).replace(/[^0-9.\-]/g, ""));
    return isFinite(v) ? v : 0;
  };
  var money = function (n) {
    var sign = n < 0 ? "-" : "";
    return sign + "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
  };

  // Monthly simulation. Returns per-year cumulative totals for renting and owning.
  function model() {
    var i = {
      rent: num("rent"), rentGrowth: num("rentGrowth") / 100,
      price: num("price"), down: Math.min(Math.max(num("down"), 0), 100) / 100,
      rate: num("rate") / 100, term: parseInt($("term").value, 10) || 30,
      taxRate: num("taxRate") / 100, insurance: num("insurance"), hoa: num("hoa"),
      maint: num("maint") / 100, years: Math.min(Math.max(Math.round(num("years")), 1), 30),
      appreciation: num("appreciation") / 100, closing: num("closing") / 100,
      selling: num("selling") / 100, invest: num("invest") / 100
    };
    var loan = i.price * (1 - i.down);
    var r = i.rate / 12, n = i.term * 12;
    var pi = loan <= 0 ? 0 : r === 0 ? loan / n : (loan * r) / (1 - Math.pow(1 + r, -n));
    var tax = (i.price * i.taxRate) / 12;
    var ins = i.insurance / 12;
    var maint = (i.price * i.maint) / 12;
    // Rough mortgage insurance estimate (0.5% of the loan per year) until 20% equity.
    var pmiMonthly = i.down < 0.2 && loan > 0 ? (loan * 0.005) / 12 : 0;
    var cashUp = i.price * i.down + i.price * i.closing;

    var balance = loan, rentPaid = 0, ownPaid = cashUp, rows = [], breakeven = null;
    var monthRent = i.rent;
    for (var m = 1; m <= 30 * 12; m++) {
      if (m > 1 && (m - 1) % 12 === 0) monthRent *= 1 + i.rentGrowth;
      rentPaid += monthRent;
      var interest = balance * r;
      var principal = Math.min(Math.max(pi - interest, 0), balance);
      balance -= principal;
      var pmi = balance > i.price * 0.8 ? pmiMonthly : 0;
      ownPaid += (balance > 0 || principal > 0 ? pi : 0) + tax + ins + i.hoa + maint + pmi;
      if (m % 12 === 0) {
        var y = m / 12;
        var value = i.price * Math.pow(1 + i.appreciation, y);
        var proceeds = value * (1 - i.selling) - balance;
        var lostEarnings = cashUp * (Math.pow(1 + i.invest, y) - 1);
        var ownNet = ownPaid + lostEarnings - proceeds;
        rows.push({ year: y, rent: rentPaid, own: ownNet, equity: proceeds });
        if (breakeven === null && ownNet < rentPaid) breakeven = y;
      }
    }
    return { i: i, pi: pi, tax: tax, ins: ins, maint: maint, pmi: pmiMonthly,
      monthlyOwn: pi + tax + ins + i.hoa + maint + pmiMonthly, cashUp: cashUp,
      rows: rows, breakeven: breakeven };
  }

  var last;
  function render() {
    var d = (last = model()), i = d.i;
    $("outRent").textContent = money(i.rent);
    $("outOwn").textContent = money(d.monthlyOwn);
    var diff = d.monthlyOwn - i.rent;
    $("outVerdict").textContent = Math.abs(diff) < 1
      ? "Owning would cost about the same as your rent each month."
      : diff > 0
        ? "Owning would cost about " + money(diff) + " more per month than your rent."
        : "Owning would cost about " + money(-diff) + " less per month than your rent.";
    $("bPI").textContent = money(d.pi);
    $("bTax").textContent = money(d.tax);
    $("bIns").textContent = money(d.ins);
    $("bHoa").textContent = money(i.hoa);
    $("bPmi").textContent = money(d.pmi);
    $("rowPmi").hidden = d.pmi === 0;
    $("bMaint").textContent = money(d.maint);
    $("outCash").textContent = money(d.cashUp);

    var row = d.rows[i.years - 1];
    document.querySelectorAll(".yrs").forEach(function (el) { el.textContent = i.years; });
    $("outRentTotal").textContent = money(row.rent);
    $("outOwnTotal").textContent = money(row.own);
    var gap = row.rent - row.own;
    $("outLongVerdict").textContent = gap >= 0
      ? "Buying comes out about " + money(gap) + " ahead after " + i.years + " years."
      : "Renting comes out about " + money(-gap) + " ahead after " + i.years + " years.";
    $("outEquity").textContent = money(row.equity);
    $("outBreakeven").textContent = d.breakeven
      ? "about " + d.breakeven + (d.breakeven === 1 ? " year" : " years")
      : "not within 30 years at these numbers";

    var shown = Math.max(i.years, Math.min((d.breakeven || 10) + 2, 30));
    var html = "";
    for (var k = 0; k < shown; k++) {
      var rw = d.rows[k], ahead = rw.rent - rw.own;
      html += "<tr" + (rw.year === i.years ? ' class="is-target"' : "") + "><td>" + rw.year + "</td><td>" + money(rw.rent) +
        "</td><td>" + money(rw.own) + "</td><td>" + (ahead >= 0 ? "Buying " + money(ahead) : "Renting " + money(-ahead)) + "</td></tr>";
    }
    $("yearRows").innerHTML = html;

    $("summaryField").value = [
      "Rent " + money(i.rent) + "/mo", "Price " + money(i.price), "Down " + Math.round(i.down * 100) + "%",
      "Rate " + (i.rate * 100).toFixed(2) + "%", "Own " + money(d.monthlyOwn) + "/mo",
      "Cash needed " + money(d.cashUp), "Stay " + i.years + " yrs",
      "Break-even " + (d.breakeven ? d.breakeven + " yrs" : "none"),
      (gap >= 0 ? "Buying ahead " : "Renting ahead ") + money(Math.abs(gap))
    ].join(" | ");
  }

  function unlock() {
    $("gate").hidden = true;
    $("unlocked").hidden = false;
    try { localStorage.setItem("rvb-unlocked", "1"); } catch (e) {}
  }

  form.addEventListener("input", render);
  form.addEventListener("change", render);
  render();
  try { if (localStorage.getItem("rvb-unlocked") === "1") unlock(); } catch (e) {}

  var gateForm = $("gateForm");
  gateForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!gateForm.reportValidity()) return;
    render();
    var btn = gateForm.querySelector("button");
    btn.disabled = true;
    btn.textContent = "Sending…";
    var body = new URLSearchParams(new FormData(gateForm)).toString();
    fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body })
      .then(function (res) { if (!res.ok) throw new Error(res.status); unlock(); })
      .catch(function () { $("gateError").hidden = false; unlock(); try { localStorage.removeItem("rvb-unlocked"); } catch (e) {} });
  });
})();
