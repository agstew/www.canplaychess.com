const boardOrigin = 'https://chess-matchmaking-production.up.railway.app';
const button = document.getElementById('paBoardAccountButton');
const status = document.getElementById('paBoardAccountStatus');
let boardWindow;
let refreshTimer;
let receivedStatus = false;

function requestStatus() {
  if (!boardWindow || boardWindow.closed) {
    clearInterval(refreshTimer);
    boardWindow = null;
    status.textContent = receivedStatus
      ? `${status.textContent} Reopen the board to refresh.`
      : 'Board window closed. Open it again to connect your account.';
    return;
  }
  boardWindow.postMessage({ type: 'cpc:board-account-request' }, boardOrigin);
}

button.addEventListener('click', () => {
  if (boardWindow && !boardWindow.closed) {
    boardWindow.focus();
    requestStatus();
    return;
  }
  if (typeof window.onlineBoardUrl !== 'function') {
    status.textContent = 'The board link is not ready. Refresh and try again.';
    return;
  }
  const url = new URL(window.onlineBoardUrl());
  if (url.origin !== boardOrigin) {
    status.textContent = 'The board address is invalid.';
    return;
  }
  const params = new URLSearchParams(url.hash.slice(1));
  params.set('admin', '1');
  url.hash = params.toString();
  boardWindow = window.open(url.href, '_blank', 'popup,width=1100,height=850');
  if (!boardWindow) {
    status.textContent = 'The board window was blocked. Allow pop-ups and try again.';
    return;
  }
  receivedStatus = false;
  status.textContent = 'Connecting to the board. Sign in or create a board account there.';
  clearInterval(refreshTimer);
  refreshTimer = setInterval(requestStatus, 3000);
  requestStatus();
});

window.addEventListener('message', event => {
  if (!boardWindow || event.source !== boardWindow || event.origin !== boardOrigin) return;
  if (event.data?.type === 'cpc:board-account-error') {
    status.textContent = 'Could not load the board account. Try again on the board.';
    return;
  }
  if (event.data?.type !== 'cpc:board-account') return;
  if (event.data.guest === true) {
    receivedStatus = true;
    status.textContent = 'Sign in or create a board account in the open board window.';
  } else if (event.data.guest === false && typeof event.data.username === 'string' &&
      Number.isFinite(event.data.rating) && typeof event.data.provisional === 'boolean') {
    receivedStatus = true;
    status.textContent = `Board account: ${event.data.username} · Unofficial rating: ${event.data.rating}${event.data.provisional ? ' (provisional)' : ''}`;
  } else {
    status.textContent = 'The board returned an invalid account response.';
  }
});
