(function (AS) {
  const { $, esc, icon, mock } = AS;
  const online = mock.devices.filter((d) => d.online).length;
  const messages = mock.conversations.reduce((n, c) => n + c.messages.length, 0);
  const unread = mock.conversations.reduce((n, c) => n + c.unread, 0);
  const bytes = mock.files.reduce((n, f) => n + f.size, 0);

  $("#greeting").textContent = "Good evening, " + AS.profile().name;

  $("#stats").innerHTML = [
    ["Connected Devices", online, "devices", mock.devices.length + " seen this session"],
    ["Messages", messages, "message", unread + " unread"],
    ["Files Shared", mock.files.length, "folderUp", AS.formatSize(bytes) + " in total"],
    ["Active Session", mock.session.duration, "activity", "Sample start " + mock.session.started]
  ].map(([label, value, ic, note]) =>
    '<div class="card stat"><div class="stat-top"><span class="label">' + label + "</span>" + icon(ic) + '</div><span class="stat-value">' + value + "</span><small>" + note + "</small></div>").join("");

  $("#network").innerHTML = [
    ["Host device", esc(mock.session.host)],
    ["Connection status", '<span class="badge badge-warning">Demo · not connected</span>'],
    ["Network address", esc(mock.session.address)],
    ["Connected devices", online + " of " + mock.devices.length]
  ].map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("");

  $("#activity").innerHTML = mock.activity.map((a) =>
    '<li><span class="icon-tile">' + icon(a.icon) + '</span><div class="grow"><strong>' + esc(a.title) + "</strong><p>" + esc(a.detail) + "</p><time>Today, " + a.time + "</time></div></li>").join("");
})(window.AirShare);
