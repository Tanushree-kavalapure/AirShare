AirShare.whenReady(function () {
  const AS = AirShare;
  const { $, esc, icon } = AS;
  const net = AS.net;

  $("#greeting").textContent = "Good evening, " + AS.profile().name;

  async function load() {
    const [stats, devices, activity] = await Promise.all([AS.api.get("/api/stats"), AS.api.get("/api/devices"), AS.api.get("/api/activity")]);
    const host = devices.find((d) => d.host);

    $("#stats").innerHTML = [
      ["Connected Devices", stats.devices_online, "devices", stats.devices_total + " registered"],
      ["Messages", stats.messages_total, "message", stats.messages_private + " private"],
      ["Files Shared", stats.files_total, "folderUp", AS.formatSize(stats.files_bytes) + " in total"],
      ["Active Session", AS.duration(stats.uptime_seconds), "activity", "Started " + AS.clock(stats.started_at)]
    ].map(([label, value, ic, note]) =>
      '<div class="card stat"><div class="stat-top"><span class="label">' + label + "</span>" + icon(ic) + '</div><span class="stat-value">' + value + "</span><small>" + note + "</small></div>").join("");

    const status = net.no_network ? '<span class="badge badge-error">No network</span>' : '<span class="badge badge-success">' + (AS.me.host ? "Hosting" : "Connected") + "</span>";
    $("#network").innerHTML = [
      ["Host device", esc(host ? host.name : net.hostname)],
      ["Connection status", status],
      ["Network address", net.no_network ? "Not connected to a network" : esc(net.url)],
      ["Connected devices", stats.devices_online + " of " + stats.devices_total]
    ].map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("");

    $("#activity").innerHTML = activity.length ? activity.map((a) =>
      '<li><span class="icon-tile">' + icon(a.icon) + '</span><div class="grow"><strong>' + esc(a.title) + "</strong><p>" + esc(a.detail) + "</p><time>" + AS.dayTime(a.time) + "</time></div></li>").join("")
      : '<li class="state"><p>No activity yet. Share a file or send a message.</p></li>';
  }

  load().catch((e) => AS.toast(e.message, "error"));
  let timer;
  ["devices_changed", "message", "file_shared"].forEach((name) => AS.on(name, () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().catch(() => {}), 300);
  }));
  setInterval(() => load().catch(() => {}), 60000); // keeps the session timer fresh
});
