/* Toast notifications. */
(function (AS) {
  let stack;
  AS.toast = function (message, tone) {
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toasts";
      stack.setAttribute("role", "status");
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    const colors = { success: "var(--success)", error: "var(--error)", warning: "var(--warning)" };
    const icons = { success: "checkCircle", error: "alert", warning: "alert" };
    const el = document.createElement("div");
    el.className = "toast";
    if (colors[tone]) el.style.setProperty("--tone", colors[tone]);
    el.innerHTML = AS.icon(icons[tone] || "info") + "<span>" + AS.esc(message) + "</span>";
    stack.appendChild(el);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => el.remove(), 4200);
  };
})(window.AirShare);
