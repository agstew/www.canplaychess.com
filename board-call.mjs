const panel = document.getElementById('board-call');
panel.insertAdjacentHTML('beforeend', `
  <div id="call-intro">
    <p>Call a friend on this board. Both players open Video Chat. The call does not sync chess moves.</p>
    <p>Start or join to use your camera and microphone. Only exchange codes privately with someone you trust. Direct calls may reveal your IP address to them and use Google's STUN service to find a connection.</p>
    <button type="button" class="btn btn-primary" id="call-create">Create invite</button>
    <button type="button" class="btn btn-secondary" id="call-join">Join with code</button>
  </div>
  <div class="call-screen" hidden>
    <video id="call-remote" autoplay playsinline hidden aria-label="Other player"></video>
    <video id="call-local" autoplay muted playsinline aria-label="Your preview"></video>
  </div>
  <p id="call-status" role="status"></p>
  <div id="call-send" hidden>
    <label><span id="call-label"></span>
      <textarea id="call-output" readonly rows="2" spellcheck="false" autocomplete="off"></textarea>
    </label>
    <button type="button" class="btn btn-secondary" id="call-copy">Copy code</button>
  </div>
  <div id="call-receive" hidden>
    <label><span id="call-prompt"></span>
      <textarea id="call-input" rows="2" maxlength="65536" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
    </label>
    <button type="button" class="btn btn-primary" id="call-submit"></button>
  </div>
  <button type="button" class="btn btn-primary" id="call-resume" hidden>Play video and sound</button>
  <div id="call-devices" hidden>
    <button type="button" class="btn btn-secondary" id="call-audio">Mute</button>
    <button type="button" class="btn btn-secondary" id="call-video">Camera off</button>
  </div>
  <button type="button" class="btn btn-danger" id="call-end" hidden>End call</button>`);

const ui = id => document.getElementById(`call-${id}`);
const status = text => { ui('status').textContent = text; };
const screenBox = panel.querySelector('.call-screen');
const board = document.getElementById('activeBoardWrapper');
const arena = document.getElementById('tab-arena');
let call;
let timer;

function end(message) {
  const old = call;
  call = null;
  clearTimeout(timer);
  old?.stream?.getTracks().forEach(track => track.stop());
  old?.peer?.close();
  for (const id of ['local', 'remote']) ui(id).srcObject = null;
  for (const id of ['remote', 'send', 'receive', 'resume', 'devices', 'end']) ui(id).hidden = true;
  screenBox.hidden = true;
  ui('input').value = ui('output').value = '';
  ui('intro').hidden = false;
  ui('copy').textContent = 'Copy code';
  ui('audio').textContent = 'Mute';
  ui('video').textContent = 'Camera off';
  status(message);
}

function receive(type) {
  ui('receive').hidden = false;
  ui('prompt').textContent = type === 'offer' ? 'Paste the invite code' : 'Paste the answer code';
  ui('submit').textContent = type === 'offer' ? 'Join and create answer' : 'Connect';
  ui('input').focus();
}

function decode(text, expected) {
  const prefix = expected === 'offer' ? 'CPC-invite-' : 'CPC-answer-';
  const code = text.replace(/\s/g, '');
  if (!code.startsWith(prefix)) return null;
  let sdp;
  try {
    sdp = atob(code.slice(prefix.length));
  } catch (error) {
    if (error.name === 'InvalidCharacterError') return null;
    throw error;
  }
  if (!sdp.startsWith('v=0\r\n') || !/^m=audio /m.test(sdp) || !/^m=video /m.test(sdp) ||
      !/^a=fingerprint:/m.test(sdp) || !/^a=candidate:/m.test(sdp)) return null;
  return { type: expected, sdp };
}

async function playRemote(session) {
  try {
    await ui('remote').play();
    if (call === session) ui('resume').hidden = true;
  } catch (error) {
    if (call !== session) return;
    ui('resume').hidden = false;
    status(`Playback paused: ${error.message}`);
  }
}

function waitForConnection(session) {
  clearTimeout(timer);
  status('Connecting…');
  timer = setTimeout(() => {
    if (call === session) end('Could not connect directly. Try another network and create a new invite.');
  }, 45000);
}

