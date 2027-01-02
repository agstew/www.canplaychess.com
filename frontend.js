const menuToggle = document.getElementById("menu-toggle");
const siteMenu = document.getElementById("site-menu");
const accountDialog = document.getElementById("account-dialog");
const accountMessage = document.getElementById("account-message");
const accountOpen = document.getElementById("account-open");
const adminOpen = document.getElementById("admin-open");
const logoutButton = document.getElementById("logout");
const playGate = document.getElementById("play-gate");
const gameContent = document.getElementById("game-content");
const playGateMessage = document.getElementById("play-gate-message");
const playRegister = document.getElementById("play-register");
const playLogin = document.getElementById("play-login");
const playRetry = document.getElementById("play-retry");
const authViews = ["login", "register", "forgot", "reset", "confirm-email"];
const settingsDialog = document.getElementById("settings-dialog");
const settingsForm = document.getElementById("settings-form");
const settingsMessage = document.getElementById("settings-message");
const settingsCancel = document.getElementById("settings-cancel");
const settingsSearch = document.getElementById("settings-search");
const settingsCategories = [...document.querySelectorAll("[data-settings-category]")];
const settingsPanels = [...document.querySelectorAll("[data-settings-panel]")];
const sharedPreferenceControls = [...document.querySelectorAll("[data-shared-preference]")];
const profileForm = document.getElementById("profile-form");
const profileMessage = document.getElementById("profile-message");
const profileRetry = document.getElementById("profile-retry");
const outsideSections = [...document.querySelectorAll('[data-page="outside"]')];
const insideSections = [...document.querySelectorAll('[data-page="inside"]')];
const menuPageLinks = [...document.querySelectorAll('#site-menu a[href^="#"]')];
const pageTitles = {
  inside: "Inside home", play: "Play chess", features: "All features",
  learn: "Learn chess", courses: "Courses", membership: "Membership", connect: "Connect"
};
let activePage = "inside";
const profileKeys = ["username", "firstName", "lastName", "location", "country", "timeZone", "aboutMe", "avatar", "flair"];
let playerProfile = null;
let profileOptions = null;
let profileLoading = false;
let activeSettingsCategory = "board";
const defaultSettings = {
  boardTheme: "blue", showLegal: true, showCoordinates: false, sound: false,
  pieceStyle: "classic", coordinatePosition: "inside", highlightLastMove: true, moveMethod: "both",
  backgroundTheme: "none", pieceAnimation: "medium", winCelebration: "none",
  resultAnimations: false, specialThemes: false, soundTheme: "default",
  autoQueen: false, confirmResignOrDraw: true, confirmMove: false, focusMode: false,
  whiteOnBottom: true, castlingMethod: "normal", showTimestamps: false,
  darkMode: false, showPieceIcons: false, siteBackground: "none"
};
let currentUser = null;
let resetToken = null;
let emailToken = null;
let playerSettings = null;
let gameScriptPromise = null;
let gameReady = false;
let userRevision = 0;
let membershipPlans = [];

function setMenuOpen(open) {
  open = open && !menuToggle.hidden;
  siteMenu.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}

function showSitePages(inside) {
  for (const section of outsideSections) section.hidden = inside;
  for (const section of insideSections) section.hidden = !inside || section.id !== activePage;
  for (const link of menuPageLinks) {
    if (inside && link.getAttribute("href") === `#${activePage}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title = inside ? `${pageTitles[activePage]} | Can Play Chess` : "Can Play Chess";
  document.getElementById("home-link").setAttribute("href", inside ? "#inside" : "#home");
  menuToggle.hidden = !inside || !currentUser;
  if (menuToggle.hidden) setMenuOpen(false);
  document.getElementById("site-header").setAttribute("data-inside", String(inside));
  document.getElementById("player-open").hidden = !currentUser;
  document.getElementById("settings-open").hidden = !currentUser;
}

function navigateInside() {
  const hash = location.hash.split("&")[0];
  if (!hash || hash === "#home") {
    if (gameReady) setFocusMode(false);
    showSitePages(false);
    setMenuOpen(false);
    return;
  }
  const category = settingsCategories.find(button => `#settings-${button.dataset.settingsCategory}` === hash);
  const topic = hash.startsWith("#guide-") ? document.getElementById(hash.slice(1)) : null;
  const section = insideSections.find(section => `#${section.id}` === hash) || topic?.closest("#learn");
  if (!currentUser) {
    if (hash === "#login" || hash === "#register" || category || section || hash.startsWith("#guide-")) {
      showSitePages(false);
      showAuthView(hash === "#login" ? "login" : "register");
      if (category || section || hash.startsWith("#guide-")) {
        accountMessage.textContent = "Register or sign in before using chess and internal pages.";
      }
      if (!accountDialog.open) accountDialog.showModal();
    }
    return;
  }
  if (category) {
    openSettings(category.dataset.settingsCategory);
    return;
  }
  if (section) {
    activePage = section.id;
    showSitePages(true);
    if (gameReady && section.id !== "play") setFocusMode(false);
    const destination = topic || section;
    destination.setAttribute("tabindex", "-1");
    destination.scrollIntoView({ block: "start" });
    destination.focus({ preventScroll: true });
    if (gameReady && section.id === "play" && location.hash.includes("&game=")) restoreOnlineGame();
  }
}

document.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (link?.getAttribute("href") === location.hash) navigateInside();
});

