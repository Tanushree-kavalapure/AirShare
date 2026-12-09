/* Shared helpers: preferences, avatars, formatting, modal, validation. */
(function (AS) {
  AS.$ = (sel, root) => (root || document).querySelector(sel);
  AS.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  AS.esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* Local preferences only (profile, settings). Not a stand-in for a server. */
  AS.store = {
    get(key, fallback) {
      try { const v = localStorage.getItem("airshare." + key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem("airshare." + key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    }
  };

  AS.profile = () => Object.assign({ name: "Alex", device: "Studio Laptop", type: "Laptop", avatar: 0 }, AS.store.get("profile", {}));

  AS.defaultSettings = {
    accent: "blue", density: "comfortable",
    notifyMessages: true, notifyDevices: true, notifyUploads: true, notifyDownloads: false, notifyComplete: true,
    maxSizeMB: 500, types: ["Documents", "Images", "Videos", "Archives"], permission: "everyone", download: "ask",
    approval: true, visibility: "lan", disconnect: "host", fileAccess: "recipients"
  };
  AS.settings = () => Object.assign({}, AS.defaultSettings, AS.store.get("settings", {}));
  AS.applyAppearance = function (s) {
    s = s || AS.settings();
    document.documentElement.dataset.accent = s.accent;
    document.documentElement.dataset.density = s.density;
  };

  /* Abstract avatars */
  const SHAPES = [
    ["#3678F6", '<circle cx="14" cy="15" r="9"/><circle cx="27" cy="27" r="7" opacity=".55"/>'],
    ["#22C7E8", '<path d="M20 8 32 30H8z"/><circle cx="20" cy="23" r="4" fill="#080F1E"/>'],
    ["#9B8AFB", '<rect x="9" y="9" width="15" height="15" rx="3"/><rect x="18" y="18" width="13" height="13" rx="3" opacity=".55"/>'],
    ["#22C55E", '<path d="M8 28a12 12 0 0 1 24 0z"/><circle cx="20" cy="11" r="4" opacity=".6"/>'],
    ["#F5A524", '<path d="M20 6 34 20 20 34 6 20z" opacity=".5"/><path d="m20 13 7 7-7 7-7-7z"/>'],
    ["#38BDF8", '<path d="M7 13h26v4H7zm0 8h18v4H7zm0 8h22v4H7z"/>']
  ];
  AS.avatarCount = SHAPES.length;
  AS.avatarArt = function (i, cls) {
    const s = SHAPES[i] || SHAPES[0];
    return '<span class="avatar ' + (cls || "") + '" style="--tone:' + s[0] + '"><svg viewBox="0 0 40 40" fill="' + s[0] + '" aria-hidden="true">' + s[1] + "</svg></span>";
  };
  AS.initials = function (name, cls) {
    const tones = ["#38BDF8", "#9B8AFB", "#22C55E", "#F5A524", "#22C7E8"];
    const sum = Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0);
    const text = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    return '<span class="avatar ' + (cls || "") + '" style="--tone:' + tones[sum % tones.length] + '" aria-hidden="true">' + AS.esc(text) + "</span>";
  };

  /* Files */
  AS.formatSize = function (bytes) {
    if (bytes < 1024) return bytes + " B";
    const units = ["KB", "MB", "GB"];
    let n = bytes / 1024, i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return (n >= 100 ? Math.round(n) : n.toFixed(1)) + " " + units[i];
  };
  const KINDS = {
    pdf: ["Documents", "fileText"], docx: ["Documents", "fileText"], txt: ["Documents", "fileText"],
    pptx: ["Documents", "slides"], xlsx: ["Documents", "sheet"], csv: ["Documents", "sheet"],
    jpg: ["Images", "image"], jpeg: ["Images", "image"], png: ["Images", "image"], gif: ["Images", "image"],
    mp4: ["Videos", "video"], mov: ["Videos", "video"], zip: ["Archives", "archive"]
  };
  AS.fileKind = function (name) {
    const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
    const k = KINDS[ext];
    return { ext, category: k ? k[0] : null, icon: k ? k[1] : "file" };
  };
  AS.fileCell = (name) => '<span class="file-cell"><span class="icon-tile">' + AS.icon(AS.fileKind(name).icon) + "</span><span>" + AS.esc(name) + "</span></span>";

  AS.deviceIcon = (type) => ({ Laptop: "laptop", Desktop: "desktop", Smartphone: "smartphone", Tablet: "tablet" }[type] || "box");

  /* Address another device can reach: http(s)://host:port, never loopback. */
  AS.validateAddress = function (raw) {
    const value = raw.trim();
    if (!value) return { error: "Enter the host's address." };
    let url;
    try { url = new URL(value); } catch (e) { return { error: "Use a full address, like http://192.168.x.x:5000" }; }
    if (!/^https?:$/.test(url.protocol)) return { error: "The address must start with http:// or https://" };
    const host = url.hostname;
    if (host === "localhost" || /^127\./.test(host) || host === "0.0.0.0" || host === "[::1]")
      return { error: "That address only works on the host itself. Use its network IP, like 192.168.x.x." };
    const typed = value.replace(/^https?:\/\//i, "").split(/[/:?#]/)[0];
    if (/^[\d.]+$/.test(typed)) {
      const parts = typed.split(".");
      if (parts.length !== 4 || parts.some((p) => p === "" || Number(p) > 255)) return { error: "That IP address isn't valid." };
    } else if (!host.includes(".")) {
      return { error: "Enter an IP address or a local name such as studio.local" };
    }
    if (!url.port) return { error: "Include the port, for example :5000" };
    return { url: url.origin };
  };

  AS.copy = function (text) {
    const fallback = () => {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
    };
    return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text).catch(fallback) : fallback();
  };

  /* Modal: AS.modal({title, body, actions:[{label, kind, onClick}]}) */
  AS.modal = function (opts) {
    const opener = document.activeElement;
    const back = document.createElement("div");
    back.className = "modal-backdrop";
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><h3 id="modal-title">' +
      AS.esc(opts.title) + "</h3><div>" + opts.body + '</div><div class="modal-actions"></div></div>';
    const close = () => {
      back.remove();
      document.removeEventListener("keydown", onKey);
      if (opener && opener.isConnected) opener.focus();
    };
    const onKey = (e) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      const items = AS.$$("button, a[href], input, select", back);
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    (opts.actions || [{ label: "Close", kind: "secondary" }]).forEach((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-" + (a.kind || "secondary");
      b.textContent = a.label;
      b.addEventListener("click", () => { if (!a.onClick || a.onClick(back) !== false) close(); });
      AS.$(".modal-actions", back).appendChild(b);
    });
    back.addEventListener("click", (e) => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(back);
    AS.hydrate(back);
    AS.$(".modal-actions button", back).focus();
    return { el: back, close };
  };

  /* Dropdown: button toggles panel; outside click and Escape close it. */
  AS.dropdown = function (button, panel) {
    const set = (open) => { panel.hidden = !open; button.setAttribute("aria-expanded", open); };
    set(false);
    button.addEventListener("click", () => set(panel.hidden));
    document.addEventListener("click", (e) => { if (!panel.contains(e.target) && !button.contains(e.target)) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    return set;
  };

  /* Single-select tab / filter group */
  AS.tabs = function (root, onChange) {
    root.addEventListener("click", (e) => {
      const tab = e.target.closest(".tab");
      if (!tab) return;
      AS.$$(".tab", root).forEach((t) => t.setAttribute("aria-pressed", t === tab));
      onChange(tab.dataset.value);
    });
  };

  /* Times arrive from the server as UTC ISO strings. */
  AS.clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  AS.dayTime = function (iso) {
    const d = new Date(iso);
    const today = d.toDateString() === new Date().toDateString();
    return (today ? "Today" : d.toLocaleDateString([], { day: "numeric", month: "short" })) + ", " + AS.clock(iso);
  };
  AS.ago = function (iso) {
    const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return "Just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return AS.dayTime(iso);
  };
  AS.duration = function (seconds) {
    const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60);
    return h ? h + "h " + m + "m" : m + "m";
  };

  AS.applyAppearance();
  AS.hydrate();
})(window.AirShare);
