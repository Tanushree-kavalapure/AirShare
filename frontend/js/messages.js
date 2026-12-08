/* Messaging UI. Outgoing messages stay on this page and are marked as not delivered.
   Later: emit them through Flask-SocketIO and update status from acknowledgements. */
(function (AS) {
  const { $, $$, esc, icon, mock } = AS;
  const chat = $("#chat"), list = $("#convo-list"), box = $("#messages"), text = $("#text");
  const convos = mock.conversations;
  let filter = "all", query = "", active = null, file = null;

  const wanted = new URLSearchParams(location.search).get("c");
  const avatar = (c, cls) => (c.type === "group" ? '<span class="avatar ' + (cls || "") + '" style="--tone:var(--primary-text)">' + icon("users") + "</span>" : AS.initials(c.name, cls));
  const last = (c) => c.messages[c.messages.length - 1];

  function renderList() {
    const shown = convos.filter((c) => (filter === "all" || c.type === filter) &&
      (c.name + " " + c.messages.map((m) => m.text).join(" ")).toLowerCase().includes(query));
    list.innerHTML = shown.length ? shown.map((c) => {
      const m = last(c);
      return '<li><button type="button" class="convo" data-id="' + c.id + '" aria-current="' + (c === active) + '">' + avatar(c) +
        '<span class="grow"><span class="row between"><strong class="truncate">' + esc(c.name) + "</strong><time>" + (m ? m.time : "") + "</time></span>" +
        '<span class="row between"><span class="truncate preview">' + (m ? esc((m.from === "me" ? "You: " : "") + (m.text || m.file)) : "No messages yet") + "</span>" +
        (c.unread ? '<span class="unread" aria-label="' + c.unread + ' unread">' + c.unread + "</span>" : "") + "</span></span></button></li>";
    }).join("") : '<li class="state">No conversations match.</li>';
  }

  function bubble(m) {
    const mine = m.from === "me";
    const status = !mine ? "" : m.local
      ? '<span class="not-sent" title="No server connected">' + icon("clock") + " Not delivered (demo)</span>"
      : '<span class="delivered" title="Delivered (sample)">' + icon("checkCheck") + "</span>";
    return '<div class="msg ' + (mine ? "out" : "in") + (m.local ? " new" : "") + '">' +
      (!mine && active.type === "group" ? '<span class="sender">' + esc(m.from) + "</span>" : "") +
      '<div class="bubble">' + (m.file ? '<span class="msg-file">' + icon(AS.fileKind(m.file).icon) + esc(m.file) + "</span>" : "") + (m.text ? "<p>" + esc(m.text) + "</p>" : "") + "</div>" +
      '<span class="meta"><time>' + m.time + "</time>" + status + "</span></div>";
  }

  function renderThread() {
    const group = active.type === "group";
    $("#thread-avatar").innerHTML = avatar(active);
    $("#thread-name").textContent = active.name;
    $("#thread-meta").textContent = group ? active.members.length + " participants" : "Private · " + active.device;
    $("#recipient").innerHTML = group
      ? icon("users") + "<span>Sending to everyone in <strong>" + esc(active.name) + "</strong></span>"
      : icon("shield") + "<span>Private message to <strong>" + esc(active.name) + "</strong> · " + esc(active.device) + "</span>";
    box.innerHTML = active.messages.length ? active.messages.map(bubble).join("") : '<div class="state"><h4>No messages yet</h4><p>Say hello to ' + esc(active.name) + ".</p></div>";
    box.scrollTop = box.scrollHeight;

    const shared = mock.files.filter((f) => (group ? f.with === "Everyone" && active.members.includes(f.by === "You" ? "You" : f.by) : f.by === active.name)).slice(0, 4);
    $("#details").innerHTML =
      '<h4 class="label">Participants (' + active.members.length + ")</h4><ul>" +
      active.members.map((n) => "<li>" + (n === "You" ? AS.avatarArt(AS.profile().avatar, "avatar-sm") : AS.initials(n, "avatar-sm")) + "<span>" + esc(n) + "</span></li>").join("") + "</ul>" +
      '<h4 class="label">Conversation</h4><p>' + (group ? "Group chat, visible to all participants." : "Private chat between you and " + esc(active.name) + ".") + "</p>" +
      '<h4 class="label">Shared files</h4>' + (shared.length ? "<ul>" + shared.map((f) => "<li>" + icon(AS.fileKind(f.name).icon) + '<span class="grow truncate">' + esc(f.name) + "</span><small>" + AS.formatSize(f.size) + "</small></li>").join("") + "</ul>" : "<p>No files yet.</p>") +
      '<h4 class="label">Session</h4><p>Host: ' + esc(mock.session.host) + "<br>Address: " + esc(mock.session.address) + "<br>Sample data, not a live session.</p>";
  }

  function open(id, showThread) {
    active = convos.find((c) => c.id === id) || convos[0];
    active.unread = 0;
    if (showThread) chat.classList.add("show-thread");
    file = null;
    $("#attachment").hidden = true;
    renderList();
    renderThread();
  }

  list.addEventListener("click", (e) => { const b = e.target.closest(".convo"); if (b) open(b.dataset.id, true); });
  $("#back").addEventListener("click", () => chat.classList.remove("show-thread", "show-details"));
  $("#info-toggle").addEventListener("click", () => {
    if (window.matchMedia("(min-width: 1200px)").matches) chat.classList.toggle("hide-details");
    else chat.classList.toggle("show-details");
  });
  $("#details-close").addEventListener("click", () => { chat.classList.remove("show-details"); chat.classList.add("hide-details"); });
  AS.tabs($("#convo-tabs"), (v) => { filter = v; renderList(); });
  $("#convo-search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); renderList(); });

  /* New message */
  $("#new-message").addEventListener("click", () => {
    const others = mock.devices.filter((d) => !d.host);
    const modal = AS.modal({
      title: "New message",
      body: '<p class="muted small">Choose who to message privately.</p><div class="pick-list">' +
        others.map((d) => '<button type="button" class="dropdown-item" data-user="' + esc(d.user) + '" data-device="' + esc(d.name) + '">' + AS.initials(d.user, "avatar-sm") + "<span><strong>" + esc(d.user) + '</strong><br><span class="muted">' + esc(d.name) + (d.online ? "" : " · offline") + "</span></span></button>").join("") + "</div>",
      actions: [{ label: "Cancel", kind: "secondary" }]
    });
    modal.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-user]");
      if (!b) return;
      let c = convos.find((x) => x.type === "private" && x.name === b.dataset.user);
      if (!c) {
        c = { id: "n" + convos.length, type: "private", name: b.dataset.user, device: b.dataset.device, members: ["You", b.dataset.user], unread: 0, messages: [] };
        convos.unshift(c);
      }
      modal.close();
      open(c.id, true);
      text.focus();
    });
  });

  /* Composer */
  const emojiMenu = $("#emoji-menu");
  emojiMenu.innerHTML = ["🙂", "😀", "👍", "🙌", "🎉", "🔥", "✅", "👀", "🙏", "❤️", "📎", "🚀"].map((x) => '<button type="button">' + x + "</button>").join("");
  const setEmoji = AS.dropdown($("#emoji"), emojiMenu);
  emojiMenu.addEventListener("click", (e) => {
    if (e.target.tagName !== "BUTTON") return;
    text.setRangeText(e.target.textContent, text.selectionStart, text.selectionEnd, "end");
    setEmoji(false);
    text.focus();
  });

  const attachment = $("#attachment"), attachInput = $("#attach-input");
  $("#attach").addEventListener("click", () => attachInput.click());
  attachInput.addEventListener("change", () => {
    const f = attachInput.files[0];
    attachInput.value = "";
    if (!f) return;
    const max = AS.settings().maxSizeMB;
    if (!AS.fileKind(f.name).category) return AS.toast(f.name + ": this file type isn't supported.", "error");
    if (f.size > max * 1048576) return AS.toast(f.name + " is larger than the " + max + " MB limit.", "error");
    file = f;
    attachment.innerHTML = icon(AS.fileKind(f.name).icon) + '<span class="truncate">' + esc(f.name) + " · " + AS.formatSize(f.size) + '</span><button type="button" class="icon-btn" aria-label="Remove attachment">' + icon("x") + "</button>";
    attachment.hidden = false;
  });
  attachment.addEventListener("click", (e) => { if (e.target.closest("button")) { file = null; attachment.hidden = true; } });

  $("#composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const value = text.value.trim();
    if (!value && !file) return;
    active.messages.push({ from: "me", text: value, file: file ? file.name : null, time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), local: true });
    text.value = "";
    file = null;
    attachment.hidden = true;
    renderThread();
    renderList();
  });

  open(wanted || convos[0].id, !!wanted);
})(window.AirShare);
