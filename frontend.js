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
const defaultSettings = { boardTheme: "blue", showLegal: true, showCoordinates: false, sound: false };
let currentUser = null;
let resetToken = null;
let emailToken = null;
let playerSettings = null;
let gameScriptPromise = null;
let gameReady = false;
let userRevision = 0;
let membershipPlans = [];

function setMenuOpen(open) {
  siteMenu.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}

menuToggle.addEventListener("click", () => setMenuOpen(siteMenu.hidden));
siteMenu.addEventListener("click", event => {
  if (event.target.closest("a")) setMenuOpen(false);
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
  showAuthView("login");
  if (currentUser) {
    accountMessage.textContent = `Signed in as ${currentUser.email}. Use the menu to sign out.`;
    document.getElementById("login-form").hidden = true;
  }
  accountDialog.showModal();
});
document.getElementById("player-open").addEventListener("click", () => {
  setMenuOpen(false);
  accountOpen.click();
});
document.getElementById("settings-open").addEventListener("click", () => {
  if (!currentUser) return;
  setMenuOpen(false);
  document.getElementById("settings-email").textContent = currentUser.email;
  document.getElementById("settings-role").textContent = currentUser.role;
  settingsDialog.showModal();
});
document.getElementById("settings-logout").addEventListener("click", () => logoutButton.click());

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
  currentUser = user;
  playerSettings = null;
  settingsMessage.textContent = "";
  settingsForm.querySelector('[type="submit"]').disabled = true;
  if (settingsDialog.open) settingsDialog.close();
  document.getElementById("change-email-form").reset();
  document.getElementById("change-password-form").reset();
  if (gameReady) setGamePreferences(defaultSettings);
  accountOpen.textContent = user ? "My account" : "Sign in";
  menuToggle.hidden = !user;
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
    playGateMessage.textContent = "Create an account or sign in to play chess.";
    return;
  }
  playGateMessage.textContent = "Loading your game...";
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
  Promise.all([gameScriptPromise, api("/api/settings")]).then(([, result]) => {
    if (revision !== userRevision) return;
    if (result.userId !== user.id) throw new Error("Your session changed. Please sign in again.");
    playerSettings = result.settings;
    for (const key of ["showLegal", "showCoordinates", "sound"]) settingsForm.elements[key].checked = playerSettings[key];
    settingsForm.elements.boardTheme.value = playerSettings.boardTheme;
    settingsForm.querySelector('[type="submit"]').disabled = false;
    setGamePreferences(playerSettings);
    resetGame();
    playGate.hidden = true;
    gameContent.hidden = false;
  }).catch(error => {
    if (revision !== userRevision) return;
    playGateMessage.textContent = error.message;
    settingsMessage.textContent = `Preferences could not be loaded: ${error.message}`;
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
  if (!user) return false;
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
  const values = settingsForm.elements;
  const settings = { boardTheme: values.boardTheme.value, showLegal: values.showLegal.checked,
    showCoordinates: values.showCoordinates.checked, sound: values.sound.checked };
  const button = settingsForm.querySelector('[type="submit"]');
  button.disabled = true;
  settingsMessage.textContent = "Saving preferences...";
  try {
    const result = await api("/api/settings", { method: "POST", body: JSON.stringify({ userId: user.id, ...settings }) });
    if (currentUser !== user || result.userId !== user.id) return;
    playerSettings = result.settings;
    setGamePreferences(playerSettings);
    settingsMessage.textContent = "Preferences saved.";
  } catch (error) {
    if (currentUser === user) settingsMessage.textContent = error.message;
  } finally {
    if (currentUser === user) button.disabled = false;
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
  freeText.textContent = "$0 · Registered players can play chess.";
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

async function refreshMembership() {
  const status = document.getElementById("membership-status");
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
window.addEventListener("hashchange", openResetLink);
openResetLink();
loadMembershipPlans();
refreshUser();
