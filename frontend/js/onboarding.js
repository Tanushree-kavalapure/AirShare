/* Setup flow: mode selection, profile form, host/join page. */
(function (AS) {
  const { $, $$, esc } = AS;

  const modeForm = $("#mode-form");
  if (modeForm) {
    const button = $("#continue");
    const saved = AS.store.get("mode", null);
    if (saved) $('input[value="' + (saved === "join" ? "join" : "host") + '"]').checked = true;
    const sync = () => { button.disabled = !$('input[name="mode"]:checked'); };
    modeForm.addEventListener("change", sync);
    modeForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const picked = $('input[name="mode"]:checked');
      if (!picked) return;
      AS.store.set("mode", picked.value);
      location.href = "profile.html";
    });
    sync();
  }

  const profileForm = $("#profile-form");
  if (profileForm) {
    const saved = AS.store.get("profile", null);
    const picker = $("#avatar-picker");
    picker.innerHTML = Array.from({ length: AS.avatarCount }, (_, i) =>
      '<label><input type="radio" name="avatar" value="' + i + '"' + (i === (saved ? saved.avatar : 0) ? " checked" : "") + ' aria-label="Avatar ' + (i + 1) + '">' + AS.avatarArt(i, "avatar-lg") + "</label>").join("");
    if (saved) ["name", "device", "type"].forEach((k) => { profileForm.elements[k].value = saved[k]; });

    const rules = { name: ["Display name", 2, 24], device: ["Device name", 2, 32] };
    const check = (key) => {
      const [label, min, max] = rules[key];
      const input = profileForm.elements[key], value = input.value.trim();
      const message = !value ? label + " is required." : value.length < min || value.length > max ? label + " must be " + min + "–" + max + " characters." : "";
      const error = $("#" + key + "-error");
      error.textContent = message;
      error.hidden = !message;
      input.setAttribute("aria-invalid", !!message);
      return !message;
    };
    Object.keys(rules).forEach((key) => {
      profileForm.elements[key].addEventListener("input", () => { if (!$("#" + key + "-error").hidden) check(key); });
    });
    profileForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const bad = Object.keys(rules).filter((k) => !check(k));
      if (bad.length) { profileForm.elements[bad[0]].focus(); return; }
      AS.store.set("profile", {
        name: profileForm.elements.name.value.trim(),
        device: profileForm.elements.device.value.trim(),
        type: profileForm.elements.type.value,
        avatar: Number($('input[name="avatar"]:checked').value)
      });
      location.href = "connect.html";
    });
  }

  const startHost = $("#start-host");
  if (startHost) {
    const mode = AS.store.get("mode", "host");
    $('[data-panel="' + (mode === "join" ? "join" : "host") + '"]').classList.add("preferred");
    $("#host-device").textContent = AS.profile().device;
    $("#host-address").textContent = "Shown after hosting starts";
    $('.flow-footer a').textContent = "Open dashboard";
    $('.flow-footer a').addEventListener("click", () => { try { sessionStorage.removeItem("airshare.kicked"); } catch (e) { /* ignore */ } });
    try { sessionStorage.removeItem("airshare.kicked"); } catch (e) { /* ignore */ }

    /* The Flask server is already running; this shows the address other devices should use. */
    startHost.addEventListener("click", async () => {
      startHost.disabled = true;
      try {
        const net = await AS.api.get("/api/network-info");
        AS.net = net;
        const slot = $("#host-qr");
        const ok = AS.renderQr(slot, net);
        slot.classList.toggle("filled", ok);
        $("#host-status").innerHTML = ok ? '<span class="badge badge-success">Hosting</span>' : '<span class="badge badge-error">No network</span>';
        $("#host-address").textContent = ok ? net.url : "No local network found";
        $("#host-address").classList.toggle("muted", !ok);
        const note = $("#host-note");
        note.hidden = false;
        $("span", note).textContent = ok ? "Other devices on the same Wi-Fi or hotspot can scan this code or type the address. Keep this computer running AirShare." : "Connect to Wi-Fi or start a hotspot, then restart AirShare so other devices can reach it.";
        startHost.innerHTML = AS.icon("refresh") + " Refresh address";
      } catch (e) {
        AS.toast("Can't reach the AirShare server. Start it with python app.py.", "error");
      }
      startHost.disabled = false;
    });
  }
})(window.AirShare);