menuToggle.addEventListener("click", () => setMenuOpen(siteMenu.hidden));
siteMenu.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (link) {
    setMenuOpen(false);
    const href = link.getAttribute("href");
    if (gameReady && href?.startsWith("#") && href !== "#play") setFocusMode(false);
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !siteMenu.hidden) {
    setMenuOpen(false);
    menuToggle.focus();
  }
});

function showAuthView(view) {
  for (const name of authViews) document.getElementById(`${name}-form`).hidden = name !== view;
  document.querySelectorAll("[data-auth-view]").forEach(button => {
    button.setAttribute("aria-current", String(button.dataset.authView === view));
  });
  document.getElementById("account-title").textContent = {
    login: "Welcome back", register: "Join the game",
    forgot: "Reset your password", reset: "Choose a new password", "confirm-email": "Confirm your email"
  }[view];
  accountMessage.textContent = "";
}

document.querySelectorAll("[data-auth-view]").forEach(button => {
  button.addEventListener("click", () => showAuthView(button.dataset.authView));
});
document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => document.getElementById(button.dataset.close).close());
});
accountOpen.addEventListener("click", () => {
  if (currentUser) {
    openSettings("account");
    return;
  }
  showAuthView("login");
  accountDialog.showModal();
});
document.getElementById("player-open").addEventListener("click", () => {
  setMenuOpen(false);
  if (currentUser) openSettings("profile");
  else accountOpen.click();
});
document.getElementById("settings-open").addEventListener("click", () => openSettings());
document.getElementById("settings-logout").addEventListener("click", () => logoutButton.click());

function openSettings(category = activeSettingsCategory) {
  if (!currentUser) return;
  if (accountDialog.open) accountDialog.close();
  setMenuOpen(false);
  document.getElementById("settings-email").textContent = currentUser.email;
  document.getElementById("settings-role").textContent = currentUser.role;
  const [local, domain] = currentUser.email.split("@");
  const maskedEmail = `${local[0]}***@${domain[0]}***`;
  document.getElementById("notification-email").textContent = maskedEmail;
  document.getElementById("account-contact-email").textContent = maskedEmail;
  settingsSearch.value = "";
  showSettingsCategory(category);
  filterSettings();
  updateBoardPreview();
  if (!settingsDialog.open) settingsDialog.showModal();
}

function showSettingsCategory(category) {
  activeSettingsCategory = category;
  for (const button of settingsCategories) {
    button.setAttribute("aria-current", String(button.dataset.settingsCategory === category));
  }
  for (const panel of settingsPanels) panel.hidden = panel.dataset.settingsPanel !== category;
  settingsForm.hidden = !["board", "gameplay", "interface", "accessibility"].includes(category);
  if (category === "profile" && currentUser && !playerProfile && !profileLoading) loadProfile();
  if (category === "membership") refreshMembership(document.getElementById("settings-membership-status"));
}

function setProfileBusy(busy) {
  document.getElementById("profile-fields").disabled = busy;
  profileRetry.disabled = busy;
}

function fillProfileForm(profile) {
  for (const key of profileKeys) profileForm.elements[key].value = profile[key];
  const joined = document.getElementById("profile-joined");
  joined.dateTime = profile.joinedAt;
  updateProfilePreview();
}

