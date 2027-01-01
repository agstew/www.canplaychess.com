const menu = document.getElementById("admin-menu");
const toggle = document.getElementById("admin-menu-toggle");
const message = document.getElementById("admin-message");

toggle.addEventListener("click", () => {
  menu.hidden = !menu.hidden;
  toggle.setAttribute("aria-expanded", String(!menu.hidden));
  toggle.setAttribute("aria-label", menu.hidden ? "Open menu" : "Close menu");
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !menu.hidden) {
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open menu");
    toggle.focus();
  }
});
document.getElementById("admin-logout").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    if (!response.ok) throw new Error("Could not sign out. Please try again.");
    location.assign("/");
  } catch (error) {
    message.textContent = error.message;
  }
});

async function loadPlayers() {
  try {
    const response = await fetch("/api/admin/users", { credentials: "same-origin", cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load players.");
    const table = document.getElementById("admin-users");
    table.replaceChildren();
    for (const user of result.users) {
      const row = document.createElement("tr");
      const membership = user.membershipPlan
        ? `${user.membershipPlan.replace("_", " ")} (${user.membershipStatus})` : "Free";
      for (const value of [user.email, user.role, user.createdAt, membership, user.membershipVerifiedAt || "Not verified"]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      }
      table.appendChild(row);
    }
    message.textContent = `${result.users.length} registered account(s).`;
  } catch (error) {
    message.textContent = error.message;
  }
}
loadPlayers();
