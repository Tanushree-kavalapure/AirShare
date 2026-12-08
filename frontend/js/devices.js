/* Device list. Disconnect only edits this page's copy of the sample data. */
(function (AS) {
  const { $, esc, icon, mock } = AS;
  let devices = mock.devices.slice();

  function render() {
    const others = devices.filter((d) => !d.host);
    $("#stats").innerHTML = [
      ["Total Devices", devices.length, "devices", "Including the host"],
      ["Online Devices", devices.filter((d) => d.online).length, "wifi", "Sample status"],
      ["Host Device", esc(mock.session.host), "server", esc((devices.find((d) => d.host) || {}).ip || "")]
    ].map(([label, value, ic, note]) =>
      '<div class="card stat"><div class="stat-top"><span class="label">' + label + "</span>" + icon(ic) + '</div><span class="stat-value">' + value + "</span><small>" + note + "</small></div>").join("");

    $("#empty").hidden = others.length > 0;
    $("#devices").innerHTML = devices.map((d) =>
      '<article class="card card-interactive device">' +
      '<div class="row"><span class="icon-tile">' + icon(AS.deviceIcon(d.type), "icon-lg") + '</span><div class="grow"><h3 class="truncate">' + esc(d.name) + '</h3><p class="muted small truncate">' + esc(d.host ? AS.profile().name + " (you)" : d.user) + "</p></div>" +
      '<span class="badge ' + (d.online ? "badge-success" : "") + '">' + (d.online ? "Online" : "Offline") + "</span></div>" +
      "<dl><div><dt>Type</dt><dd>" + d.type + (d.host ? " · Host" : "") + "</dd></div><div><dt>Local IP</dt><dd>" + d.ip + "</dd></div><div><dt>Last active</dt><dd>" + d.lastActive + "</dd></div></dl>" +
      '<div class="row device-actions"><button type="button" class="btn btn-secondary btn-sm grow" data-view="' + d.id + '">' + icon("eye") + " View Details</button>" +
      (d.host ? "" : '<button type="button" class="btn btn-ghost btn-sm grow" data-disconnect="' + d.id + '">' + icon("power") + " Disconnect</button>") + "</div></article>").join("");
  }

  $("#devices").addEventListener("click", (e) => {
    const view = e.target.closest("[data-view]"), drop = e.target.closest("[data-disconnect]");
    if (view) {
      const d = devices.find((x) => x.id === view.dataset.view);
      const rows = [["User", d.host ? AS.profile().name : d.user], ["Type", d.type], ["Local IP", d.ip], ["Role", d.host ? "Host" : "Participant"], ["Status", d.online ? "Online" : "Offline"], ["Last active", d.lastActive]];
      AS.modal({ title: d.name, body: '<dl class="detail-list">' + rows.map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + esc(v) + "</dd></div>").join("") + '</dl><p class="muted small">Sample device information.</p>' });
    }
    if (drop) {
      const d = devices.find((x) => x.id === drop.dataset.disconnect);
      AS.modal({
        title: "Disconnect " + d.name + "?",
        body: "<p>" + esc(d.user) + ' would need to join again to keep sharing.</p><p class="muted small">Demo: this only removes the sample entry. No real device is affected.</p>',
        actions: [
          { label: "Cancel", kind: "secondary" },
          { label: "Disconnect", kind: "danger", onClick: () => { devices = devices.filter((x) => x !== d); render(); AS.toast(d.name + " removed from the demo list."); } }
        ]
      });
    }
  });

  render();
})(window.AirShare);
