async function loadConnectAppearance() {
  const message = document.getElementById("connect-message");
  try {
    const response = await fetch("/api/settings", { credentials: "same-origin" });
    if (response.status === 401) {
      message.textContent = "Sign in on the chess page to use your saved appearance.";
      return;
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load appearance settings.");
    if (!data.settings || typeof data.settings.darkMode !== "boolean" ||
        !["none", "mist", "chess"].includes(data.settings.siteBackground)) {
      throw new Error("Invalid appearance settings.");
    }
    document.body.classList.toggle("dark-mode", data.settings.darkMode);
    document.body.dataset.siteBackground = data.settings.siteBackground;
    message.textContent = "";
  } catch (error) {
    message.textContent = `Appearance settings could not be loaded: ${error.message}`;
  }
}

loadConnectAppearance();