function updateProfilePreview() {
  if (!profileOptions || !playerProfile) return;
  const values = profileForm.elements;
  const avatar = profileOptions.avatars.find(option => option.key === values.avatar.value);
  const image = document.getElementById("profile-avatar");
  image.hidden = !avatar.src;
  if (avatar.src) image.src = avatar.src;
  else image.removeAttribute("src");
  document.getElementById("profile-player-name").textContent = values.username.value.trim() || "Your player profile";
  const flair = profileOptions.flairs.find(option => option.key === values.flair.value);
  const flairPreview = document.getElementById("profile-flair");
  flairPreview.textContent = { pawn: "♟", knight: "♞", rook: "♜" }[flair.key] || "";
  flairPreview.setAttribute("aria-label", flair.key ? `${flair.label} flair` : "No flair");
  document.getElementById("profile-joined").textContent = new Intl.DateTimeFormat("en", {
    dateStyle: "long", timeZone: values.timeZone.value
  }).format(new Date(playerProfile.joinedAt));
  const about = values.aboutMe.value.trim();
  document.getElementById("profile-word-count").textContent =
    `Words: ${about ? about.split(/\s+/).length : 0} · ${values.aboutMe.value.length}/1000 characters`;
}

async function loadProfile() {
  const revision = userRevision;
  const user = currentUser;
  profileLoading = true;
  setProfileBusy(true);
  profileRetry.hidden = true;
  profileMessage.textContent = "Loading your private profile...";
  try {
    const result = await api("/api/profile");
    if (revision !== userRevision) return;
    if (result.userId !== user.id) throw new Error("Your session changed. Please sign in again.");
    profileOptions = result.options;
    for (const [key, options] of [
      ["avatar", profileOptions.avatars], ["flair", profileOptions.flairs],
      ["country", [{ key: "", label: "Not specified" }, ...profileOptions.countries.map(option => ({ key: option.code, label: option.label }))]],
      ["timeZone", profileOptions.timeZones.map(zone => ({ key: zone, label: zone }))]
    ]) {
      profileForm.elements[key].replaceChildren(...options.map(item => {
        const option = document.createElement("option");
        option.value = item.key;
        option.textContent = item.label;
        return option;
      }));
    }
    playerProfile = result.profile;
    fillProfileForm(playerProfile);
    profileForm.hidden = false;
    profileMessage.textContent = "";
  } catch (error) {
    if (revision !== userRevision) return;
    profileMessage.textContent = `Profile could not be loaded: ${error.message}`;
    profileRetry.hidden = false;
  } finally {
    if (revision === userRevision) {
      profileLoading = false;
      setProfileBusy(!playerProfile);
      profileRetry.disabled = false;
    }
  }
}

profileRetry.addEventListener("click", () => {
  if (currentUser && !profileLoading) loadProfile();
});
profileForm.addEventListener("input", updateProfilePreview);
profileForm.addEventListener("change", updateProfilePreview);
document.getElementById("profile-remove-avatar").addEventListener("click", () => {
  profileForm.elements.avatar.value = "";
  updateProfilePreview();
});
document.getElementById("profile-cancel").addEventListener("click", () => {
  if (!playerProfile) return;
  fillProfileForm(playerProfile);
  profileMessage.textContent = "Unsaved profile changes cancelled.";
});
profileForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser || !playerProfile) return;
  const revision = userRevision;
  const body = Object.fromEntries(profileKeys.map(key => [key, profileForm.elements[key].value]));
  setProfileBusy(true);
  profileMessage.textContent = "Saving your private profile...";
  try {
    const result = await api("/api/profile", { method: "POST", body: JSON.stringify(body) });
    if (revision !== userRevision) return;
    if (result.userId !== currentUser.id) throw new Error("Your session changed. Please sign in again.");
    playerProfile = result.profile;
    fillProfileForm(playerProfile);
    profileMessage.textContent = "Private profile saved.";
  } catch (error) {
    if (revision === userRevision) profileMessage.textContent = `Profile could not be saved: ${error.message}`;
  } finally {
    if (revision === userRevision) setProfileBusy(false);
  }
});

function filterSettings() {
  const query = settingsSearch.value.trim().toLowerCase();
  for (const button of settingsCategories) {
    const text = `${button.textContent} ${button.dataset.settingsKeywords}`.toLowerCase();
    button.hidden = !text.includes(query);
  }
  const visible = settingsCategories.filter(button => !button.hidden);
  document.getElementById("settings-search-empty").hidden = visible.length !== 0;
  const selected = visible.find(button => button.dataset.settingsCategory === activeSettingsCategory) || visible[0];
  showSettingsCategory(selected ? selected.dataset.settingsCategory : null);
}

