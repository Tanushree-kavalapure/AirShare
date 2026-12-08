/* QR rendering, the shared join form, and the QR page.
   Joining is UI only: replace attempt() with a real request once Flask exists. */
(function (AS) {
  const { $, $$, esc, icon } = AS;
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
    connected: ["Connected", "success", "checkCircle", "You are in the session."],
    failed: ["Failed", "error", "alert", "The connection was refused. Check the address and try again."],
    unavailable: ["Host unavailable", "error", "wifiOff", "Nothing answered. Check that the host is running and on the same network."]
  };

  AS.joinForm = function (root) {
    root.innerHTML =
      '<div class="scanner"><span class="scan-frame">' + icon("scan", "icon-lg") + "</span>" +
      '<button class="btn btn-secondary btn-sm" type="button" data-scan>' + icon("scan") + " Scan QR</button></div>" +
      '<form class="join-form" novalidate><div class="field"><label for="join-url">Host address</label>' +
      '<div class="join-row"><input class="input" id="join-url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="' + AS.mock.session.address + '" aria-describedby="join-error">' +
      '<button class="btn btn-primary" type="submit">Connect</button></div>' +
      '<span class="field-error" id="join-error" hidden></span></div></form>' +
      '<div class="join-status" role="status"></div>' +
      '<details class="state-preview"><summary>Preview connection states (demo)</summary><div class="tabs">' +
      Object.keys(STATES).map((k) => '<button type="button" class="tab" data-value="' + k + '" aria-pressed="' + (k === "waiting") + '">' + STATES[k][0] + "</button>").join("") + "</div></details>";

    const status = $(".join-status", root), input = $("#join-url", root), error = $("#join-error", root);
    const submit = $('[type="submit"]', root);
    let timer;
    const show = (key, note) => {
      const [label, tone, ic, text] = STATES[key];
      status.innerHTML = (key === "connecting" ? '<span class="spinner"></span>' : icon(ic)) +
        '<div><span class="badge badge-' + tone + '">' + label + "</span><p>" + esc(note || text) + "</p></div>";
    };
    const invalid = (message) => {
      error.textContent = message || "";
      error.hidden = !message;
      input.setAttribute("aria-invalid", !!message);
    };

    $(".join-form", root).addEventListener("submit", (e) => {
      e.preventDefault();
      const result = AS.validateAddress(input.value);
      invalid(result.error);
      if (result.error) { show("waiting"); input.focus(); return; }
      show("connecting");
      submit.disabled = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        submit.disabled = false;
        show("unavailable", "Demo build: AirShare has no server yet, so " + result.url + " was not contacted.");
      }, 1200);
    });
    input.addEventListener("input", () => invalid());
    $("[data-scan]", root).addEventListener("click", () => AS.toast("Camera scanning isn't built yet. Use your phone's camera or type the address.", "warning"));
    AS.tabs($(".state-preview .tabs", root), (key) => { clearTimeout(timer); submit.disabled = false; show(key, "Preview: " + STATES[key][3]); });
    show("waiting");
  };

  const joinRoot = $("#join-root");
  if (joinRoot) AS.joinForm(joinRoot);

  /* QR page */
  const box = $("#qr-code");
  if (!box) return;
  const address = AS.mock.session.address;
  const render = () => { box.innerHTML = AS.qrSvg(address); };
  $("#qr-url").textContent = address;
  render();

  $("#qr-copy").addEventListener("click", () => AS.copy(address).then(
    () => AS.toast("Address copied.", "success"),
    () => AS.toast("Couldn't copy. Select the address and copy it manually.", "error")
  ));
  $("#qr-download").addEventListener("click", () => {
    const svg = AS.qrSvg(address).replace("<svg ", '<svg width="740" height="740" ');
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "airshare-qr.svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $("#qr-refresh").addEventListener("click", () => {
    box.innerHTML = '<span class="spinner"></span>';
    setTimeout(() => { render(); AS.toast("QR code redrawn from the sample address."); }, 400);
  });
})(window.AirShare);
