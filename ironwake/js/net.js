'use strict';
/* Online play: room-code signaling + WebRTC data channel (same scheme as Lunar Lunacy).
   The signaling server only introduces the two browsers; gameplay goes peer-to-peer. */
const NET_CFG = {
  // Ironwake's own room-code signaling worker (server/cloudflare, protocol in server/README.md).
  signal: 'wss://ironwake-signal.steadystategames.workers.dev',
  version: 'ironwake-3',   // bump when the online protocol changes: older builds can't pair with newer ones
  stun: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
};
try { const u = new URLSearchParams(location.search).get('signal'); if (u) NET_CFG.signal = u; } catch (e) { /* ignore */ }

const Net = {
  role: null, room: null, ws: null, pc: null, dc: null, myId: 0, peerId: 0, ice: [], connected: false,
  onStatus: null, onMessage: null, onPeerLeft: null, pingT: null, pendingCands: [],

  status(s, detail) { this.state = s; if (this.onStatus) this.onStatus(s, detail); },

  host() { return this.open('host'); },
  join(code) { return this.open('join', code); },

  open(role, code) {
    this.close(true);
    this.role = role;
    const url = NET_CFG.signal.replace(/\/$/, '') + '/ws?role=' + role + '&v=' + encodeURIComponent(NET_CFG.version) + (code ? '&room=' + encodeURIComponent(code) : '');
    let ws;
    try { ws = new WebSocket(url); } catch (e) { this.status('error', 'Could not reach the room server.'); return; }
    this.ws = ws;
    this.status('connecting');
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } this.onSignal(m); };
    ws.onerror = () => { if (!this.connected) this.status('error', 'Could not reach the room server.'); };
    ws.onclose = () => { clearInterval(this.pingT); if (this.ws === ws) this.ws = null; };
    this.pingT = setInterval(() => this.sig({ t: 'ping' }), 20000);
  },
  sig(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); },

  onSignal(m) {
    switch (m.t) {
      case 'welcome': this.room = m.room; this.myId = m.id; this.status(this.role === 'host' ? 'waiting' : 'pairing', m.room); break;
      case 'ice': this.ice = m.servers || []; break;
      case 'peer': this.peerId = m.id; this.status('pairing'); this.makePeer(this.myId > m.id); break;
      case 'offer': this.onOffer(m); break;
      case 'answer': if (this.pc) this.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).then(() => this.flushCands()).catch(() => {}); break;
      case 'cand': this.addCand(m); break;
      case 'left':
        if (this.connected) { this.connected = false; if (this.onPeerLeft) this.onPeerLeft(); }
        if (this.pc) { this.pc.close(); this.pc = null; this.dc = null; }
        if (this.role === 'host') this.status('waiting', this.room); else this.status('error', 'The host closed the room.');
        break;
      case 'error': {
        const msg = { 'no-room': 'No room with that code.', 'room-taken': 'That room is taken.', 'version': 'That room is running a different version of Ironwake — both players need the latest build.', 'busy': 'The room server is busy — try again shortly.', 'bad-request': 'Bad request.' }[m.msg] || m.msg;
        this.status('error', msg);
        break;
      }
    }
  },

  makePeer(offerer) {
    if (this.pc) this.pc.close();
    const pc = this.pc = new RTCPeerConnection({ iceServers: NET_CFG.stun.concat(this.ice || []) });
    this.pendingCands = [];
    pc.onicecandidate = e => { if (e.candidate) this.sig({ t: 'cand', to: this.peerId, mid: e.candidate.sdpMid, index: e.candidate.sdpMLineIndex, sdp: e.candidate.candidate }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { this.status('error', 'Could not connect to the other player (network blocked).'); }
      if ((pc.connectionState === 'disconnected' || pc.connectionState === 'closed') && this.connected && this.pc === pc) {
        setTimeout(() => { if (this.pc === pc && pc.connectionState !== 'connected' && this.connected) { this.connected = false; if (this.onPeerLeft) this.onPeerLeft(); } }, 4000);
      }
    };
    if (offerer) {
      this.bindChannel(pc.createDataChannel('game', { ordered: true }));
      pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.sig({ t: 'offer', to: this.peerId, sdp: pc.localDescription.sdp })).catch(() => this.status('error', 'WebRTC offer failed.'));
    } else {
      pc.ondatachannel = e => this.bindChannel(e.channel);
    }
  },
  onOffer(m) {
    if (!this.pc) this.makePeer(false);
    const pc = this.pc;
    pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }).then(() => pc.createAnswer()).then(a => pc.setLocalDescription(a))
      .then(() => { this.sig({ t: 'answer', to: this.peerId, sdp: pc.localDescription.sdp }); this.flushCands(); }).catch(() => this.status('error', 'WebRTC answer failed.'));
  },
  addCand(m) {
    const c = { candidate: m.sdp, sdpMid: m.mid, sdpMLineIndex: m.index };
    if (!this.pc || !this.pc.remoteDescription) { this.pendingCands.push(c); return; }
    this.pc.addIceCandidate(c).catch(() => {});
  },
  flushCands() { const l = this.pendingCands; this.pendingCands = []; l.forEach(c => this.pc.addIceCandidate(c).catch(() => {})); },
  bindChannel(dc) {
    this.dc = dc;
    dc.onopen = () => { this.connected = true; this.status('connected'); };
    dc.onclose = () => { if (this.dc === dc && this.connected) { this.connected = false; if (this.onPeerLeft) this.onPeerLeft(); } };
    dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (this.onMessage) this.onMessage(m); };
  },
  send(o) { if (this.dc && this.dc.readyState === 'open') { this.dc.send(JSON.stringify(o)); return true; } return false; },
  buffered() { return this.dc ? this.dc.bufferedAmount : 0; },

  close(silent) {
    clearInterval(this.pingT);
    try { if (this.dc) this.dc.close(); } catch (e) { /* ignore */ }
    try { if (this.pc) this.pc.close(); } catch (e) { /* ignore */ }
    try { if (this.ws) this.ws.close(); } catch (e) { /* ignore */ }
    this.ws = this.pc = this.dc = null; this.connected = false; this.room = null; this.role = null; this.ice = [];
    if (!silent) this.status('idle');
  },
};