settingsSearch.addEventListener("input", filterSettings);
for (const button of settingsCategories) {
  button.addEventListener("click", () => showSettingsCategory(button.dataset.settingsCategory));
}
document.querySelectorAll("[data-settings-link]").forEach(button => {
  button.addEventListener("click", () => {
    settingsSearch.value = "";
    showSettingsCategory(button.dataset.settingsLink);
    filterSettings();
    settingsCategories.find(category => category.dataset.settingsCategory === activeSettingsCategory).focus();
  });
});
document.querySelectorAll("[data-settings-destination]").forEach(link => {
  link.addEventListener("click", () => {
    settingsDialog.close();
    if (gameReady) setFocusMode(false);
  });
});

function readPreferencesForm() {
  const values = settingsForm.elements;
  return {
    boardTheme: values.boardTheme.value, showLegal: values.showLegal.checked,
    showCoordinates: values.showCoordinates.checked, sound: values.sound.checked,
    pieceStyle: values.pieceStyle.value, coordinatePosition: values.coordinatePosition.value,
    highlightLastMove: values.highlightLastMove.checked, moveMethod: values.moveMethod.value,
    backgroundTheme: values.backgroundTheme.value, pieceAnimation: values.pieceAnimation.value,
    winCelebration: values.winCelebration.value, resultAnimations: values.resultAnimations.checked,
    specialThemes: values.specialThemes.checked, soundTheme: values.soundTheme.value,
    autoQueen: values.autoQueen.checked, confirmResignOrDraw: values.confirmResignOrDraw.checked,
    confirmMove: values.confirmMove.checked, focusMode: values.focusMode.checked,
    whiteOnBottom: values.whiteOnBottom.checked, castlingMethod: values.castlingMethod.value,
    showTimestamps: values.showTimestamps.checked, darkMode: values.darkMode.checked,
    showPieceIcons: values.showPieceIcons.checked, siteBackground: values.siteBackground.value
  };
}

function fillPreferencesForm(settings) {
  for (const key of ["showLegal", "showCoordinates", "sound", "highlightLastMove", "resultAnimations", "specialThemes",
    "autoQueen", "confirmResignOrDraw", "confirmMove", "focusMode", "whiteOnBottom", "showTimestamps", "darkMode", "showPieceIcons"]) settingsForm.elements[key].checked = settings[key];
  for (const key of ["boardTheme", "pieceStyle", "coordinatePosition", "moveMethod", "backgroundTheme", "pieceAnimation",
    "winCelebration", "soundTheme", "castlingMethod", "siteBackground"]) settingsForm.elements[key].value = settings[key];
  updateBoardPreview();
}

function updateBoardPreview() {
  const interfacePreview = document.getElementById("interface-preview");
  interfacePreview.dataset.mode = settingsForm.elements.darkMode.checked ? "dark" : "light";
  interfacePreview.dataset.siteBackground = settingsForm.elements.siteBackground.value;
  document.getElementById("interface-notation-preview").textContent = settingsForm.elements.showPieceIcons.checked
    ? "Chess notation: ♞ f3" : "Chess notation: Nf3";
  for (const control of sharedPreferenceControls) {
    const source = settingsForm.elements[control.dataset.sharedPreference];
    if (control.type === "checkbox") control.checked = source.checked;
    else control.value = source.value;
  }
  for (const id of ["effects", "animation", "sound"]) document.getElementById(`settings-preview-${id}`).disabled = !gameReady || !playerSettings;
  document.getElementById("move-method-description").textContent = {
    both: "Drag a piece or select its starting and ending squares. Keyboard selection is always available.",
    click: "Select a piece, then its destination square. Dragging is disabled.",
    drag: "Drag pieces to their destination. Pointer clicks are disabled; keyboard selection still works."
  }[settingsForm.elements.moveMethod.value];
  if (gameReady && playerSettings) renderBoardPreview(readPreferencesForm());
}

