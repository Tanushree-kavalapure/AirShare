/* File sharing UI. Progress is simulated; selected files are never read or sent.
   Later: replace simulate() with an upload request that reports real progress. */
(function (AS) {
  const { $, $$, esc, icon, mock } = AS;
  const settings = AS.settings();
  const input = $("#file-input"), zone = $("#dropzone"), queueEl = $("#queue"), errors = $("#upload-errors");
  const queue = [];
  let files = mock.files.slice(), filter = "all", query = "", nextId = 1;

  $("#recipient").innerHTML = "<option>Everyone</option>" + mock.devices.filter((d) => !d.host && d.online).map((d) => "<option>" + esc(d.name) + "</option>").join("");
  $("#drop-hint").textContent = "PDF, DOCX, TXT, PPTX, XLSX, CSV, JPG, PNG, GIF, MP4, MOV, ZIP · up to " + settings.maxSizeMB + " MB each";

  /* Queue */
  function problem(f) {
    const kind = AS.fileKind(f.name);
    if (!kind.category) return "this file type isn't supported.";
    if (!settings.types.includes(kind.category)) return kind.category.toLowerCase() + " are turned off in Settings.";
    if (f.size === 0) return "the file is empty.";
    if (f.size > settings.maxSizeMB * 1048576) return "it is " + AS.formatSize(f.size) + ", over the " + settings.maxSizeMB + " MB limit.";
    return null;
  }

  function renderQueue() {
    queueEl.innerHTML = queue.length ? queue.map((q) =>
      '<li class="queue-row" data-id="' + q.id + '">' + AS.fileCell(q.name) +
      '<span class="queue-meta">' + AS.formatSize(q.size) + " · to " + esc(q.to) + "</span>" +
      '<div class="progress" role="progressbar" aria-label="' + esc(q.name) + ' progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + q.progress + '"><span style="width:' + q.progress + '%"></span></div>' +
      '<span class="queue-status">' + statusText(q) + "</span>" +
      '<button type="button" class="icon-btn" data-cancel aria-label="' + (q.progress < 100 ? "Cancel " : "Remove ") + esc(q.name) + '">' + icon("x") + "</button></li>").join("")
      : '<li class="state">No uploads in progress. Add files above.</li>';
  }
  const statusText = (q) => (q.progress < 100 ? q.progress + "%" : "Simulation complete");

  function simulate(q) {
    q.timer = setInterval(() => {
      q.progress = Math.min(100, q.progress + 4 + Math.floor(Math.random() * 8));
      const row = $('[data-id="' + q.id + '"]', queueEl);
      if (row) {
        $(".progress span", row).style.width = q.progress + "%";
        $(".progress", row).setAttribute("aria-valuenow", q.progress);
        $(".queue-status", row).textContent = statusText(q);
      }
      if (q.progress === 100) {
        clearInterval(q.timer);
        if (row) $("[data-cancel]", row).setAttribute("aria-label", "Remove " + q.name);
        if (settings.notifyUploads) AS.toast(q.name + ": upload simulation finished. It was not sent.", "success");
      }
    }, 250);
  }

  function add(list) {
    const rejected = [];
    Array.from(list).forEach((f) => {
      const why = problem(f);
      if (why) { rejected.push(f.name + ": " + why); return; }
      const q = { id: nextId++, name: f.name, size: f.size, to: $("#recipient").value, progress: 0 };
      queue.unshift(q);
      simulate(q);
    });
    errors.innerHTML = rejected.map((r) => "<li>" + icon("alert") + "<span>" + esc(r) + "</span></li>").join("");
    renderQueue();
  }

  queueEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cancel]");
    if (!b) return;
    const id = Number(b.closest("[data-id]").dataset.id);
    const i = queue.findIndex((q) => q.id === id);
    clearInterval(queue[i].timer);
    queue.splice(i, 1);
    renderQueue();
  });

  $("#upload-btn").addEventListener("click", () => input.click());
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  input.addEventListener("change", () => { add(input.files); input.value = ""; });
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
  /* Stop the browser opening a file dropped outside the zone */
  ["dragover", "drop"].forEach((t) => window.addEventListener(t, (e) => { if (hasFiles(e)) e.preventDefault(); }));
  ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { if (hasFiles(e)) { e.preventDefault(); zone.classList.add("over"); } }));
  zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("over"); });
  zone.addEventListener("drop", (e) => { e.preventDefault(); zone.classList.remove("over"); if (hasFiles(e)) add(e.dataTransfer.files); });

  /* Shared files table */
  const TONES = { Available: "success", Delivered: "info", Expired: "" };
  function renderTable() {
    const shown = files.filter((f) => (filter === "all" || AS.fileKind(f.name).category === filter) &&
      (f.name + " " + f.by + " " + f.with).toLowerCase().includes(query));
    $("#rows").innerHTML = shown.map((f) => {
      const gone = f.status === "Expired";
      return "<tr><td>" + AS.fileCell(f.name) + '</td><td data-label="Shared by">' + esc(f.by) + '</td><td data-label="Shared with">' + esc(f.with) +
        '</td><td data-label="Size">' + AS.formatSize(f.size) + '</td><td data-label="Date">' + f.date + '</td><td data-label="Status"><span class="badge badge-' + TONES[f.status] + '">' + f.status + "</span></td>" +
        '<td class="actions"><button class="icon-btn" data-act="download" data-name="' + esc(f.name) + '" aria-label="Download ' + esc(f.name) + '"' + (gone ? " disabled" : "") + ">" + icon("download") + "</button>" +
        '<button class="icon-btn" data-act="remove" data-name="' + esc(f.name) + '" aria-label="Remove ' + esc(f.name) + '">' + icon("trash") + "</button></td></tr>";
    }).join("");
    $("#empty").hidden = shown.length > 0;
    $(".stack-table").hidden = shown.length === 0;
  }

  $("#rows").addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const name = b.dataset.name;
    if (b.dataset.act === "download") return AS.toast("Downloading needs the AirShare server. " + name + " is a sample entry.", "warning");
    AS.modal({
      title: "Remove file?",
      body: "<p>Remove <strong>" + esc(name) + "</strong> from this demo list?</p>",
      actions: [
        { label: "Cancel", kind: "secondary" },
        { label: "Remove", kind: "danger", onClick: () => { files = files.filter((f) => f.name !== name); renderTable(); AS.toast("Removed from the demo list."); } }
      ]
    });
  });

  AS.tabs($("#filters"), (v) => { filter = v; renderTable(); });
  const search = $("#file-search");
  search.addEventListener("input", () => { query = search.value.trim().toLowerCase(); renderTable(); });
  search.value = new URLSearchParams(location.search).get("q") || "";
  query = search.value.toLowerCase();

  renderQueue();
  renderTable();
})(window.AirShare);
