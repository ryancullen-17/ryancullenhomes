// Coffee Hour RSVP: send to Netlify Forms without leaving the page, then show the confirmation.
(function () {
  var form = document.querySelector("[data-coffee-form]");
  var done = document.querySelector("[data-coffee-done]");
  if (!form || !done) return;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true; btn.textContent = "Saving your seat…";
    var body = new URLSearchParams(new FormData(form)).toString();
    fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body })
      .then(function (r) {
        if (!r.ok) throw new Error("Bad response");
        form.hidden = true; done.hidden = false; done.focus();
      })
      .catch(function () {
        btn.disabled = false; btn.textContent = "Save my seat";
        var err = form.querySelector(".cf-error");
        if (!err) { err = document.createElement("p"); err.className = "cf-error"; err.setAttribute("role", "alert"); btn.insertAdjacentElement("afterend", err); }
        err.textContent = "Sorry, that didn't go through. Please try again, or text Ryan at (978) 549-5253.";
      });
  });
})();
