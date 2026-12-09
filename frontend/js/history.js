AirShare.whenReady(function () {
  const AS = AirShare;
  const { $, esc, icon } = AS;
  let all = [], filter = "all", query = "";

  function renderStats() {
    const good = all.filter((t) => t.ok);
    $("#stats").innerHTML = [
      ["Total Transfers", all.length, "activity", "Files you sent or received"],
      ["Successful Transfers", good.length, "checkCircle", all.length ? Math.round((good.length / all.length) * 100) + "% success rate" : "No transfers yet"],
      ["Failed Transfers", all.length - good.length, "alert", "Reasons listed below"],
      ["Total Data Shared", AS.formatSize(good.reduce((n, t) => n + t.size, 0)), "folderUp", "Successful transfers only"]
    ].map(([label, value, ic, note]) =>
      '<div class="card stat"><div class="stat-top"><span class="label">' + label + "</span>" + icon(ic) + '</div><span class="stat-value">' + value + "</span><small>" + note + "</small></div>").join("");
  }

  function render() {
    const shown = all.filter((t) =>
      (filter === "all" || (filter === "ok" && t.ok) || (filter === "failed" && !t.ok) || t.direction === filter) &&
      (t.file + " " + t.device).toLowerCase().includes(query));
    $("#rows").innerHTML = shown.map((t) =>
      "<tr" + (t.ok ? "" : ' class="failed"') + "><td>" + AS.fileCell(t.file) + "</td>" +
      '<td data-label="Direction"><span class="direction ' + t.direction.toLowerCase() + '">' + icon(t.direction === "Sent" ? "arrowUp" : "arrowDown") + t.direction + "</span></td>" +
      '<td data-label="Device">' + esc(t.device) + '</td><td data-label="Size">' + AS.formatSize(t.size) + '</td><td data-label="Date">' + AS.dayTime(t.date) + "</td>" +
      '<td data-label="Status"><div><span class="badge badge-' + (t.ok ? "success" : "error") + '">' + (t.ok ? "Successful" : "Failed") + "</span>" + (t.reason ? '<small class="reason">' + esc(t.reason) + "</small>" : "") + "</div></td></tr>").join("");
    $("#table").hidden = !shown.length;
    $("#empty").hidden = shown.length > 0;
    $("#empty").innerHTML = '<span class="icon-tile">' + icon("history") + "</span><h4>" + (all.length ? "No transfers match" : "No transfers yet") + "</h4><p>" +
      (all.length ? "Try another filter or search term." : "Files you send or receive will be listed here.") + "</p>";
  }

  function load() {
    $("#loading").hidden = false; $("#table").hidden = true; $("#empty").hidden = true;
    return AS.api.get("/api/history").then((list) => { all = list; $("#loading").hidden = true; renderStats(); render(); }).catch((e) => {
      $("#loading").hidden = true;
      $("#empty").hidden = false;
      $("#empty").className = "state state-error";
      $("#empty").innerHTML = '<span class="icon-tile">' + icon("alert") + "</span><h4>Couldn't load history</h4><p>" + esc(e.message) + '</p><button class="btn btn-secondary btn-sm" type="button" id="retry">Try again</button>';
      $("#retry").addEventListener("click", () => { $("#empty").className = "state"; load(); });
    });
  }

  AS.tabs($("#filters"), (v) => { filter = v; render(); });
  $("#search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); render(); });
  AS.on("file_shared", () => { if (!$("#loading").hidden) return; AS.api.get("/api/history").then((l) => { all = l; renderStats(); render(); }).catch(() => {}); });
  load();
});