const lookButtons = [...document.querySelectorAll("[data-look]")];
const lookPanels = [...document.querySelectorAll("[data-look-panel]")];
for (const button of lookButtons) {
  button.addEventListener("click", () => {
    for (const item of lookButtons) item.setAttribute("aria-current", String(item === button));
    for (const panel of lookPanels) panel.hidden = panel.dataset.lookPanel !== button.dataset.look;
  });
}
document.querySelectorAll("[data-board-preset]").forEach(button => {
  button.addEventListener("click", () => {
    const presets = {
      coastal: { boardTheme: "blue", pieceStyle: "classic", backgroundTheme: "mist" },
      meadow: { boardTheme: "green", pieceStyle: "outline", backgroundTheme: "mist" },
      club: { boardTheme: "gold", pieceStyle: "letters", backgroundTheme: "midnight" }
    };
    for (const [key, value] of Object.entries(presets[button.dataset.boardPreset])) settingsForm.elements[key].value = value;
    updateBoardPreview();
    settingsMessage.textContent = "Preset previewed. Save preferences to keep it.";
  });
});
const preferenceSaveButtons = [...document.querySelectorAll("[data-save-preferences]")];
preferenceSaveButtons.forEach(button => {
  button.addEventListener("click", () => settingsForm.requestSubmit());
});

function setPreferencesBusy(busy) {
  settingsForm.querySelector('[type="submit"]').disabled = busy;
  settingsCancel.disabled = busy;
  for (const button of preferenceSaveButtons) button.disabled = busy;
}
document.getElementById("settings-preview-effects").addEventListener("click", () => {
  if (!gameReady || !playerSettings) return;
  document.getElementById("settings-board-preview").scrollIntoView({ block: "nearest" });
  settingsMessage.textContent = playBoardEffects("settings-board", readPreferencesForm(), true)
    ? "Previewing board effects." : "Choose an effect to preview. Animations require browser support and reduced motion to be off.";
});
document.getElementById("settings-preview-animation").addEventListener("click", () => {
  if (!gameReady || !playerSettings) return;
  const preferences = readPreferencesForm();
  renderBoardPreview(preferences);
  document.getElementById("settings-board-preview").scrollIntoView({ block: "nearest" });
  settingsMessage.textContent = animatePieceMove(document.getElementById("settings-board-preview"), 6, 4, 4, 4, preferences)
    ? "Previewing piece animation." : "Choose an animation to preview. Animations require browser support and reduced motion to be off.";
});
document.getElementById("settings-preview-sound").addEventListener("click", async () => {
  if (!gameReady || !playerSettings) return;
  const user = currentUser;
  const played = await previewMoveSound(readPreferencesForm());
  if (currentUser === user) settingsMessage.textContent = played ? "Previewing sound theme." : "Sound preview is unavailable in this browser.";
});

