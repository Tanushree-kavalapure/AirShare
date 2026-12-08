/* Builds the application shell around <main class="page"> and runs the landing menu. */
(function (AS) {
  const { $, $$, esc, icon } = AS;

  /* Landing page mobile menu + active section */
  const toggle = $("#nav-toggle");
  if (toggle) {
    const links = $("#nav-links");
    const set = (open) => {
      links.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open);
      toggle.innerHTML = icon(open ? "x" : "menu", "icon-lg");
    };
    toggle.addEventListener("click", () => set(!links.classList.contains("open")));
    links.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });

    const anchors = $$('a[href^="#"]', links);
    const mark = () => {
      let current = anchors[0];
      anchors.forEach((a) => {
        const target = $(a.getAttribute("href"));
        if (target && target.getBoundingClientRect().top <= 140) current = a;
      });
      anchors.forEach((a) => a.classList.toggle("active", a === current));
    };
    window.addEventListener("scroll", mark, { passive: true });
    mark();
  }

  const page = document.body.dataset.page;
  const main = $("main.page");
  if (!page || !main) return;

  const NAV = [
    ["dashboard", "Overview", "overview", "Home"],
    ["messages", "Messages", "message", "Chat"],
    ["files", "File Sharing", "folderUp", "Files"],
    ["devices", "Devices", "devices", "Devices"],
    ["history", "Transfer History", "history"],
    ["settings", "Settings", "settings"]
  ];
  const me = AS.profile();
  const link = ([id, label, ic]) => '<a href="' + id + '.html"' + (id === page ? ' aria-current="page"' : "") + ">" + icon(ic) + "<span>" + label + "</span></a>";

  const app = document.createElement("div");
  app.className = "app";
  app.innerHTML =
    '<aside class="sidebar" id="sidebar"><a class="logo" href="index.html" data-logo></a>' +
    '<nav class="side-nav" aria-label="Application">' + NAV.map(link).join("") + "</nav>" +
    '<div class="side-user">' + AS.avatarArt(me.avatar) + '<div class="grow"><strong class="truncate">' + esc(me.name) + '</strong><span class="truncate">' + esc(me.device) +
    '</span><span class="badge badge-warning">Demo session</span></div></div></aside>' +
    '<div class="app-column"><header class="topbar">' +
    '<button class="icon-btn menu-toggle" id="menu-toggle" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">' + icon("menu") + "</button>" +
    '<div class="topbar-title">' + esc(document.body.dataset.title) + "</div>" +
    '<div class="search dropdown topbar-search">' + icon("search") + '<input class="input" id="global-search" type="search" placeholder="Search files, devices, chats" aria-label="Search AirShare" autocomplete="off"><div class="dropdown-menu" id="search-results" hidden></div></div>' +
    '<span class="demo-tag" title="No server is connected. All values are sample data.">Demo data</span>' +
    '<div class="dropdown"><button class="icon-btn" id="bell" aria-label="Notifications">' + icon("bell") + '<span class="dot"></span></button><div class="dropdown-menu" id="bell-menu" hidden></div></div>' +
    '<a href="settings.html" aria-label="Your profile">' + AS.avatarArt(me.avatar) + "</a></header></div>" +
    '<nav class="bottom-nav" aria-label="Quick navigation">' + NAV.slice(0, 4).map(([id, , ic, short]) => link([id, short, ic])).join("") +
    '<button type="button" id="more-nav">' + icon("more") + "<span>More</span></button></nav>";

  document.body.prepend(app);
  $(".app-column", app).appendChild(main);
  AS.hydrate(app);

  /* Drawer */
  const sidebar = $("#sidebar"), menu = $("#menu-toggle");
  let scrim;
  const drawer = (open) => {
    sidebar.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", open);
    if (open && !scrim) {
      scrim = document.createElement("div");
      scrim.className = "scrim";
      scrim.addEventListener("click", () => drawer(false));
      app.appendChild(scrim);
    } else if (!open && scrim) { scrim.remove(); scrim = null; }
  };
  menu.addEventListener("click", () => drawer(true));
  $("#more-nav").addEventListener("click", () => drawer(true));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") drawer(false); });

  /* Notifications */
  const bell = $("#bell"), bellMenu = $("#bell-menu");
  bellMenu.innerHTML = '<div class="label dropdown-item">Notifications · sample</div>' +
    AS.mock.activity.map((a) => '<div class="dropdown-item">' + icon(a.icon) + "<div><strong>" + esc(a.title) + '</strong><div class="muted">' + esc(a.detail) + " · " + a.time + "</div></div></div>").join("");
  AS.dropdown(bell, bellMenu);
  bell.addEventListener("click", () => { const d = $(".dot", bell); if (d) d.remove(); });

  /* Global search across the sample data */
  const input = $("#global-search"), results = $("#search-results");
  const index = []
    .concat(AS.mock.files.map((f) => ["files.html?q=" + encodeURIComponent(f.name), f.name, "File", AS.fileKind(f.name).icon]))
    .concat(AS.mock.devices.map((d) => ["devices.html", d.name, d.user, AS.deviceIcon(d.type)]))
    .concat(AS.mock.conversations.map((c) => ["messages.html?c=" + c.id, c.name, "Conversation", "message"]));
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    results.hidden = !q;
    if (!q) return;
    const hits = index.filter((i) => (i[1] + " " + i[2]).toLowerCase().includes(q)).slice(0, 7);
    results.innerHTML = hits.length
      ? hits.map((h) => '<a class="dropdown-item" href="' + h[0] + '">' + icon(h[3]) + "<div><strong>" + esc(h[1]) + '</strong><div class="muted">' + esc(h[2]) + "</div></div></a>").join("")
      : '<div class="dropdown-item muted">No matches for “' + esc(input.value.trim()) + "”</div>";
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".topbar-search")) results.hidden = true; });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") results.hidden = true; });
})(window.AirShare);
