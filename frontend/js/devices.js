AirShare.whenReady(function () {
  const AS = AirShare;
  const { $, esc, icon } = AS;
  let devices = [];

  function render() {
    const others = devices.filter((d) => !d.host);
    const host = devices.find((d) => d.host);
    $("#stats").innerHTML = [
      ["Total Devices", devices.length, "devices", "Including the host"],
      ["Online Devices", devices.filter((d) => d.online).length, "wifi", "Connected right now"],
      ["Host Device", esc(host ? host.name : "Not yet connected"), "server", esc(host ? host.ip : AS.net.url)]
    ].map(([label, value, ic, note]) =>
      '<div class="card stat"><div class="stat-top"><span class="label">' + label + "</span>" + icon(ic) + '</div><span class="stat-value">' + value + "</span><small>" + note + "</small></div>").join("");

    $("#empty").hidden = others.length > 0;
    $("#devices").innerHTML = devices.map((d) => {
      const you = d.id === AS.deviceId();
      return '<article class="card card-interactive device">' +
        '<div class="row"><span class="icon-tile">' + icon(AS.deviceIcon(d.type), "icon-lg") + '</span><div class="grow"><h3 class="truncate">' + esc(d.name) + '</h3><p class="muted small truncate">' + esc(d.user) + (you ? " (you)" : "") + "</p></div>" +
        '<span class="badge ' + (d.online ? "badge-success" : "") + '">' + (d.online ? "Online" : "Offline") + "</span></div>" +
        "<dl><div><dt>Type</dt><dd>" + esc(d.type) + (d.host ? " · Host" : "") + "</dd></div><div><dt>Local IP</dt><dd>" + esc(d.ip || "Unknown") + "</dd></div><div><dt>Last active</dt><dd>" + (d.online ? "Now" : AS.ago(d.last_seen)) + "</dd></div></dl>" +
        '<div class="row device-actions"><button type="button" class="btn btn-secondary btn-sm grow" data-view="' + d.id + '">' + icon("eye") + " View Details</button>" +
        (AS.me.host && !d.host && d.online ? '<button type="button" class="btn btn-ghost btn-sm grow" data-disconnect="' + d.id + '">' + icon("power") + " Disconnect</button>" : "") + "</div></article>";
    }).join("");
  }

  const load = () => AS.api.get("/api/devices").then((list) => { devices = list; render(); }).catch((e) => AS.toast(e.message, "error"));

  $("#devices").addEventListener("click", (e) => {
    const view = e.target.closest("[data-view]"), drop = e.target.closest("[data-disconnect]");
    if (view) {
      const d = devices.find((x) => x.id === view.dataset.view);
      const rows = [["User", d.user], ["Type", d.type], ["Local IP", d.ip || "Unknown"], ["Role", d.host ? "Host" : "Guest"], ["Status", d.online ? "Online" : "Offline"], ["First seen", AS.dayTime(d.first_seen)], ["Last active", d.online ? "Now" : AS.ago(d.last_seen)]];
      AS.modal({ title: d.name, body: '<dl class="detail-list">' + rows.map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + esc(v) + "</dd></div>").join("") + "</dl>" });
    }
    if (drop) {
      const d = devices.find((x) => x.id === drop.dataset.disconnect);
      AS.modal({
        title: "Disconnect " + d.name + "?",
        body: "<p>" + esc(d.user) + " will be removed from the session and would need to join again to keep sharing.</p>",
        actions: [
          { label: "Cancel", kind: "secondary" },
          { label: "Disconnect", kind: "danger", onClick: () => { AS.api.post("/api/devices/" + d.id + "/disconnect").then(() => AS.toast(d.name + " was disconnected.")).catch((err) => AS.toast(err.message, "error")); } }
        ]
      });
    }
  });

  AS.on("devices_changed", load);
  load();
});
