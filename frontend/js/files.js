/* File sharing: real uploads with progress, real downloads. */
AirShare.whenReady(function () {
  const AS = AirShare;
  const { $, esc, icon } = AS;
  const settings = AS.settings();
  const maxMB = Math.min(settings.maxSizeMB, AS.net.max_upload_mb);
  const input = $("#file-input"), zone = $("#dropzone"), queueEl = $("#queue"), errors = $("#upload-errors"), recipient = $("#recipient");
  const queue = [];
  let files = [], filter = "all", query = "", nextId = 1;

  $("#drop-hint").textContent = "PDF, DOCX, TXT, PPTX, XLSX, CSV, JPG, PNG, GIF, MP4, MOV, ZIP · up to " + maxMB + " MB each";

  function loadRecipients() {
    const chosen = recipient.value;
    return AS.api.get("/api/devices").then((devices) => {
      recipient.innerHTML = '<option value="everyone">Everyone</option>' +
        devices.filter((d) => d.id !== AS.deviceId()).map((d) => '<option value="' + d.id + '">' + esc(d.user) + " · " + esc(d.name) + (d.online ? "" : " (offline)") + "</option>").join("");
      if (chosen) recipient.value = chosen;
    });
  }

  /* Upload queue */
  function problem(f) {
    const kind = AS.fileKind(f.name);
    if (!kind.category) return "this file type isn't supported.";
    if (!settings.types.includes(kind.category)) return kind.category.toLowerCase() + " are turned off in Settings.";
    if (f.size === 0) return "the file is empty.";
    if (f.size > maxMB * 1048576) return "it is " + AS.formatSize(f.size) + ", over the " + maxMB + " MB limit.";
    return null;
  }

  const statusText = (q) => q.error ? "Failed" : q.done ? "Sent" : q.progress + "%";
  function renderQueue() {
    queueEl.innerHTML = queue.length ? queue.map((q) =>
      '<li class="queue-row" data-id="' + q.id + '">' + AS.fileCell(q.name) +
      '<span class="queue-meta">' + AS.formatSize(q.size) + " · to " + esc(q.toLabel) + (q.error ? ' · <span style="color:var(--error)">' + esc(q.error) + "</span>" : "") + "</span>" +
      '<div class="progress" role="progressbar" aria-label="' + esc(q.name) + ' progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + q.progress + '"><span style="width:' + q.progress + '%"></span></div>' +
      '<span class="queue-status">' + statusText(q) + "</span>" +
      '<button type="button" class="icon-btn" data-cancel aria-label="' + (q.done || q.error ? "Remove " : "Cancel ") + esc(q.name) + '">' + icon("x") + "</button></li>").join("")
      : '<li class="state">No uploads in progress. Add files above.</li>';
  }

  function send(file) {
    const q = { id: nextId++, name: file.name, size: file.size, toLabel: recipient.selectedOptions[0].textContent, progress: 0, done: false, error: null };
    const form = new FormData();
    form.append("file", file);
    form.append("to", recipient.value);
    const job = AS.api.upload("/api/files", form, (pct) => {
      q.progress = pct;
      const row = $('[data-id="' + q.id + '"]', queueEl);
      if (row) { $(".progress span", row).style.width = pct + "%"; $(".progress", row).setAttribute("aria-valuenow", pct); $(".queue-status", row).textContent = statusText(q); }
    });
    q.abort = job.abort;
    queue.unshift(q);
    job.promise.then(() => {
      q.done = true; q.progress = 100;
      if (settings.notifyUploads) AS.toast(q.name + " was sent.", "success");
      loadFiles();
    }).catch((e) => { if (e.message !== "cancelled") { q.error = e.message; AS.toast(q.name + ": " + e.message, "error"); } })
      .finally(renderQueue);
  }

  function add(list) {
    const rejected = [];
    Array.from(list).forEach((f) => { const why = problem(f); why ? rejected.push(f.name + ": " + why) : send(f); });
    errors.innerHTML = rejected.map((r) => "<li>" + icon("alert") + "<span>" + esc(r) + "</span></li>").join("");
    renderQueue();
  }

  queueEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cancel]");
    if (!b) return;
    const i = queue.findIndex((q) => q.id === Number(b.closest("[data-id]").dataset.id));
    if (!queue[i].done && !queue[i].error) queue[i].abort();
    queue.splice(i, 1);
    renderQueue();
  });

  $("#upload-btn").addEventListener("click", () => input.click());
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  input.addEventListener("change", () => { add(input.files); input.value = ""; });
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
  ["dragover", "drop"].forEach((t) => window.addEventListener(t, (e) => { if (hasFiles(e)) e.preventDefault(); }));
  ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { if (hasFiles(e)) { e.preventDefault(); zone.classList.add("over"); } }));
  zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("over"); });
  zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("over"); if (hasFiles(e)) add(e.dataTransfer.files); });

  /* Shared files table */
  function renderTable() {
    const shown = files.filter((f) => (filter === "all" || AS.fileKind(f.name).category === filter) &&
      (f.name + " " + f.by + " " + f.to).toLowerCase().includes(query));
    $("#rows").innerHTML = shown.map((f) => {
      const mine = f.by_id === AS.deviceId();
      return "<tr><td>" + AS.fileCell(f.name) + '</td><td data-label="Shared by">' + (mine ? "You" : esc(f.by)) + '</td><td data-label="Shared with">' + (f.to_id === AS.deviceId() ? "You" : esc(f.to)) +
        '</td><td data-label="Size">' + AS.formatSize(f.size) + '</td><td data-label="Date">' + AS.dayTime(f.date) + '</td><td data-label="Status"><span class="badge ' + (f.available ? "badge-success" : "badge-error") + '">' + (f.available ? "Available" : "Missing") + "</span></td>" +
        '<td class="actions"><button class="icon-btn" data-act="download" data-id="' + f.id + '" aria-label="Download ' + esc(f.name) + '"' + (f.available ? "" : " disabled") + ">" + icon("download") + "</button>" +
        (mine || AS.me.host ? '<button class="icon-btn" data-act="remove" data-id="' + f.id + '" data-name="' + esc(f.name) + '" aria-label="Remove ' + esc(f.name) + '">' + icon("trash") + "</button>" : "") + "</td></tr>";
    }).join("");
    $("#empty").hidden = shown.length > 0;
    $("#empty h4").textContent = files.length ? "No files found" : "No files shared yet";
    $("#empty p").textContent = files.length ? "Try a different filter or search term." : "Upload a file above to share it with this network.";
    $(".stack-table").hidden = shown.length === 0;
  }

  const loadFiles = () => AS.api.get("/api/files").then((list) => { files = list; renderTable(); }).catch((e) => AS.toast(e.message, "error"));

  $("#rows").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "download") { location.href = AS.api.url("/api/files/" + b.dataset.id + "/download"); return; }
    AS.modal({
      title: "Remove file?",
      body: "<p>Delete <strong>" + esc(b.dataset.name) + "</strong> from this host? Nobody will be able to download it afterwards.</p>",
      actions: [
        { label: "Cancel", kind: "secondary" },
        { label: "Remove", kind: "danger", onClick: () => { AS.api.del("/api/files/" + b.dataset.id).then(() => AS.toast("File removed.")).catch((err) => AS.toast(err.message, "error")); } }
      ]
    });
  });

  AS.tabs($("#filters"), (v) => { filter = v; renderTable(); });
  const search = $("#file-search");
  search.addEventListener("input", () => { query = search.value.trim().toLowerCase(); renderTable(); });
  search.value = new URLSearchParams(location.search).get("q") || "";
  query = search.value.toLowerCase();

  AS.on("file_shared", loadFiles);
  AS.on("devices_changed", loadRecipients);
  renderQueue();
  loadRecipients().then(loadFiles);
});