async function start(offer) {
  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
    status('Video Chat requires HTTPS and a browser with camera and WebRTC support.');
    return;
  }
  const session = {};
  call = session;
  ui('intro').hidden = ui('receive').hidden = true;
  ui('end').hidden = false;
  ui('input').value = '';
  status('Allow camera and microphone access to continue.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    if (call !== session) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    session.stream = stream;
    ui('local').muted = true;
    ui('local').srcObject = stream;
    screenBox.hidden = ui('devices').hidden = false;
    status('Preparing your code…');
    const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    session.peer = peer;
    for (const track of stream.getTracks()) {
      peer.addTrack(track, stream);
      track.onended = () => {
        if (call === session) end('Camera or microphone disconnected.');
      };
    }
    peer.ontrack = ({ streams }) => {
      if (call !== session || !streams[0]) return;
      ui('remote').srcObject = streams[0];
      ui('remote').hidden = false;
      playRemote(session);
    };
    const monitor = channel => {
      channel.onclose = () => {
        if (call === session) end('The other player left the call.');
      };
    };
    if (offer) peer.ondatachannel = event => monitor(event.channel);
    else monitor(peer.createDataChannel('call-status'));
    peer.onconnectionstatechange = () => {
      if (call !== session) return;
      if (peer.connectionState === 'connected') {
        clearTimeout(timer);
        ui('send').hidden = ui('receive').hidden = true;
        ui('output').value = ui('input').value = '';
        status('Connected');
      } else if (peer.connectionState === 'disconnected') {
        waitForConnection(session);
      } else if (peer.connectionState === 'failed') {
        end('Direct connection failed. Try another network or use FaceTime in Player Admin.');
      }
    };
    // Both codes must contain all candidates because there is no signaling server.
    peer.onicegatheringstatechange = () => {
      if (call !== session || peer.iceGatheringState !== 'complete' || peer.connectionState === 'connected') return;
      const sdp = peer.localDescription.sdp;
      if (!/^a=candidate:/m.test(sdp)) return end('No direct network address available. Try another network.');
      clearTimeout(timer);
      ui('output').value = (offer ? 'CPC-answer-' : 'CPC-invite-') + btoa(sdp);
      ui('label').textContent = offer ? 'Your answer code' : 'Your invite code';
      ui('send').hidden = false;
      status(offer ? 'Send this answer privately. Wait for the host to connect.' : 'Send this invite privately. Paste the answer below.');
      if (!offer) receive('answer');
      timer = setTimeout(() => end('Code expired. Start a new call.'), 300000);
    };
    timer = setTimeout(() => end('Network setup timed out. Please try again.'), 30000);
    if (offer) await peer.setRemoteDescription(offer);
    if (call === session) await peer.setLocalDescription(offer ? await peer.createAnswer() : await peer.createOffer());
  } catch (error) {
    if (call !== session) return;
    end(error.name === 'NotAllowedError' ? 'Camera and microphone permission is required. Check your browser settings.' : `Could not start call: ${error.message}`);
  }
}

ui('create').onclick = () => start(null);
ui('join').onclick = () => {
  ui('intro').hidden = true;
  ui('end').hidden = false;
  status('Joining will request your camera and microphone.');
  receive('offer');
};
ui('submit').onclick = async () => {
  const session = call;
  const description = decode(ui('input').value, session ? 'answer' : 'offer');
  if (!description) return status(`Paste the complete ${session ? 'answer' : 'invite'} code from your friend.`);
  if (!session) return start(description);
  ui('receive').hidden = true;
  try {
    await session.peer.setRemoteDescription(description);
    if (session === call && session.peer.connectionState !== 'connected') waitForConnection(session);
  } catch (error) {
    if (session !== call) return;
    status(`Answer not accepted: ${error.message}`);
    receive('answer');
  }
};
ui('copy').onclick = async () => {
  const output = ui('output');
  output.select();
  try {
    await navigator.clipboard.writeText(output.value);
    if (!ui('send').hidden) ui('copy').textContent = 'Copied';
  } catch {
    status('Copy the selected code manually with Copy or Ctrl/Cmd+C.');
  }
};
for (const kind of ['audio', 'video']) {
  ui(kind).onclick = () => {
    const track = call.stream.getTracks().find(t => t.kind === kind);
    track.enabled = !track.enabled;
    ui(kind).textContent = kind === 'audio' ? (track.enabled ? 'Mute' : 'Unmute') : (track.enabled ? 'Camera off' : 'Camera on');
  };
}
ui('resume').onclick = () => playRemote(call);
ui('end').onclick = () => end('Call ended.');
panel.ontoggle = () => { if (!panel.open) end(''); };
const observer = new MutationObserver(() => {
  if (arena.hidden || !arena.classList.contains('active') || !board.classList.contains('board-page-mode')) {
    panel.open = false;
    end('');
  }
});
for (const node of [arena, board]) observer.observe(node, { attributes: true, attributeFilter: ['class', 'hidden'] });
window.addEventListener('pagehide', () => end(''));
