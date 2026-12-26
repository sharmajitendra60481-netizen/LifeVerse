import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type FormEvent } from "react";
import { MapPin, MessageCircle, Mic, MicOff, Phone, PhoneOff, Send, Video, VideoOff, X } from "lucide-react";
import type { CallSignal, DirectMessage, ReceivedCallSignal } from "@lifeverse/shared-types";

export interface CityPlayer { sessionId: string; name: string; position: { x: number; z: number } }
export interface PlayerWaypoint { name: string; position: { x: number; z: number }; playerId?: string }
export interface CommunicationsHandle {
  receiveMessage: (message: DirectMessage) => void;
  receiveSignal: (signal: ReceivedCallSignal) => void;
  openPlayer: (sessionId: string) => void;
}
interface Props {
  players: CityPlayer[];
  connected: boolean;
  localId: string;
  position: { x: number; z: number };
  onTrack: (waypoint: PlayerWaypoint) => void;
  onShareLocation: (to: string) => void;
  sendMessage: (to: string, text: string) => void;
  sendSignal: (signal: CallSignal) => void;
}
interface Session {
  id: string;
  peer: string;
  name: string;
  pc?: RTCPeerConnection;
  stream?: MediaStream;
  offer?: string;
}
type CallPhase = "ringing" | "calling" | "connecting" | "connected";

// Wait for candidates so the existing room transport can carry a complete offer or answer.
function gatherCandidates(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", changed);
      resolve();
    };
    const changed = () => { if (pc.iceGatheringState === "complete") finish(); };
    const timer = setTimeout(finish, 10000);
    pc.addEventListener("icegatheringstatechange", changed);
    changed();
  });
}

function iceServers(): RTCIceServer[] {
  try {
    const configured = JSON.parse(import.meta.env.VITE_ICE_SERVERS || "null");
    if (Array.isArray(configured) && configured.length) return configured;
  } catch { /* use the default discovery server */ }
  return [{ urls: "stun:stun.l.google.com:19302" }];
}

