/* Talks to the Flask backend: JSON requests, uploads, device registration and the live Socket.IO link.
   Pages call AirShare.whenReady(fn) and fn runs once this device is registered with the server. */
(function (AS) {
  const page = document.body.dataset.page;      // set on application pages only
  const listeners = {};

  AS.deviceId = function () {
    let id = AS.store.get("deviceId", "");
    if (!/^[a-f0-9]{32}$/.test(id)) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);               // works on plain http (randomUUID does not)
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      AS.store.set("deviceId", id);
    }
    return id;
  };

  async function request(method, path, body) {
    const options = { method, headers: { "X-Device-Id": AS.deviceId() } };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    const response = await fetch(path, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed (" + response.status + ")");
    return data;
  }
  AS.api = {
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body || {}),
    del: (path) => request("DELETE", path),
    /* Upload with progress. Returns { promise, abort }. */
    upload(path, form, onProgress) {
      const xhr = new XMLHttpRequest();
      const promise = new Promise((resolve, reject) => {
        xhr.open("POST", path);
        xhr.setRequestHeader("X-Device-Id", AS.deviceId());
        xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
        xhr.onload = () => {
          let data = {};
          try { data = JSON.parse(xhr.responseText); } catch (e) { /* not JSON */ }
          xhr.status >= 200 && xhr.status < 300 ? resolve(data) : reject(new Error(data.error || "Upload failed (" + xhr.status + ")"));
        };
        xhr.onerror = () => reject(new Error("Couldn't reach the AirShare server."));
        xhr.onabort = () => reject(new Error("cancelled"));
        xhr.send(form);
      });
      return { promise, abort: () => xhr.abort() };
    },
    url: (path) => path + (path.includes("?") ? "&" : "?") + "device=" + AS.deviceId()
  };

  /* Event hub: socket events and page code share it */
  AS.on = (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); };
  const fire = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));

  /* Connection status pill */
  AS.status = "connecting";
  AS.setStatus = function (state) {
    AS.status = state;
    const text = { connecting: "Connecting", online: AS.me && AS.me.host ? "Hosting" : "Connected", offline: "Offline" }[state];
    const tone = { connecting: "badge-warning", online: "badge-success", offline: "badge-error" }[state];
    AS.$$("[data-status]").forEach((el) => { el.className = "badge " + tone; el.textContent = text; });
  };

  function connectSocket() {
    if (typeof io === "undefined") return;
    const socket = io({ auth: { device_id: AS.deviceId() } });
    AS.socket = socket;
    socket.on("connect", () => AS.setStatus("online"));
    socket.on("disconnect", () => AS.setStatus("offline"));
    socket.on("connect_error", () => AS.setStatus("offline"));
    ["message", "devices_changed", "file_shared", "device_joined", "file_downloaded", "kicked"].forEach((name) => socket.on(name, (data) => fire(name, data)));
  }

  /* Notifications that apply on every page (the Messages page shows its own) */
  const settings = AS.settings();
  AS.on("message", (m) => { if (m.from_id !== AS.deviceId() && page !== "messages" && settings.notifyMessages) AS.toast(m.from_name + ": " + (m.text || m.file.name)); });
  AS.on("device_joined", (d) => { if (settings.notifyDevices) AS.toast(d.name + " joined the session.", "success"); });
  AS.on("file_shared", (f) => { if (f.by_id && f.by_id !== AS.deviceId() && settings.notifyComplete) AS.toast(f.by + " shared " + f.name + "."); });
  AS.on("file_downloaded", (d) => { if (settings.notifyDownloads) AS.toast(d.by + " downloaded " + d.name + "."); });
  AS.on("kicked", (d) => {
    try { sessionStorage.setItem("airshare.kicked", "1"); } catch (e) { /* ignore */ }
    AS.toast(d.reason, "warning");
    setTimeout(() => { location.href = "connect.html"; }, 1500);
  });

  AS.register = function (profile) {
    const p = profile || AS.profile();
    return AS.api.post("/api/devices/register", { id: AS.deviceId(), user: p.name, name: p.device, type: p.type, avatar: p.avatar })
      .then((me) => { AS.me = me; return me; });
  };

  AS.showServerError = function (message) {
    const main = AS.$("main.page");
    if (!main) return;
    main.innerHTML = '<div class="card state state-error"><span class="icon-tile">' + AS.icon("wifiOff") + "</span><h4>Can't reach the AirShare server</h4><p>" +
      AS.esc(message || "Start it with python app.py, then open the address it prints.") + '</p><button class="btn btn-primary" type="button" onclick="location.reload()">Try again</button></div>';
  };

  /* Resolves true when the server answered and (on application pages) this device is registered */
  AS.ready = (async function () {
    try {
      AS.net = await AS.api.get("/api/network-info");
      if (!page) return true;
      if (sessionStorage.getItem("airshare.kicked")) { location.href = "connect.html"; return false; }
      if (!AS.store.get("profile", null)) { location.href = "onboarding.html"; return false; }
      await AS.register();
      connectSocket();
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  })();

  AS.whenReady = (fn) => AS.ready.then((ok) => {
    if (!ok) { if (page && !AS.net) AS.showServerError(); else if (page) AS.showServerError("Something went wrong while joining. Reload the page."); return; }
    return fn();
  });
})(window.AirShare);
