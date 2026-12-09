/* Settings: a draft is edited across sections and saved to this browser. */
AirShare.whenReady(function () {
  const AS = AirShare;
  const { $, $$, esc, icon } = AS;
  let session = null;
  const SECTIONS = [
    ["profile", "Profile", "user"], ["appearance", "Appearance", "palette"], ["notifications", "Notifications", "bell"],
    ["files", "File Sharing", "folderUp"], ["privacy", "Privacy & Security", "shield"], ["session", "Session Management", "server"]
  ];
  const load = () => { const v = Object.assign(AS.settings(), AS.profile()); v.maxSizeMB = Math.min(v.maxSizeMB, AS.net.max_upload_mb); return v; };
  let saved = load(), draft = load(), section = location.hash.slice(1);
  if (!SECTIONS.some((s) => s[0] === section)) section = "profile";

  const row = (title, hint, control) => '<div class="setting"><div><strong>' + title + "</strong><p>" + hint + "</p></div>" + control + "</div>";
  const toggle = (key, title, hint) => row(title, hint, '<input type="checkbox" class="switch" name="' + key + '" aria-label="' + title + '"' + (draft[key] ? " checked" : "") + ">");
  const select = (key, title, hint, options) => row(title, hint, '<select class="select" name="' + key + '" aria-label="' + title + '">' +
    options.map(([v, label]) => '<option value="' + v + '"' + (String(draft[key]) === String(v) ? " selected" : "") + ">" + label + "</option>").join("") + "</select>");
  const radios = (key, options) => '<div class="segmented">' + options.map(([v, label, swatch]) =>
    '<label><input type="radio" name="' + key + '" value="' + v + '"' + (draft[key] === v ? " checked" : "") + ">" + (swatch ? '<span class="swatch" style="background:' + swatch + '"></span>' : "") + label + "</label>").join("") + "</div>";
  const text = (key, label, max) => '<div class="field"><label for="s-' + key + '">' + label + '</label><input class="input" id="s-' + key + '" name="' + key + '" maxlength="' + max + '" value="' + esc(draft[key]) + '"><span class="field-error" data-error="' + key + '" hidden></span></div>';

  const PANELS = {
    profile: () => text("name", "Display name", 24) + text("device", "Device name", 32) +
      '<fieldset class="field"><legend>Avatar</legend><div class="avatar-options">' +
      Array.from({ length: AS.avatarCount }, (_, i) => '<label><input type="radio" name="avatar" value="' + i + '" aria-label="Avatar ' + (i + 1) + '"' + (draft.avatar === i ? " checked" : "") + ">" + AS.avatarArt(i, "avatar-lg") + "</label>").join("") + "</div></fieldset>",
    appearance: () => row("Theme", "AirShare is designed for dark environments.", '<span class="badge badge-info">Dark (default)</span>') +
      row("Accent colour", "Used for buttons and highlights.", radios("accent", [["blue", "Blue", "#3678F6"], ["cyan", "Cyan", "#22C7E8"], ["purple", "Purple", "#9B8AFB"]])) +
      row("Spacing", "Compact fits more on screen.", radios("density", [["comfortable", "Comfortable"], ["compact", "Compact"]])),
    notifications: () => toggle("notifyMessages", "Messages", "When a new message arrives.") + toggle("notifyDevices", "Device connections", "When a device joins or leaves.") +
      toggle("notifyUploads", "File uploads", "When one of your uploads finishes.") + toggle("notifyDownloads", "File downloads", "When someone downloads your file.") +
      toggle("notifyComplete", "Transfer completion", "When any transfer completes."),
    files: () => select("maxSizeMB", "Maximum file size", "Larger files are rejected before upload.", [[100, "100 MB"], [500, "500 MB"], [1024, "1 GB"], [2048, "2 GB"]].filter((o) => o[0] <= AS.net.max_upload_mb)) +
      row("Allowed file types", "Choose which categories can be shared.", '<div class="checks">' + ["Documents", "Images", "Videos", "Archives"].map((t) => '<label><input type="checkbox" name="types" value="' + t + '"' + (draft.types.includes(t) ? " checked" : "") + ">" + t + "</label>").join("") + "</div>") +
      '<span class="field-error" data-error="types" hidden></span>' +
      select("permission", "Default sharing permission", "Who receives new files by default.", [["everyone", "Everyone"], ["selected", "Selected device"], ["ask", "Ask each time"]]) +
      select("download", "Download preference", "What happens when a file arrives.", [["ask", "Ask before downloading"], ["auto", "Download automatically"]]),
    privacy: () => toggle("approval", "Device approval", "New devices wait for the host to accept them.") +
      select("visibility", "Session visibility", "Who can find this session.", [["lan", "Anyone on this network"], ["invite", "Only with QR or address"]]) +
      select("disconnect", "Disconnect permissions", "Who can remove a device.", [["host", "Host only"], ["all", "Any participant"]]) +
      select("fileAccess", "File access", "Who can download a shared file.", [["recipients", "Chosen recipients"], ["all", "All participants"]]),
    session: () => row("Host status", esc(AS.net.hostname) + " · " + (AS.net.no_network ? "no network" : esc(AS.net.url)), AS.me.host ? '<span class="badge badge-success">Hosting</span>' : '<span class="badge badge-info">Connected as guest</span>') +
      row("Session duration", "Since the AirShare server started.", "<strong>" + (session ? AS.duration(session.uptime_seconds) : "–") + "</strong>") +
      row("Connected devices", (session ? session.devices_online : "–") + " online right now.", '<a class="btn btn-secondary btn-sm" href="devices.html">Manage</a>') +
      row("End session", AS.me.host ? "Disconnects every guest. They can join again by scanning the code." : "Only the host can end the session.", '<button type="button" class="btn btn-danger" id="end-session"' + (AS.me.host ? "" : " disabled") + ">End session</button>")
  };

  const dirty = () => JSON.stringify(draft) !== JSON.stringify(saved);
  function state(message, tone) {
    const changed = dirty();
    $("#save").disabled = !changed;
    $("#discard").disabled = !changed;
    const el = $("#save-state");
    el.textContent = message || (changed ? "Unsaved changes" : "No changes");
    el.className = tone || (changed ? "unsaved" : "");
  }

  function render() {
    $("#settings-nav").innerHTML = SECTIONS.map(([id, label, ic]) => '<button type="button" data-section="' + id + '" aria-current="' + (id === section) + '">' + icon(ic) + "<span>" + label + "</span></button>").join("");
    $("#panel").innerHTML = "<h3>" + SECTIONS.find((s) => s[0] === section)[1] + "</h3>" + PANELS[section]();
    $("#save-bar").hidden = section === "session";
    state();
  }

  const form = $("#settings-form");
  $("#settings-nav").addEventListener("click", (e) => {
    const b = e.target.closest("[data-section]");
    if (!b) return;
    section = b.dataset.section;
    history.replaceState(null, "", "#" + section);
    render();
  });

  form.addEventListener("input", (e) => {
    const el = e.target;
    if (!el.name) return;
    if (el.name === "types") draft.types = $$('input[name="types"]:checked', form).map((c) => c.value);
    else if (el.type === "checkbox") draft[el.name] = el.checked;
    else draft[el.name] = el.name === "maxSizeMB" || el.name === "avatar" ? Number(el.value) : el.value;
    if (el.name === "accent" || el.name === "density") AS.applyAppearance(draft);
    state();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const errors = {};
    if (draft.name.trim().length < 2) errors.name = "Display name must be at least 2 characters.";
    if (draft.device.trim().length < 2) errors.device = "Device name must be at least 2 characters.";
    if (!draft.types.length) errors.types = "Allow at least one file type.";
    const bad = Object.keys(errors)[0];
    if (bad) {
      section = bad === "types" ? "files" : "profile";
      render();
      Object.keys(errors).forEach((k) => { const el = $('[data-error="' + k + '"]', form); if (el) { el.textContent = errors[k]; el.hidden = false; } });
      return state("Fix the highlighted fields.", "failed");
    }
    draft.name = draft.name.trim();
    draft.device = draft.device.trim();
    const settings = {};
    Object.keys(AS.defaultSettings).forEach((k) => { settings[k] = draft[k]; });
    const profile = { name: draft.name, device: draft.device, type: draft.type, avatar: draft.avatar };
    const ok = AS.store.set("settings", settings) && AS.store.set("profile", profile);
    if (!ok) return state("Couldn't save. Browser storage is blocked.", "failed");
    AS.register(profile).catch((err) => AS.toast("Saved here, but the host wasn't updated: " + err.message, "warning"));
    saved = JSON.parse(JSON.stringify(draft));
    state("Saved on this device", "saved");
    $(".side-user strong").textContent = draft.name;
    $(".side-user .truncate:not(strong)").textContent = draft.device;
    $$(".side-user > .avatar, .topbar a .avatar").forEach((a) => { a.outerHTML = AS.avatarArt(draft.avatar); });
    AS.toast("Settings saved on this device.", "success");
  });

  $("#discard").addEventListener("click", () => {
    draft = JSON.parse(JSON.stringify(saved));
    AS.applyAppearance(saved);
    render();
  });

  form.addEventListener("click", (e) => {
    if (e.target.id !== "end-session") return;
    AS.modal({
      title: "End this session?",
      body: "<p>Every connected guest will be disconnected. Messages and files stay stored on this computer.</p>",
      actions: [
        { label: "Cancel", kind: "secondary" },
        { label: "End session", kind: "danger", onClick: () => { AS.api.post("/api/session/end").then(() => AS.toast("All guests were disconnected.", "success")).catch((err) => AS.toast(err.message, "error")); } }
      ]
    });
  });

  window.addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
  AS.api.get("/api/stats").then((v) => { session = v; }).catch(() => {}).then(render);
});