export const PlayerCommunications = forwardRef<CommunicationsHandle, Props>(function PlayerCommunications(
  { players, connected, localId, position, onTrack, onShareLocation, sendMessage, sendSignal }, ref
) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [unread, setUnread] = useState<Record<string, DirectMessage>>({});
  const [focusReply, setFocusReply] = useState(false);
  const [phase, setPhase] = useState<CallPhase | null>(null);
  const [peerName, setPeerName] = useState("");
  const [error, setError] = useState("");
  const [locationMode, setLocationMode] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const session = useRef<Session | null>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const remoteStream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signalRef = useRef(sendSignal);
  signalRef.current = sendSignal;
  const listRef = useRef<HTMLDivElement>(null);
  const replyInput = useRef<HTMLInputElement>(null);

  function cleanup(notify: boolean) {
    const current = session.current;
    session.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (current) {
      if (notify) signalRef.current({ to: current.peer, callId: current.id, kind: current.offer && !current.pc ? "decline" : "end" });
      current.pc?.close();
      current.stream?.getTracks().forEach((track) => track.stop());
    }
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    remoteStream.current = null;
    setPhase(null);
    setMuted(false);
    setCameraOff(false);
  }

  function armTimeout(current: Session) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (session.current === current) {
        cleanup(true);
        setError("Call timed out.");
      }
    }, 45000);
  }

  async function prepare(current: Session) {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined")
      throw new Error("Video calls require HTTPS or localhost and a supported browser.");
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    if (session.current !== current) {
      stream.getTracks().forEach((track) => track.stop());
      return null;
    }
    current.stream = stream;
    if (localVideo.current) localVideo.current.srcObject = stream;
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    current.pc = pc;
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? remoteStream.current ?? new MediaStream();
      if (!event.streams[0] && !stream.getTracks().some((track) => track.id === event.track.id))
        stream.addTrack(event.track);
      remoteStream.current = stream;
      if (remoteVideo.current) {
        remoteVideo.current.srcObject = stream;
        void remoteVideo.current.play().catch(() => { /* Native controls allow manual playback. */ });
      }
    };
    pc.onconnectionstatechange = () => {
      if (session.current !== current) return;
      if (pc.connectionState === "connected") {
        if (timer.current) clearTimeout(timer.current);
        setPhase("connected");
      } else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        cleanup(true);
        setError("Call connection failed. Some networks require a TURN server.");
      }
    };
    return pc;
  }

  async function startCall() {
    const player = players.find((p) => p.sessionId === selected);
    if (!player || session.current) return;
    const current: Session = {
      id: globalThis.crypto?.randomUUID?.() ?? `call_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      peer: player.sessionId, name: player.name,
    };
    session.current = current;
    setPeerName(player.name);
    setPhase("calling");
    setError("");
    armTimeout(current);
    try {
      const pc = await prepare(current);
      if (!pc) return;
      await pc.setLocalDescription(await pc.createOffer());
      await gatherCandidates(pc);
      if (session.current === current && pc.localDescription?.sdp)
        signalRef.current({ to: current.peer, callId: current.id, kind: "offer", sdp: pc.localDescription.sdp });
    } catch (e) {
      if (session.current === current) {
        cleanup(true);
        setError(e instanceof Error ? e.message : "Could not start the call.");
      }
    }
  }

  async function acceptCall() {
    const current = session.current;
    if (!current?.offer) return;
    setPhase("connecting");
    try {
      const pc = await prepare(current);
      if (!pc) return;
      await pc.setRemoteDescription({ type: "offer", sdp: current.offer });
      await pc.setLocalDescription(await pc.createAnswer());
      await gatherCandidates(pc);
      if (session.current === current && pc.localDescription?.sdp)
        signalRef.current({ to: current.peer, callId: current.id, kind: "answer", sdp: pc.localDescription.sdp });
    } catch (e) {
      if (session.current === current) {
        cleanup(true);
        setError(e instanceof Error ? e.message : "Could not accept the call.");
      }
    }
  }

  useImperativeHandle(ref, () => ({
    openPlayer(sessionId) {
      if (players.some((player) => player.sessionId === sessionId)) replyTo(sessionId);
    },
    receiveMessage(message) {
      setMessages((old) => [...old.slice(-199), message]);
      if (message.senderId === localId && message.location) {
        setLocationStatus("Location shared successfully.");
        setLocationMode(false);
      }
      if (message.senderId !== localId) {
        setUnread((old) => ({ ...old, [message.senderId]: message }));
      }
    },
    receiveSignal(signal) {
      if (signal.kind === "offer" && signal.sdp) {
        if (session.current) {
          signalRef.current({ to: signal.from, callId: signal.callId, kind: "decline" });
          return;
        }
        const current: Session = { id: signal.callId, peer: signal.from, name: signal.senderName, offer: signal.sdp };
        session.current = current;
        setPeerName(signal.senderName);
        setSelected(signal.from);
        setOpen(true);
        setError("");
        setPhase("ringing");
        armTimeout(current);
        return;
      }
      const current = session.current;
      if (!current || current.id !== signal.callId || current.peer !== signal.from) return;
      if (signal.kind === "end" || signal.kind === "decline") {
        cleanup(false);
        setError(signal.kind === "decline" ? "Call declined." : "Call ended.");
      } else if (signal.kind === "answer" && signal.sdp && current.pc) {
        setPhase("connecting");
        void current.pc.setRemoteDescription({ type: "answer", sdp: signal.sdp }).catch(() => {
          if (session.current === current) {
            cleanup(true);
            setError("Could not connect the call.");
          }
        });
      }
    },
  }));

  useEffect(() => {
    const current = session.current;
    if (current && !players.some((p) => p.sessionId === current.peer)) {
      cleanup(false);
      setError("Player left the city.");
    }
  }, [players]);

  useEffect(() => () => {
    const current = session.current;
    if (current) {
      signalRef.current({ to: current.peer, callId: current.id, kind: "end" });
      current.pc?.close();
      current.stream?.getTracks().forEach((track) => track.stop());
      session.current = null;
    }
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, selected, open]);

  useEffect(() => {
    if (focusReply && open && replyInput.current) {
      replyInput.current.focus();
      setFocusReply(false);
    }
  }, [focusReply, open, selected]);

  function replyTo(playerId: string) {
    setSelected(playerId);
    setOpen(true);
    setFocusReply(true);
    setUnread((old) => {
      const next = { ...old };
      delete next[playerId];
      return next;
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const draft = drafts[selected]?.trim();
    if (!selected || !draft || !players.some((player) => player.sessionId === selected)) return;
    sendMessage(selected, draft);
    setDrafts((old) => ({ ...old, [selected]: "" }));
  }
  const thread = messages.filter((m) => m.senderId === selected || m.recipientId === selected);
  return (
    <div className="lv-comms lv-hud-interactive">
      {phase === "ringing" && <div className="lv-incoming-call" role="alertdialog" aria-label="Incoming video call">
        <strong><Phone size={18} /> Incoming video call</strong>
        <span>{peerName} is calling you.</span>
        <div className="lv-call-actions">
          <button onClick={() => { setOpen(true); void acceptCall(); }}><Phone size={15} /> Accept</button>
          <button className="lv-call-end" onClick={() => cleanup(true)}><PhoneOff size={15} /> Decline</button>
        </div>
      </div>}
      {Object.values(unread).map((message) => <div className="lv-message-alert" key={message.senderId} role="status">
        <strong>{message.senderName}</strong>
        <span>{message.text}</span>
        <div className="lv-call-actions">
          <button onClick={() => replyTo(message.senderId)}>Reply</button>
          {message.location && <button onClick={() => {
            onTrack({ name: `${message.senderName}'s shared location`, position: message.location! });
            setUnread((old) => { const next = { ...old }; delete next[message.senderId]; return next; });
          }}><MapPin size={15} /> View location</button>}
          <button aria-label="Dismiss message notification" onClick={() => setUnread((old) => {
            const next = { ...old }; delete next[message.senderId]; return next;
          })}><X size={15} /></button>
        </div>
      </div>)}
      <div className="lv-comms-buttons">
        <button className="lv-comms-toggle" onClick={() => setOpen(phase ? true : !open)}><Video size={17} /> Players & calls</button>
        <button onClick={() => { setOpen(true); setLocationMode(true); setLocationStatus(""); }}>
          <MapPin size={17} /> Share location
        </button>
      </div>
      {open && <section className="lv-comms-panel">
        <header><strong>Player communications</strong><button aria-label="Close panel" disabled={!!phase} onClick={() => setOpen(false)}><X size={17} /></button></header>
        {phase && <div className="lv-call-area">
          <div>{phase === "ringing" ? "Incoming call from" : phase === "calling" ? "Calling" : phase === "connecting" ? "Connecting to" : "Connected to"} {peerName}</div>
          <div className="lv-call-videos">
            <video ref={remoteVideo} autoPlay playsInline controls />
            <video ref={localVideo} autoPlay playsInline muted />
          </div>
          <div className="lv-call-actions">
            {phase === "ringing" ? null : <>
              <button aria-label={muted ? "Unmute microphone" : "Mute microphone"} onClick={() => {
                session.current?.stream?.getAudioTracks().forEach((t) => { t.enabled = muted; });
                setMuted(!muted);
              }}>{muted ? <MicOff size={16} /> : <Mic size={16} />}</button>
              <button aria-label={cameraOff ? "Turn camera on" : "Turn camera off"} onClick={() => {
                session.current?.stream?.getVideoTracks().forEach((t) => { t.enabled = cameraOff; });
                setCameraOff(!cameraOff);
              }}>{cameraOff ? <VideoOff size={16} /> : <Video size={16} />}</button>
            </>}
            {phase !== "ringing" && <button className="lv-call-end" onClick={() => cleanup(true)}><PhoneOff size={15} /> End</button>}
          </div>
        </div>}
        {locationMode && <strong>Share your game location with a player</strong>}
        {!connected && <p role="status">Join multiplayer to share your location.</p>}
        <label>Players in this city
          <input placeholder="Find a player by name" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Choose a player</option>
            {players.filter((p) => p.sessionId === selected || p.name.toLowerCase().includes(search.toLowerCase())).map((p) =>
              <option key={p.sessionId} value={p.sessionId}>{p.name} · {Math.round(Math.hypot(p.position.x - position.x, p.position.z - position.z))} m</option>)}
          </select>
        </label>
        <button disabled={!connected || !players.some((p) => p.sessionId === selected)} onClick={() => {
          setLocationStatus("Sending location…");
          onShareLocation(selected);
        }}><MapPin size={15} /> Share my location</button>
        {locationMode && connected && !players.length && <small>Another player must join this room first.</small>}
        {locationStatus && <p role="status">{locationStatus}</p>}
        {selected && players.some((p) => p.sessionId === selected) && <>
          <div className="lv-call-actions">
            <button onClick={() => {
              const player = players.find((p) => p.sessionId === selected);
              if (player) {
                onTrack({ name: player.name, position: player.position, playerId: player.sessionId });
                if (!phase) setOpen(false);
              }
            }}><MapPin size={15} /> Track player</button>
          </div>
          <button disabled={!!phase} onClick={() => void startCall()}><Video size={15} /> Video call</button>
          <div className="lv-direct-list" ref={listRef}>
            {thread.length ? thread.map((m) => <p key={m.id}><b>{m.senderId === selected ? m.senderName : "You"}:</b> {m.text}
              {m.location && <button onClick={() => onTrack({ name: `${m.senderName}'s shared location`, position: m.location! })}><MapPin size={14} /> View location</button>}
            </p>) : <p><MessageCircle size={14} /> No private messages yet.</p>}
          </div>
          <form onSubmit={submit}><input ref={replyInput} placeholder={`Message ${players.find((p) => p.sessionId === selected)?.name ?? "player"}…`} maxLength={180} value={drafts[selected] ?? ""} onChange={(e) => {
            const value = e.target.value;
            setDrafts((old) => ({ ...old, [selected]: value }));
          }} />
            <button aria-label="Send private message"><Send size={15} /></button></form>
        </>}
        {!players.length && <small>Other players will appear when they join this room.</small>}
        {error && <p role="status" className="lv-comms-error">{error}</p>}
      </section>}
    </div>
  );
});