settingsForm.addEventListener("change", updateBoardPreview);
for (const control of sharedPreferenceControls) {
  const source = settingsForm.elements[control.dataset.sharedPreference];
  if (control.tagName === "SELECT") {
    control.replaceChildren(...[...source.options].map(option => option.cloneNode(true)));
  }
  control.addEventListener("change", () => {
    if (control.type === "checkbox") source.checked = control.checked;
    else source.value = control.value;
    updateBoardPreview();
  });
}
settingsCancel.addEventListener("click", () => {
  if (!playerSettings) return;
  fillPreferencesForm(playerSettings);
  settingsMessage.textContent = "Unsaved changes cancelled.";
});

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers }
    });
  } catch {
    throw new Error("Cannot reach the server. Please try again.");
  }
  const data = await response.json().catch(() => {
    throw new Error("The server returned an unexpected response.");
  });
  if (!response.ok) {
    const error = new Error(data.error || data.message || "The request failed. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function setUser(user) {
  const revision = ++userRevision;
  const wasSignedIn = Boolean(currentUser);
  currentUser = user;
  if (gameReady) stopOnlineGame();
  showSitePages(Boolean(user));
  document.getElementById("homepage-status").textContent = "";
  if (user && location.hash !== "#inside" && !insideSections.some(section => `#${section.id}` === location.hash.split("&")[0]) &&
      !location.hash.startsWith("#settings-") && !location.hash.startsWith("#guide-")) {
    window.history.replaceState(null, "", `${location.pathname}${location.search}#inside`);
  }
  document.getElementById("notification-email").textContent = "";
  document.getElementById("account-contact-email").textContent = "";
  document.getElementById("settings-membership-status").textContent = "";
  playerProfile = null;
  profileOptions = null;
  profileLoading = false;
  profileForm.reset();
  profileForm.hidden = true;
  profileMessage.textContent = "";
  profileRetry.hidden = true;
  document.getElementById("profile-player-name").textContent = "Your player profile";
  document.getElementById("profile-flair").textContent = "";
  document.getElementById("profile-joined").textContent = "";
  document.getElementById("profile-avatar").removeAttribute("src");
  document.getElementById("profile-avatar").hidden = true;
  setProfileBusy(true);
  playerSettings = null;
  fillPreferencesForm(defaultSettings);
  settingsMessage.textContent = "";
  setPreferencesBusy(true);
  if (settingsDialog.open) settingsDialog.close();
  document.getElementById("change-email-form").reset();
  document.getElementById("change-password-form").reset();
  if (gameReady) setGamePreferences(defaultSettings);
  accountOpen.textContent = user ? "My account" : "Sign in";
  if (!user) setMenuOpen(false);
  logoutButton.hidden = !user;
  adminOpen.hidden = user?.role !== "admin";
  renderMembershipPlans();
  refreshMembership();
  gameContent.hidden = true;
  playGate.hidden = false;
  playRegister.hidden = Boolean(user);
  playLogin.hidden = Boolean(user);
  playRetry.hidden = true;
  if (!user) {
    if (gameReady) resetGame();
    playGateMessage.textContent = "Create an account or sign in to use chess and the internal pages.";
    if (!wasSignedIn) navigateInside();
    return;
  }
  navigateInside();
  loadGame(user, revision);
}

function loadGame(user, revision) {
  playGate.hidden = false;
  gameContent.hidden = true;
  playRetry.hidden = true;
  playGateMessage.textContent = "Loading your game...";
  if (location.hash === "#play") {
    document.getElementById("play").scrollIntoView({ block: "start" });
  }
  if (!gameScriptPromise) {
    gameScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "app.js";
      script.onload = () => {
        gameReady = true;
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("Could not load the chess game. Please try again."));
      };
      document.body.appendChild(script);
    }).catch(error => {
      gameScriptPromise = null;
      throw error;
    });
  }
  Promise.all([gameScriptPromise, api("/api/settings")]).then(async ([, result]) => {
    if (revision !== userRevision) return;
    if (result.userId !== user.id) throw new Error("Your session changed. Please sign in again.");
    playerSettings = result.settings;
    fillPreferencesForm(playerSettings);
    setPreferencesBusy(false);
    setGamePreferences(playerSettings);
    resetGame();
    await restoreOnlineGame();
    if (revision !== userRevision) return;
    playGate.hidden = true;
    gameContent.hidden = false;
    navigateInside();
  }).catch(error => {
    if (revision !== userRevision) return;
    playGateMessage.textContent = error.message;
    settingsMessage.textContent = `Game could not be loaded: ${error.message}`;
    playRetry.hidden = false;
  });
}

playRegister.addEventListener("click", () => {
  showAuthView("register");
  accountDialog.showModal();
});
playLogin.addEventListener("click", () => {
  showAuthView("login");
  accountDialog.showModal();
});
playRetry.addEventListener("click", () => {
  if (currentUser) setUser(currentUser);
});

async function authorizePlay() {
  const user = currentUser;
  if (!user) {
    playGateMessage.textContent = "Create an account or sign in to play.";
    return false;
  }
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401
      ? "Your session has ended. Please sign in to play."
      : "Could not verify your account. Please sign in again.");
    const data = await response.json();
    if (currentUser !== user) return false;
    if (data.user?.id !== user.id) throw new Error("Your session changed. Please sign in again.");
    return true;
  } catch (error) {
    if (currentUser === user) {
      setUser(null);
      playGateMessage.textContent = error.message;
    }
    return false;
  }
}

async function refreshUser() {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (response.status === 401) {
      setUser(null);
      return;
    }
    if (!response.ok) throw new Error(`Account service returned ${response.status}`);
    const data = await response.json();
    setUser(data.user);
  } catch (error) {
    console.error("Could not check account status:", error.message);
    setUser(null);
    playGateMessage.textContent = "Could not reach the account service. Please try again.";
    document.getElementById("homepage-status").textContent = playGateMessage.textContent;
  }
}

