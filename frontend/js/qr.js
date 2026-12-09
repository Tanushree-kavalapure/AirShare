/* QR rendering, the shared "join a network" form, and the QR page. */
(function (AS) {
  const { $, esc, icon } = AS;
  const QUIET = 4;

  AS.qrSvg = function (text) {
    const m = AS.qrMatrix(text);
    const size = m.length + QUIET * 2;
    let d = "";
    m.forEach((row, r) => row.forEach((dark, c) => { if (dark) d += "M" + (c + QUIET) + " " + (r + QUIET) + "h1v1h-1z"; }));
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges" role="img" aria-label="QR code for ' + esc(text) + '">' +
      '<rect width="' + size + '" height="' + size + '" fill="#FFFFFF"/><path d="' + d + '" fill="#080F1E"/></svg>';
  };

  const STATES = {
    waiting: ["Waiting", "info", "clock", "Enter the host's address to begin."],
    connecting: ["Connecting", "warning", "refresh", "Trying to reach the host…"],
    connected: ["Connected", "success", "checkCircle", "Host found. Opening AirShare…"],
    unavailable: ["Host unavailable", "error", "wifiOff", "Nothing answered. Check that the host is running and on the same network."]
  };

  /* Join form: checks the host answers, then opens it. */
  AS.joinForm = function (root) {
    root.innerHTML =
      '<div class="scanner"><span class="scan-frame">' + icon("scan", "icon-lg") + "</span>" +
      '<button class="btn btn-secondary btn-sm" type="button" data-scan>' + icon("scan") + " Scan QR</button></div>" +
      '<form class="join-form" novalidate><div class="field"><label for="join-url">Host address</label>' +
      '<div class="join-row"><input class="input" id="join-url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="http://192.168.x.x:5000" aria-describedby="join-error">' +
      '<button class="btn btn-primary" type="submit">Connect</button></div>' +
      '<span class="field-error" id="join-error" hidden></span></div></form>' +
      '<div class="join-status" role="status"></div>';

    const status = $(".join-status", root), input = $("#join-url", root), error = $("#join-error", root);
    const submit = $('[type="submit"]', root);
    const show = (key, note) => {
      const [label, tone, ic, text] = STATES[key];
      status.innerHTML = (key === "connecting" ? '<span class="spinner"></span>' : icon(ic)) +
        '<div><span class="badge badge-' + tone + '">' + label + "</span><p>" + esc(note || text) + "</p></div>";
    };
    const invalid = (message) => { error.textContent = message || ""; error.hidden = !message; input.setAttribute("aria-invalid", !!message); };

    $(".join-form", root).addEventListener("submit", async (e) => {
      e.preventDefault();
      const result = AS.validateAddress(input.value);
      invalid(result.error);
      if (result.error) { show("waiting"); input.focus(); return; }
      show("connecting");
      submit.disabled = true;
      try {
        // no-cors: we can't read the reply from another address, but getting one proves the host is up
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), 5000);
        await fetch(result.url + "/api/ping", { mode: "no-cors", signal: abort.signal });
        clearTimeout(timer);
        show("connected");
        try { sessionStorage.removeItem("airshare.kicked"); } catch (err) { /* ignore */ }
        setTimeout(() => { location.href = result.url === location.origin ? "dashboard.html" : result.url + "/onboarding.html"; }, 700);
      } catch (err) {
        show("unavailable");
        submit.disabled = false;
      }
    });
    input.addEventListener("input", () => invalid());
    $("[data-scan]", root).addEventListener("click", () => AS.toast("In-page scanning isn't available. Scan the host's QR code with your phone's camera app.", "warning"));
    show("waiting");
  };

  const joinRoot = $("#join-root");
  if (joinRoot) AS.joinForm(joinRoot);

  /* Shows the host's real address as a QR code, or says why there isn't one. */
  AS.renderQr = function (target, net) {
    if (!net || net.no_network) {
      target.innerHTML = '<div class="state state-error"><span class="icon-tile">' + icon("wifiOff") + "</span><p>No local network found.<br>Connect to Wi-Fi or start a hotspot, then restart AirShare.</p></div>";
      return false;
    }
    target.innerHTML = AS.qrSvg(net.url);
    return true;
  };

  /* QR page */
  const box = $("#qr-code");
  if (!box) return;
  let address = "";

  const refresh = () => AS.api.get("/api/network-info").then((net) => {
    AS.net = net;
    address = net.no_network ? "" : net.url;
    $("#qr-url").textContent = address || "No network";
    AS.renderQr(box, net);
    ["#qr-copy", "#qr-download"].forEach((id) => { $(id).disabled = !address; });
  }).catch(() => {
    box.innerHTML = "";
    $("#qr-url").textContent = "Server unreachable";
    AS.toast("Could not retrieve the host address.", "error");
  });

  $("#qr-copy").addEventListener("click", () => AS.copy(address).then(
    () => AS.toast("Address copied.", "success"),
    () => AS.toast("Couldn't copy. Select the address and copy it manually.", "error")
  ));
  $("#qr-download").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = "/api/qr";           // PNG generated by the server from the same address
    a.download = "airshare-qr.png";
    a.click();
  });
  $("#qr-refresh").addEventListener("click", () => {
    box.innerHTML = '<span class="spinner"></span>';
    refresh().then(() => AS.toast("QR code updated."));
  });
  window.addEventListener("focus", () => { if (AS.net) refresh(); });   // network may have changed
  AS.whenReady(refresh);
})(window.AirShare);
