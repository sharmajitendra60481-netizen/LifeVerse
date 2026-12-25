import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, MessageSquare, Send } from "lucide-react";
import type { ChatMessage } from "@lifeverse/shared-types";

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
}

export function ChatPanel({ messages, onSend }: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevCountRef = useRef(messages.length);

  useEffect(() => {
    if (collapsed && messages.length > prevCountRef.current) {
      setUnread((u) => u + (messages.length - prevCountRef.current));
    }
    prevCountRef.current = messages.length;
    if (!collapsed && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, collapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        setCollapsed(false);
        setUnread(0);
        setTimeout(() => inputRef.current?.focus(), 10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft("");
    inputRef.current?.blur();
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
                      <span className="lv-chat-sender" style={{ color: m.senderColor }}>
                        {m.senderName}:
                      </span>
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
              placeholder="Message the city… (Enter)"
              maxLength={180}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="lv-chat-send" aria-label="Send message">
              <Send size={14} />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