async function submitForm(form, path, body, success) {
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  accountMessage.textContent = "Please wait...";
  try {
    const result = await api(path, { method: "POST", body: JSON.stringify(body) });
    await success(result);
  } catch (error) {
    accountMessage.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

document.getElementById("login-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  submitForm(form, "/api/auth/login", { email: data.get("email"), password: data.get("password") }, async result => {
    if (result.user) setUser(result.user);
    else await refreshUser();
    form.reset();
    accountDialog.close();
  });
});
document.getElementById("register-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  submitForm(form, "/api/auth/register", { email: data.get("email"), password: data.get("password") }, async result => {
    setUser(result.user);
    form.reset();
    accountDialog.close();
  });
});
document.getElementById("forgot-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  submitForm(form, "/api/auth/forgot-password", { email: new FormData(form).get("email") }, async () => {
    form.reset();
    accountMessage.textContent = "If an account exists, password-reset instructions have been sent.";
  });
});
document.getElementById("reset-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  submitForm(form, "/api/auth/reset-password", { token: resetToken, password: new FormData(form).get("password") }, async () => {
    resetToken = null;
    setUser(null);
    form.reset();
    showAuthView("login");
    accountMessage.textContent = "Password updated. Please sign in.";
  });
});
document.getElementById("confirm-email-form").addEventListener("submit", event => {
  event.preventDefault();
  submitForm(event.currentTarget, "/api/account/confirm-email", { token: emailToken }, async result => {
    emailToken = null;
    await refreshUser();
    showAuthView("login");
    accountMessage.textContent = result.message;
  });
});
settingsForm.addEventListener("submit", async event => {
  event.preventDefault();
  const user = currentUser;
  if (!user || !playerSettings) return;
  const settings = readPreferencesForm();
  setPreferencesBusy(true);
  settingsMessage.textContent = "Saving preferences...";
  try {
    const result = await api("/api/settings", { method: "POST", body: JSON.stringify({ userId: user.id, ...settings }) });
    if (currentUser !== user || result.userId !== user.id) return;
    playerSettings = result.settings;
    fillPreferencesForm(playerSettings);
    setGamePreferences(playerSettings);
    settingsMessage.textContent = "Preferences saved.";
  } catch (error) {
    if (currentUser === user) settingsMessage.textContent = error.message;
  } finally {
    if (currentUser === user) {
      setPreferencesBusy(false);
    }
  }
});
document.getElementById("settings-reset").addEventListener("click", async event => {
  const user = currentUser;
  if (!user) return;
  const button = event.currentTarget;
  button.disabled = true;
  settingsMessage.textContent = "Sending reset email...";
  try {
    const result = await api("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: user.email }) });
    if (currentUser === user) settingsMessage.textContent = result.message;
  } catch (error) {
    if (currentUser === user) settingsMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
for (const [id, route] of [["change-email-form", "email"], ["change-password-form", "password"]]) {
  document.getElementById(id).addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const user = currentUser;
    if (!user) return;
    const data = new FormData(form);
    if (route === "password" && data.get("newPassword") !== data.get("confirmPassword")) {
      settingsMessage.textContent = "New passwords do not match.";
      return;
    }
    const body = route === "email"
      ? { userId: user.id, email: data.get("email"), currentPassword: data.get("currentPassword") }
      : { userId: user.id, currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") };
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    settingsMessage.textContent = "Please wait...";
    try {
      const result = await api(`/api/account/${route}`, { method: "POST", body: JSON.stringify(body) });
      if (currentUser !== user) return;
      form.reset();
      if (route === "password") {
        setUser(null);
        showAuthView("login");
        accountMessage.textContent = result.message;
        if (!accountDialog.open) accountDialog.showModal();
      } else {
        settingsMessage.textContent = result.message;
      }
    } catch (error) {
      if (currentUser === user) settingsMessage.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}
logoutButton.addEventListener("click", async () => {
  try {
    await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
    setUser(null);
    setMenuOpen(false);
  } catch (error) {
    showAuthView("login");
    accountMessage.textContent = error.message;
    accountDialog.showModal();
  }
});
document.getElementById("check-position").addEventListener("click", async event => {
  const button = event.currentTarget;
  const feedback = document.getElementById("position-feedback");
  if (promotionPending) {
    feedback.textContent = "Finish choosing a promotion first.";
    return;
  }
  const moves = history.map(entry => entry.uci);
  const position = moves.join(" ");
  button.disabled = true;
  feedback.textContent = "Checking position...";
  try {
    const result = await api("/api/chess/position", { method: "POST", body: JSON.stringify({ moves }) });
    if (history.map(entry => entry.uci).join(" ") !== position) {
      feedback.textContent = "The board changed. Check the position again.";
      return;
    }
    const state = result.status === "in_progress" ? "Game in progress" : result.status.replaceAll("_", " ");
    feedback.textContent = `${state}. ${result.turn === "white" ? "White" : "Black"} to move; ${result.legalMoves} legal moves${result.check ? ", in check" : ""}.`;
  } catch (error) {
    if (error.status === 401) {
      setUser(null);
      playGateMessage.textContent = "Your session has ended. Please sign in to play.";
    } else {
      feedback.textContent = error.message;
    }
  } finally {
    button.disabled = false;
  }
});

function sandboxApprovalUrl(value) {
  const url = new URL(value);
  if (url.origin !== "https://www.sandbox.paypal.com" || url.username || url.password) {
    throw new Error("PayPal returned an unexpected approval link.");
  }
  return url.href;
}

async function startSubscription(plan, button) {
  if (!currentUser) {
    showAuthView("register");
    accountDialog.showModal();
    return;
  }
  button.disabled = true;
  const status = document.getElementById("membership-status");
  status.textContent = "Preparing PayPal Sandbox checkout...";
  try {
    const result = await api("/api/membership/checkout", {
      method: "POST",
      body: JSON.stringify({ plan })
    });
    location.assign(sandboxApprovalUrl(result.approvalUrl));
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
}

function renderMembershipPlans() {
  const container = document.getElementById("membership-plans");
  container.replaceChildren();
  const free = document.createElement("article");
  free.className = "membership-card";
  const freeTitle = document.createElement("h3");
  freeTitle.textContent = "Free";
  const freeText = document.createElement("p");
  freeText.textContent = "$0 · Play chess after registration and sign-in.";
  free.append(freeTitle, freeText);
  container.appendChild(free);
  for (const tier of ["Ruby", "Silver", "Diamond"]) {
    const card = document.createElement("article");
    card.className = "membership-card";
    const heading = document.createElement("h3");
    heading.textContent = tier;
    card.appendChild(heading);
    for (const plan of membershipPlans.filter(item => item.tier === tier)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = `$${plan.amount} / ${plan.interval === "MONTH" ? "month" : "year"}`;
      button.disabled = !plan.available;
      if (!plan.available) button.title = "PayPal Sandbox setup is required";
      button.addEventListener("click", () => startSubscription(plan.key, button));
      card.appendChild(button);
    }
    container.appendChild(card);
  }
}

async function loadMembershipPlans() {
  try {
    const result = await api("/api/membership/plans");
    membershipPlans = result.plans;
    renderMembershipPlans();
  } catch (error) {
    document.getElementById("membership-status").textContent = `Membership plans unavailable: ${error.message}`;
  }
}

async function refreshMembership(status = document.getElementById("membership-status")) {
  const user = currentUser;
  if (!user) {
    status.textContent = "Sign in to view or choose a membership.";
    return;
  }
  status.textContent = "Checking your membership...";
  try {
    const result = await api("/api/membership");
    if (currentUser !== user) return;
    if (!result.membership) {
      status.textContent = "Current membership: Free.";
      return;
    }
    const membership = result.membership;
    if (membership.status === "CREATING") {
      status.textContent = "An earlier checkout could not be confirmed. Contact an administrator before trying again.";
      return;
    }
    status.textContent = `${membership.plan.replace("_", " ")}: ${membership.status.toLowerCase().replaceAll("_", " ")}${membership.verifiedAt ? ` (verified ${membership.verifiedAt})` : ""}.`;
    if (membership.status === "APPROVAL_PENDING" && membership.approvalUrl) {
      const link = document.createElement("a");
      link.href = sandboxApprovalUrl(membership.approvalUrl);
      link.textContent = " Continue PayPal approval";
      status.appendChild(link);
    }
  } catch (error) {
    if (currentUser === user) status.textContent = `Could not verify membership: ${error.message}`;
  }
}

function updateFooterDate(date = new Date()) {
  const footerDate = document.getElementById("footer-date");
  footerDate.textContent = new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(date);
  footerDate.setAttribute("datetime", [
    date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")
  ].join("-"));
}

function openResetLink() {
  const params = new URLSearchParams(location.hash.slice(1));
  if (!params.has("reset") && !params.has("confirm-email")) return;
  const confirmEmail = params.has("confirm-email");
  if (confirmEmail) emailToken = params.get("confirm-email");
  else resetToken = params.get("reset");
  window.history.replaceState(null, "", location.pathname + location.search);
  showAuthView(confirmEmail ? "confirm-email" : "reset");
  if (!accountDialog.open) accountDialog.showModal();
}
if (location.hash === "#membership") {
  const url = new URL(location.href);
  for (const key of ["subscription_id", "ba_token", "token"]) url.searchParams.delete(key);
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}
window.addEventListener("hashchange", () => {
  updateFooterDate();
  openResetLink();
  navigateInside();
});
openResetLink();
updateFooterDate();
loadMembershipPlans();
refreshUser();
