(function (AS) {
  const { $, esc, icon, mock } = AS;
  const all = mock.history;
  const good = all.filter((t) => t.ok);
  let filter = "all", query = "";

  $("#stats").innerHTML = [
    ["Total Transfers", all.length, "activity", "This sample session"],
    ["Successful Transfers", good.length, "checkCircle", Math.round((good.length / all.length) * 100) + "% success rate"],
    ["Failed Transfers", all.length - good.length, "alert", "Reasons listed below"],
    ["Total Data Shared", AS.formatSize(good.reduce((n, t) => n + t.size, 0)), "folderUp", "Successful transfers only"]
  ].map(([label, value, ic, note]) =>
    '<div class="card stat"><div class="stat-top"><span class="label">' + label + "</span>" + icon(ic) + '</div><span class="stat-value">' + value + "</span><small>" + note + "</small></div>").join("");

  function render() {
    const shown = all.filter((t) =>
      (filter === "all" || (filter === "ok" && t.ok) || (filter === "failed" && !t.ok) || t.direction === filter) &&
      (t.file + " " + t.device).toLowerCase().includes(query));
    $("#rows").innerHTML = shown.map((t) =>
      "<tr" + (t.ok ? "" : ' class="failed"') + "><td>" + AS.fileCell(t.file) + "</td>" +
      '<td data-label="Direction"><span class="direction ' + t.direction.toLowerCase() + '">' + icon(t.direction === "Sent" ? "arrowUp" : "arrowDown") + t.direction + "</span></td>" +
      '<td data-label="Device">' + esc(t.device) + '</td><td data-label="Size">' + AS.formatSize(t.size) + '</td><td data-label="Date">' + t.date + "</td>" +
      '<td data-label="Status"><div><span class="badge badge-' + (t.ok ? "success" : "error") + '">' + (t.ok ? "Successful" : "Failed") + "</span>" + (t.reason ? '<small class="reason">' + esc(t.reason) + "</small>" : "") + "</div></td></tr>").join("");
    $("#table").hidden = !shown.length;
    $("#empty").hidden = shown.length > 0;
  }

  const ready = () => $("#loading").hidden;
  AS.tabs($("#filters"), (v) => { filter = v; if (ready()) render(); });
  $("#search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); if (ready()) render(); });

  /* Brief delay so the loading state is part of the UI the backend will drive. */
  setTimeout(() => { $("#loading").hidden = true; render(); }, 400);
})(window.AirShare);
