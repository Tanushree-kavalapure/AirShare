/* Messaging: group and private chat over Socket.IO. History comes from the server. */
AirShare.whenReady(function () {
  const AS = AirShare;
  const { $, $$, esc, icon } = AS;
  const me = AS.deviceId();
  const chat = $("#chat"), list = $("#convo-list"), box = $("#messages"), text = $("#text");
  let convos = [], files = [], filter = "all", query = "", active = null, pending = null;
  const thread = {};  // conversation id -> messages
  const unread = {};  // conversation id -> count (this visit)

  const wanted = new URLSearchParams(location.search).get("c");
  const avatar = (c, cls) => (c.type === "group" ? '<span class="avatar ' + (cls || "") + '" style="--tone:var(--primary-text)">' + icon("users") + "</span>" : AS.initials(c.name, cls));
  const convoOf = (m) => (m.kind === "group" ? "group" : m.from_id === me ? m.to_id : m.from_id);

  function renderList() {
    const shown = convos.filter((c) => (filter === "all" || c.type === filter) &&
      (c.name + " " + (c.last ? c.last.text : "")).toLowerCase().includes(query));
    list.innerHTML = shown.length ? shown.map((c) => {
      const m = c.last, n = unread[c.id] || 0;
      return '<li><button type="button" class="convo" data-id="' + c.id + '" aria-current="' + (active && c.id === active.id) + '">' + avatar(c) +
        '<span class="grow"><span class="row between"><strong class="truncate">' + esc(c.name) + "</strong><time>" + (m ? AS.clock(m.time) : "") + "</time></span>" +
        '<span class="row between"><span class="truncate preview">' + (m ? esc((m.from_id === me ? "You: " : "") + (m.text || (m.file ? m.file.name : ""))) : "No messages yet") + "</span>" +
        (n ? '<span class="unread" aria-label="' + n + ' unread">' + n + "</span>" : "") + "</span></span></button></li>";
    }).join("") : '<li class="state">No conversations match.</li>';
  }

  function bubble(m) {
    const mine = m.from_id === me;
    let status = "";
    if (mine) {
      status = m.state === "sending" ? '<span class="not-sent">' + icon("clock") + " Sending…</span>"
        : m.state === "failed" ? '<span class="not-sent">' + icon("alert") + " Not sent</span>"
        : m.delivered ? '<span class="delivered" title="Delivered">' + icon("checkCheck") + "</span>"
        : '<span title="Sent">' + icon("check") + "</span>";
    }
    const file = m.file ? (m.file.available
      ? '<a class="msg-file" href="' + esc(AS.api.url("/api/files/" + m.file.id + "/download")) + '">' + icon(AS.fileKind(m.file.name).icon) + esc(m.file.name) + " · " + AS.formatSize(m.file.size) + "</a>"
      : '<span class="msg-file">' + icon("file") + esc(m.file.name) + " (removed)</span>") : "";
    return '<div class="msg ' + (mine ? "out" : "in") + (m.fresh ? " new" : "") + '">' +
      (!mine && active.type === "group" ? '<span class="sender">' + esc(m.from_name) + "</span>" : "") +
      '<div class="bubble">' + file + (m.text ? "<p>" + esc(m.text) + "</p>" : "") + "</div>" +
      '<span class="meta"><time>' + AS.clock(m.time) + "</time>" + status + "</span></div>";
  }

  function renderMessages() {
    const msgs = thread[active.id] || [];
    box.innerHTML = msgs.length ? msgs.map(bubble).join("") : '<div class="state"><h4>No messages yet</h4><p>Say hello to ' + esc(active.name) + ".</p></div>";
    box.scrollTop = box.scrollHeight;
  }

  function renderHeader() {
    const group = active.type === "group";
    $("#thread-avatar").innerHTML = avatar(active);
    $("#thread-name").textContent = active.name;
    $("#thread-meta").textContent = group ? active.members.length + " participants" : "Private · " + active.device + (active.online ? " · online" : " · offline");
    $("#recipient").innerHTML = group
      ? icon("users") + "<span>Sending to everyone in <strong>" + esc(active.name) + "</strong></span>"
      : icon("shield") + "<span>Private message to <strong>" + esc(active.name) + "</strong> · " + esc(active.device) + "</span>";
  }

  function renderDetails() {
    const group = active.type === "group";
    const shared = files.filter((f) => group ? !f.to_id : (f.by_id === active.id && f.to_id === me) || (f.by_id === me && f.to_id === active.id)).slice(0, 4);
    $("#details").innerHTML =
      '<h4 class="label">Participants (' + active.members.length + ")</h4><ul>" +
      active.members.map((p) => "<li>" + AS.initials(p.id === me ? "You" : p.user, "avatar-sm") + "<span>" + esc(p.id === me ? "You" : p.user) + "</span></li>").join("") + "</ul>" +
      '<h4 class="label">Conversation</h4><p>' + (group ? "Group chat, visible to everyone in the session." : "Private chat between you and " + esc(active.name) + ".") + "</p>" +
      '<h4 class="label">Shared files</h4>' + (shared.length ? "<ul>" + shared.map((f) => "<li>" + icon(AS.fileKind(f.name).icon) + '<span class="grow truncate">' + esc(f.name) + "</span><small>" + AS.formatSize(f.size) + "</small></li>").join("") + "</ul>" : "<p>No files yet.</p>") +
      '<h4 class="label">Session</h4><p>Host: ' + esc(AS.net.hostname) + "<br>Address: " + esc(AS.net.no_network ? "No network" : AS.net.url) + "</p>";
  }

  async function open(id, showThread) {
    active = convos.find((c) => c.id === id) || convos[0];
    unread[active.id] = 0;
    if (showThread) chat.classList.add("show-thread");
    pending = null;
    $("#attachment").hidden = true;
    renderList(); renderHeader(); renderDetails();
    if (!thread[active.id]) {
      box.innerHTML = '<div class="state"><span class="spinner"></span></div>';
      try { thread[active.id] = await AS.api.get("/api/messages?with=" + active.id); } catch (e) { AS.toast(e.message, "error"); thread[active.id] = []; }
    }
    if (active.id === id || !id) renderMessages();
  }

  async function loadConversations(keepOpen) {
    const fresh = await AS.api.get("/api/conversations");
    fresh.sort((a, b) => (a.id === "group" ? -1 : b.id === "group" ? 1 : (b.last ? b.last.time : "").localeCompare(a.last ? a.last.time : "")));
    convos = fresh;
    if (keepOpen && active) active = convos.find((c) => c.id === active.id) || convos[0];
    files = await AS.api.get("/api/files").catch(() => files);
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

  /* New message: pick a device for a private chat */
  $("#new-message").addEventListener("click", () => {
    const others = convos.filter((c) => c.type === "private");
    const modal = AS.modal({
      title: "New message",
      body: others.length
        ? '<p class="muted small">Choose who to message privately.</p><div class="pick-list">' + others.map((c) =>
          '<button type="button" class="dropdown-item" data-id="' + c.id + '">' + AS.initials(c.name, "avatar-sm") + "<span><strong>" + esc(c.name) + '</strong><br><span class="muted">' + esc(c.device) + (c.online ? "" : " · offline") + "</span></span></button>").join("") + "</div>"
        : '<p class="muted">No other devices have joined yet. Share your QR code or address first.</p>',
      actions: [{ label: "Cancel", kind: "secondary" }]
    });
    modal.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]");
      if (!b) return;
      modal.close();
      open(b.dataset.id, true).then(() => text.focus());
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
  const maxMB = Math.min(AS.settings().maxSizeMB, AS.net.max_upload_mb);
  $("#attach").addEventListener("click", () => attachInput.click());
  attachInput.addEventListener("change", () => {
    const f = attachInput.files[0];
    attachInput.value = "";
    if (!f) return;
    if (!AS.fileKind(f.name).category) return AS.toast(f.name + ": this file type isn't supported.", "error");
    if (f.size === 0) return AS.toast(f.name + " is empty.", "error");
    if (f.size > maxMB * 1048576) return AS.toast(f.name + " is larger than the " + maxMB + " MB limit.", "error");
    pending = f;
    attachment.innerHTML = icon(AS.fileKind(f.name).icon) + '<span class="truncate">' + esc(f.name) + " · " + AS.formatSize(f.size) + '</span><button type="button" class="icon-btn" aria-label="Remove attachment">' + icon("x") + "</button>";
    attachment.hidden = false;
  });
  attachment.addEventListener("click", (e) => { if (e.target.closest("button")) { pending = null; attachment.hidden = true; } });

  function addMessage(m, fromSocket) {
    const id = convoOf(m);
    if (thread[id]) {
      if (thread[id].some((x) => x.id === m.id)) return;           // already shown (ack arrived first)
      m.fresh = true;
      thread[id].push(m);
    }
    const c = convos.find((x) => x.id === id);
    if (c) c.last = m;
    if (fromSocket && m.from_id !== me && !(active && active.id === id)) unread[id] = (unread[id] || 0) + 1;
    if (active && active.id === id) { renderMessages(); }
    renderList();
  }

  $("#composer").addEventListener("submit", async (e) => {
    e.preventDefault();
    const value = text.value.trim();
    const file = pending;
    if (!value && !file) return;
    const target = active;
    const to = target.type === "group" ? "everyone" : target.id;
    text.value = ""; pending = null; attachment.hidden = true;

    if (file) {
      const form = new FormData();
      form.append("file", file); form.append("to", to); form.append("as_message", "1");
      AS.toast("Sending " + file.name + "…");
      AS.api.upload("/api/files", form).promise.catch((err) => AS.toast(err.message, "error"));
    }
    if (value) {
      const draft = { id: "tmp" + Date.now(), kind: target.type, from_id: me, from_name: "You", to_id: target.type === "group" ? null : target.id, text: value, file: null, time: new Date().toISOString(), state: "sending", fresh: true };
      thread[target.id].push(draft);
      if (active.id === target.id) renderMessages();
      AS.socket.timeout(8000).emit("send_message", { kind: target.type, to: target.id, text: value }, (err, res) => {
        const msgs = thread[target.id];
        const i = msgs.indexOf(draft);
        if (err || !res || !res.ok) {
          draft.state = "failed";
          AS.toast((res && res.error) || "The message wasn't sent. Check your connection.", "error");
        } else {
          const real = res.message;
          real.delivered = res.delivered;
          const socketCopy = msgs.findIndex((x) => x.id === real.id);
          if (socketCopy >= 0) msgs.splice(socketCopy, 1);          // the live copy arrived first
          msgs[msgs.indexOf(draft)] = real;
          const c = convos.find((x) => x.id === target.id);
          if (c) c.last = real;
        }
        if (active && active.id === target.id) renderMessages();
        renderList();
        void i;
      });
    }
  });

  /* Live events */
  AS.on("message", (m) => {
    if (m.from_id === me && m.file === null) return;                 // text we sent: the ack handles it
    addMessage(m, true);
  });
  AS.on("file_shared", () => AS.api.get("/api/files").then((f) => { files = f; if (active) renderDetails(); }).catch(() => {}));
  AS.on("devices_changed", () => loadConversations(true).then(() => { renderList(); if (active) { renderHeader(); renderDetails(); } }).catch(() => {}));

  loadConversations(false).then(() => {
    const start = wanted && convos.some((c) => c.id === wanted) ? wanted : "group";
    return open(start, !!wanted);
  }).catch((e) => AS.toast(e.message, "error"));
});
