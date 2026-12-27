/* Goes into both pages ahead of everything else, so there's never just a blank
   screen. A phone can reopen a copy of the page from before a deploy, whose
   files are gone: fetch the page again. Otherwise, offer a way out. */
(function () {
  function offerRestart() {
    setTimeout(function () {
      var app = document.getElementById("app");
      if (!app || app.innerText.trim()) return;
      app.innerHTML =
        '<div style="font:18px sans-serif;text-align:center;padding:25vh 24px 0">' +
        "<p>Something went wrong.</p>" +
        '<button style="font:inherit;padding:10px 20px">Start over</button></div>';
      app.querySelector("button").onclick = function () {
        sessionStorage.removeItem("versus-join");
        location.replace(location.pathname);
      };
    }, 500);
  }
  addEventListener(
    "error",
    function (e) {
      var missing = e.target && (e.target.tagName == "SCRIPT" || e.target.tagName == "LINK");
      if (missing && Date.now() - (sessionStorage.getItem("refetched") || 0) > 15000) {
        sessionStorage.setItem("refetched", Date.now());
        location.reload();
      } else {
        offerRestart();
      }
    },
    true
  );
  addEventListener("unhandledrejection", offerRestart);
})();
