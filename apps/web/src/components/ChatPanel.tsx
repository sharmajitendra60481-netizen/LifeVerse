import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, MessageSquare, Send } from "lucide-react";
import type { ChatMessage } from "@lifeverse/shared-types";
import { NETWORK_CONFIG } from "@lifeverse/game-config";

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  localId?: string;
  onReply?: (sessionId: string) => void;
  connected: boolean;
  shortcutsEnabled?: boolean;
}

export function ChatPanel({ messages, onSend, localId, onReply, connected, shortcutsEnabled = true }: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastMessageId = useRef(messages.at(-1)?.id);
  const lastSentAt = useRef(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const newest = messages.at(-1)?.id;
    if (collapsed && newest && newest !== lastMessageId.current) {
      setUnread((u) => u + 1);
    }
    lastMessageId.current = newest;
    if (!collapsed && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, collapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (shortcutsEnabled && connected && !e.defaultPrevented && !e.repeat && e.key === "Enter" &&
          (active === document.body || active?.tagName === "CANVAS")) {
        e.preventDefault();
        setCollapsed(false);
        setUnread(0);
        setTimeout(() => inputRef.current?.focus(), 10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcutsEnabled, connected]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !connected) return;
    const now = Date.now();
    if (now - lastSentAt.current < NETWORK_CONFIG.CHAT_MIN_INTERVAL_MS + 100) {
      setNotice("Please wait a moment before sending again.");
      return;
    }
    lastSentAt.current = now;
    setNotice("");
    onSend(text);
    setDraft("");
    inputRef.current?.focus();
  };

  return (
    <div className="lv-chat-wrap lv-hud-interactive">
      <div
        className="lv-chat-header"
        onClick={() => {
          setCollapsed((c) => {
            if (c) setUnread(0);
            return !c;
          });
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <MessageSquare size={14} color="#22d3ee" />
          City Chat
          {collapsed && unread > 0 && (
            <span
              style={{
                background: "#22d3ee",
                color: "#06101f",
                borderRadius: 999,
                padding: "1px 6px",
                fontSize: 10,
                fontWeight: 800,
              }}
            >
              {unread}
            </span>
          )}
        </span>
        {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </div>

      {!collapsed && (
        <>
          <div className="lv-chat-list" ref={listRef}>
            {messages.length === 0 ? (
              <div className="lv-chat-msg system">Say hi to players around the city! Press Enter to chat.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`lv-chat-msg ${m.kind === "system" ? "system" : ""}`}>
                  {m.kind === "chat" ? (
                    <>
                      {onReply && m.sessionId !== localId ? (
                        <button type="button" className="lv-chat-reply-name" style={{ color: m.senderColor }}
                          title={`Reply privately to ${m.senderName}`} onClick={() => onReply(m.sessionId)}>
                          {m.senderName}:
                        </button>
                      ) : <span className="lv-chat-sender" style={{ color: m.senderColor }}>{m.senderName}:</span>}
                      <span>{m.text}</span>
                    </>
                  ) : (
                    <span>{m.text}</span>
                  )}
                </div>
              ))
            )}
          </div>

          <form className="lv-chat-form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              className="lv-chat-input"
              placeholder={connected ? "Message the city… (Enter)" : "Join multiplayer to chat"}
              disabled={!connected}
              maxLength={180}
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setNotice(""); }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  inputRef.current?.blur();
                }
              }}
            />
            <button type="submit" className="lv-chat-send" aria-label="Send message" disabled={!connected}>
              <Send size={14} />
            </button>
          </form>
          {notice && <div className="lv-chat-msg system" role="status">{notice}</div>}
          {!connected && <div className="lv-chat-msg system">City Chat is available in multiplayer.</div>}
        </>
      )}
    </div>
  );
}
