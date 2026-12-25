import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Award,
  Bell,
  Camera,
  Flag,
  Heart,
  LogOut,
  MessageCircle,
  Send,
  ShieldBan,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AVATAR_COLORS } from "@lifeverse/game-config";
import type {
  AchievementDef,
  LeaderboardEntry,
  PostComment,
  PostTag,
  SocialNotification,
  SocialPost,
  UserProfile,
} from "@lifeverse/shared-types";
import { setStoredToken, socialApi } from "../services/api";

export type SocialTab = "feed" | "share" | "leaderboard" | "achievements" | "profile";

interface SocialHubProps {
  open: boolean;
  initialTab: SocialTab;
  currentUser: UserProfile | null;
  currentZone: string;
  pendingSnapshot: string | null;
  onCaptureSnapshot: () => string | null;
  onClearPendingSnapshot: () => void;
  onUserChange: (user: UserProfile | null) => void;
  onToast: (text: string) => void;
  onClose: () => void;
}

const POST_TAGS: PostTag[] = ["City", "Parkour", "Supercar", "Bike", "Arena", "Social"];

function timeAgo(iso: string): string {
  const sec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function SocialHub({
  open,
  initialTab,
  currentUser,
  currentZone,
  pendingSnapshot,
  onCaptureSnapshot,
  onClearPendingSnapshot,
  onUserChange,
  onToast,
  onClose,
}: SocialHubProps) {
  const [tab, setTab] = useState<SocialTab>(initialTab);
  const [feedMode, setFeedMode] = useState<"explore" | "following">("explore");
  const [feedTag, setFeedTag] = useState<PostTag | "">("");
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [expandedComments, setExpandedComments] = useState<Record<string, PostComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const [caption, setCaption] = useState("");
  const [postTag, setPostTag] = useState<PostTag>("City");
  const [snapshot, setSnapshot] = useState<string | null>(pendingSnapshot);
  const [posting, setPosting] = useState(false);

  const [lbSort, setLbSort] = useState<"xp" | "parkour" | "drones">("xp");
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [achievements, setAchievements] = useState<AchievementDef[]>([]);
  const [creators, setCreators] = useState<UserProfile[]>([]);
  const [notifications, setNotifications] = useState<SocialNotification[]>([]);

  // Auth form state
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bioDraft, setBioDraft] = useState(currentUser?.bio ?? "");
  const [nameDraft, setNameDraft] = useState(currentUser?.displayName ?? "");
  const [colorDraft, setColorDraft] = useState(currentUser?.avatarColor ?? AVATAR_COLORS[0].hex);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (pendingSnapshot) {
      setSnapshot(pendingSnapshot);
      setTab("share");
    }
  }, [pendingSnapshot]);

  useEffect(() => {
    if (currentUser) {
      setBioDraft(currentUser.bio);
      setNameDraft(currentUser.displayName);
      setColorDraft(currentUser.avatarColor);
    }
  }, [currentUser]);

  const loadFeed = useCallback(async () => {
    try {
      const res = await socialApi.getFeed(feedMode, feedTag);
      setPosts(res.posts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load feed");
    }
  }, [feedMode, feedTag]);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await socialApi.getLeaderboard(lbSort);
      setLeaderboard(res.entries);
    } catch {
      // ignore
    }
  }, [lbSort]);

  const loadAchievements = useCallback(async () => {
    try {
      const res = await socialApi.getAchievements();
      setAchievements(res.achievements);
    } catch {
      // ignore
    }
  }, []);

  const loadProfileData = useCallback(async () => {
    try {
      const uRes = await socialApi.listUsers();
      setCreators(uRes.users);
      if (currentUser) {
        const nRes = await socialApi.getNotifications();
        setNotifications(nRes.notifications);
      }
    } catch {
      // ignore
    }
  }, [currentUser]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (tab === "feed") void loadFeed();
    else if (tab === "leaderboard") void loadLeaderboard();
    else if (tab === "achievements") void loadAchievements();
    else if (tab === "profile") void loadProfileData();
  }, [open, tab, loadFeed, loadLeaderboard, loadAchievements, loadProfileData]);

  if (!open) return null;

  const ensureAuth = async (): Promise<UserProfile | null> => {
    if (currentUser) return currentUser;
    setTab("profile");
    setError("Sign in or click Quick Guest Profile to interact.");
    return null;
  };

  const handleToggleLike = async (post: SocialPost) => {
    if (!(await ensureAuth())) return;
    try {
      const res = await socialApi.toggleLike(post.id);
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likedByMe: res.liked, likesCount: res.likesCount } : p))
      );
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Could not react");
    }
  };

  const handleToggleComments = async (postId: string) => {
    if (expandedComments[postId]) {
      setExpandedComments((prev) => {
        const copy = { ...prev };
        delete copy[postId];
        return copy;
      });
      return;
    }
    try {
      const res = await socialApi.getComments(postId);
      setExpandedComments((prev) => ({ ...prev, [postId]: res.comments }));
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (postId: string, e: FormEvent) => {
    e.preventDefault();
    if (!(await ensureAuth())) return;
    const text = (commentDrafts[postId] ?? "").trim();
    if (!text) return;
    try {
      const res = await socialApi.addComment(postId, text);
      setExpandedComments((prev) => ({ ...prev, [postId]: [...(prev[postId] ?? []), res.comment] }));
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Comment failed");
    }
  };

  const handleFollow = async (targetId: string) => {
    if (!(await ensureAuth())) return;
    try {
      const res = await socialApi.toggleFollow(targetId);
      setPosts((prev) =>
        prev.map((p) => (p.authorId === targetId ? { ...p, authorFollowedByMe: res.following } : p))
      );
      setCreators((prev) =>
        prev.map((u) => (u.id === targetId ? { ...u, isFollowing: res.following, followersCount: res.target.followersCount } : u))
      );
      onToast(res.following ? `Following ${res.target.displayName}!` : `Unfollowed ${res.target.displayName}`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Action failed");
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await socialApi.deletePost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onToast("Post deleted.");
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Delete failed");
    }
  };

  const handleReportPost = async (postId: string) => {
    if (!(await ensureAuth())) return;
    try {
      const res = await socialApi.report("post", postId, "Flagged by community member");
      onToast(res.message);
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Report failed");
    }
  };

  const handleBlockUser = async (userId: string, name: string) => {
    if (!(await ensureAuth())) return;
    try {
      const res = await socialApi.toggleBlock(userId);
      onToast(res.blocked ? `Blocked ${name}` : `Unblocked ${name}`);
      void loadProfileData();
      void loadFeed();
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Failed");
    }
  };

  const handlePublishPost = async (e: FormEvent) => {
    e.preventDefault();
    if (!(await ensureAuth())) return;
    if (!caption.trim() && !snapshot) {
      setError("Write a caption or snap a 3D screenshot first!");
      return;
    }
    setPosting(true);
    setError(null);
    try {
      const res = await socialApi.createPost({
        caption: caption.trim(),
        tag: postTag,
        zone: currentZone,
        imageDataUrl: snapshot,
      });
      setCaption("");
      setSnapshot(null);
      onClearPendingSnapshot();
      onUserChange(res.profile);
      setPosts((prev) => [res.post, ...prev]);
      setTab("feed");
      onToast(`Moment shared! +${res.xpGained} XP${res.unlockedAchievements.length ? ` • ${res.unlockedAchievements[0].icon} ${res.unlockedAchievements[0].title}` : ""}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPosting(false);
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const session =
        authMode === "register"
          ? await socialApi.register({ email, password, displayName: displayName || "Explorer", avatarColor: colorDraft })
          : await socialApi.login({ email, password });
      setStoredToken(session.token);
      onUserChange(session.user);
      setEmail("");
      setPassword("");
      onToast(`Welcome, ${session.user.displayName}!`);
      void loadProfileData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auth failed");
    }
  };

  const handleQuickGuest = async () => {
    setError(null);
    try {
      const name = displayName.trim() || localStorage.getItem("lifeverse.name") || "Explorer";
      const color = localStorage.getItem("lifeverse.color") || colorDraft;
      const session = await socialApi.guest({ displayName: name, avatarColor: color });
      setStoredToken(session.token);
      onUserChange(session.user);
      onToast(`Signed in as ${session.user.displayName}! (+50 XP)`);
      void loadProfileData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create guest profile");
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await socialApi.updateMe({ displayName: nameDraft, bio: bioDraft, avatarColor: colorDraft });
      onUserChange(res.user);
      localStorage.setItem("lifeverse.name", res.user.displayName);
      localStorage.setItem("lifeverse.color", res.user.avatarColor);
      onToast("Profile updated!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleLogout = async () => {
    try {
      await socialApi.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    onUserChange(null);
    onToast("Signed out.");
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="lv-social-backdrop" onClick={onClose}>
      <div className="lv-social-drawer" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="lv-social-head">
          <div>
            <h2>LIFEVERSE Social</h2>
            <div className="lv-social-sub">
              {currentUser ? (
                <>
                  <span style={{ color: currentUser.avatarColor, fontWeight: 700 }}>{currentUser.displayName}</span> • Lv {currentUser.level} • {currentUser.xp} XP
                </>
              ) : (
                "Feed • Share 3D Moments • Leaderboard • Friends"
              )}
            </div>
          </div>
          <button type="button" className="lv-icon-btn" onClick={onClose} aria-label="Close Social Hub">
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="lv-social-tabs">
          <button type="button" className={tab === "feed" ? "active" : ""} onClick={() => setTab("feed")}>
            <Users size={13} /> Feed
          </button>
          <button type="button" className={tab === "share" ? "active" : ""} onClick={() => setTab("share")}>
            <Camera size={13} /> Share
          </button>
          <button type="button" className={tab === "leaderboard" ? "active" : ""} onClick={() => setTab("leaderboard")}>
            <Trophy size={13} /> Ranks
          </button>
          <button type="button" className={tab === "achievements" ? "active" : ""} onClick={() => setTab("achievements")}>
            <Award size={13} /> Badges
          </button>
          <button type="button" className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}>
            <Bell size={13} /> Profile {unreadCount > 0 ? `(${unreadCount})` : ""}
          </button>
        </div>

        {error && <div className="lv-error-box" style={{ margin: "8px 14px 0" }}>{error}</div>}

        <div className="lv-social-body">
          {/* FEED TAB */}
          {tab === "feed" && (
            <div>
              <div className="lv-filter-row">
                <button type="button" className={`lv-chip ${feedMode === "explore" ? "active" : ""}`} onClick={() => setFeedMode("explore")}>
                  Explore
                </button>
                <button type="button" className={`lv-chip ${feedMode === "following" ? "active" : ""}`} onClick={() => setFeedMode("following")}>
                  Following
                </button>
                <select className="lv-select" value={feedTag} onChange={(e) => setFeedTag(e.target.value as PostTag | "")}>
                  <option value="">All Tags</option>
                  {POST_TAGS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              {posts.length === 0 ? (
                <div className="lv-empty-state">No moments here yet. Snap a screenshot from the city and be the first to post!</div>
              ) : (
                posts.map((post) => (
                  <div key={post.id} className="lv-post-card">
                    <div className="lv-post-head">
                      <div className="lv-avatar-dot" style={{ background: post.authorColor }}>
                        {post.authorName.slice(0, 1).toUpperCase()}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="lv-post-author">
                          {post.authorName} <span className="lv-lv-tag">Lv {post.authorLevel}</span>
                        </div>
                        <div className="lv-post-meta">
                          @{post.authorUsername} • {post.zone} • {timeAgo(post.createdAt)}
                        </div>
                      </div>
                      {currentUser?.id !== post.authorId && (
                        <button type="button" className="lv-mini-btn" onClick={() => void handleFollow(post.authorId)}>
                          <UserPlus size={12} /> {post.authorFollowedByMe ? "Following" : "Follow"}
                        </button>
                      )}
                      {currentUser?.id === post.authorId && (
                        <button type="button" className="lv-mini-btn danger" onClick={() => void handleDeletePost(post.id)} title="Delete post">
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>

                    {post.imageUrl && (
                      <img src={post.imageUrl} alt={post.caption} className="lv-post-img" loading="lazy" />
                    )}

                    <div className="lv-post-caption">
                      <span className="lv-post-tag">#{post.tag}</span> {post.caption}
                    </div>

                    <div className="lv-post-actions">
                      <button
                        type="button"
                        className={`lv-action-btn ${post.likedByMe ? "liked" : ""}`}
                        onClick={() => void handleToggleLike(post)}
                      >
                        <Heart size={14} fill={post.likedByMe ? "#f43f5e" : "none"} /> {post.likesCount}
                      </button>
                      <button type="button" className="lv-action-btn" onClick={() => void handleToggleComments(post.id)}>
                        <MessageCircle size={14} /> {post.commentsCount}
                      </button>
                      {currentUser?.id !== post.authorId && (
                        <button type="button" className="lv-action-btn" style={{ marginLeft: "auto" }} onClick={() => void handleReportPost(post.id)} title="Report post">
                          <Flag size={13} />
                        </button>
                      )}
                    </div>

                    {expandedComments[post.id] && (
                      <div className="lv-comments-box">
                        {expandedComments[post.id].map((c) => (
                          <div key={c.id} className="lv-comment-item">
                            <span style={{ color: c.authorColor, fontWeight: 700 }}>{c.authorName}:</span> {c.text}
                          </div>
                        ))}
                        <form className="lv-comment-form" onSubmit={(e) => void handleAddComment(post.id, e)}>
                          <input
                            className="lv-chat-input"
                            placeholder="Write a comment…"
                            value={commentDrafts[post.id] ?? ""}
                            onChange={(e) => setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                          />
                          <button type="submit" className="lv-chat-send"><Send size={13} /></button>
                        </form>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* SHARE MOMENT TAB */}
          {tab === "share" && (
            <form onSubmit={(e) => void handlePublishPost(e)} className="lv-share-form">
              <div className="lv-snap-box">
                {snapshot ? (
                  <img src={snapshot} alt="3D Snapshot" className="lv-snap-preview" />
                ) : (
                  <div className="lv-snap-empty">
                    <Camera size={28} color="#67e8f9" />
                    <span>Capture your live 3D view right now!</span>
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button
                    type="button"
                    className="lv-secondary-btn"
                    onClick={() => {
                      const img = onCaptureSnapshot();
                      if (img) setSnapshot(img);
                      else onToast("Could not capture canvas.");
                    }}
                  >
                    <Camera size={14} style={{ marginRight: 5, verticalAlign: "middle" }} />
                    {snapshot ? "Retake 3D Snap" : "Capture 3D Screenshot"}
                  </button>
                  {snapshot && (
                    <button type="button" className="lv-danger-btn" style={{ flex: "0 0 auto" }} onClick={() => setSnapshot(null)}>
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <label className="lv-field-label">Caption</label>
              <textarea
                className="lv-input"
                rows={3}
                maxLength={400}
                placeholder={`What's happening in ${currentZone}?`}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />

              <label className="lv-field-label" style={{ marginTop: 10 }}>Category Tag</label>
              <div className="lv-filter-row">
                {POST_TAGS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`lv-chip ${postTag === t ? "active" : ""}`}
                    onClick={() => setPostTag(t)}
                  >
                    #{t}
                  </button>
                ))}
              </div>

              <button type="submit" className="lv-primary-btn" style={{ marginTop: 14 }} disabled={posting}>
                {posting ? "Publishing…" : "Publish Moment (+35 XP)"}
              </button>
            </form>
          )}

          {/* LEADERBOARD TAB */}
          {tab === "leaderboard" && (
            <div>
              <div className="lv-filter-row">
                <button type="button" className={`lv-chip ${lbSort === "xp" ? "active" : ""}`} onClick={() => setLbSort("xp")}>Top XP</button>
                <button type="button" className={`lv-chip ${lbSort === "parkour" ? "active" : ""}`} onClick={() => setLbSort("parkour")}>Parkour Time</button>
                <button type="button" className={`lv-chip ${lbSort === "drones" ? "active" : ""}`} onClick={() => setLbSort("drones")}>Drone Kills</button>
              </div>
              {leaderboard.map((entry) => (
                <div key={entry.id} className="lv-lb-row">
                  <div className="lv-lb-rank">{entry.rank === 1 ? "🥇" : entry.rank === 2 ? "🥈" : entry.rank === 3 ? "🥉" : `#${entry.rank}`}</div>
                  <div className="lv-avatar-dot" style={{ background: entry.avatarColor }}>{entry.displayName.slice(0, 1).toUpperCase()}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{entry.displayName} <span className="lv-lv-tag">Lv {entry.level}</span></div>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>@{entry.username}</div>
                  </div>
                  <div className="lv-lb-stat">
                    {lbSort === "xp" && `${entry.xp} XP`}
                    {lbSort === "drones" && `${entry.dronesDestroyed} kills`}
                    {lbSort === "parkour" && (entry.bestParkourMs ? `${(entry.bestParkourMs / 1000).toFixed(2)}s` : "—")}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ACHIEVEMENTS TAB */}
          {tab === "achievements" && (
            <div className="lv-ach-grid">
              {achievements.map((a) => (
                <div key={a.id} className={`lv-ach-card ${a.unlocked ? "unlocked" : ""}`}>
                  <div className="lv-ach-icon">{a.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div className="lv-ach-title">{a.title}</div>
                    <div className="lv-ach-desc">{a.description}</div>
                    <div className="lv-ach-xp">+{a.xpReward} XP {a.unlocked ? "• UNLOCKED" : "• Locked"}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PROFILE & CREATORS TAB */}
          {tab === "profile" && (
            <div>
              {!currentUser ? (
                <div className="lv-post-card">
                  <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                    <button type="button" className={`lv-chip ${authMode === "register" ? "active" : ""}`} onClick={() => setAuthMode("register")}>
                      Create Account
                    </button>
                    <button type="button" className={`lv-chip ${authMode === "login" ? "active" : ""}`} onClick={() => setAuthMode("login")}>
                      Sign In
                    </button>
                  </div>
                  <form onSubmit={(e) => void handleAuthSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {authMode === "register" && (
                      <input className="lv-input" placeholder="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                    )}
                    <input className="lv-input" placeholder={authMode === "login" ? "Email or username" : "Email address"} value={email} onChange={(e) => setEmail(e.target.value)} />
                    <input className="lv-input" type="password" placeholder="Password (min 4 chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
                    <button type="submit" className="lv-primary-btn">{authMode === "register" ? "Create LIFEVERSE Account" : "Sign In"}</button>
                  </form>
                  <button type="button" className="lv-secondary-btn" style={{ width: "100%", marginTop: 8 }} onClick={() => void handleQuickGuest()}>
                    ⚡ One-Click Guest Profile (Instant XP & Posts)
                  </button>
                </div>
              ) : (
                <>
                  <div className="lv-post-card">
                    <div className="lv-stats-row">
                      <div><strong>{currentUser.postsCount}</strong><span>Posts</span></div>
                      <div><strong>{currentUser.followersCount}</strong><span>Followers</span></div>
                      <div><strong>{currentUser.followingCount}</strong><span>Following</span></div>
                      <div><strong>{currentUser.dronesDestroyed}</strong><span>Drones</span></div>
                    </div>
                    <form onSubmit={(e) => void handleSaveProfile(e)} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
                      <input className="lv-input" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Display Name" />
                      <textarea className="lv-input" rows={2} value={bioDraft} onChange={(e) => setBioDraft(e.target.value)} placeholder="Write your bio…" />
                      <div style={{ display: "flex", gap: 6 }}>
                        {AVATAR_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className={`lv-swatch ${colorDraft === c.hex ? "selected" : ""}`}
                            style={{ background: c.hex, width: 24, height: 24 }}
                            onClick={() => setColorDraft(c.hex)}
                          />
                        ))}
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="submit" className="lv-primary-btn" style={{ padding: "9px 14px", fontSize: 13 }}>Save Profile</button>
                        <button type="button" className="lv-danger-btn" style={{ flex: "0 0 auto" }} onClick={() => void handleLogout()}>
                          <LogOut size={13} />
                        </button>
                      </div>
                    </form>
                  </div>

                  {notifications.length > 0 && (
                    <div className="lv-post-card">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <strong style={{ fontSize: 12 }}>Notifications</strong>
                        <button
                          type="button"
                          className="lv-mini-btn"
                          onClick={async () => {
                            await socialApi.markNotificationsRead();
                            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                          }}
                        >
                          Mark read
                        </button>
                      </div>
                      {notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className="lv-comment-item" style={{ opacity: n.read ? 0.65 : 1 }}>
                          <span style={{ color: n.actorColor }}>●</span> {n.message}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              <div style={{ fontSize: 12, fontWeight: 700, margin: "12px 0 8px", color: "#cbd5e1" }}>Discover Citizens</div>
              {creators
                .filter((u) => u.id !== currentUser?.id)
                .map((u) => (
                  <div key={u.id} className="lv-lb-row">
                    <div className="lv-avatar-dot" style={{ background: u.avatarColor }}>{u.displayName.slice(0, 1).toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{u.displayName} <span className="lv-lv-tag">Lv {u.level}</span></div>
                      <div style={{ fontSize: 11, color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.bio || `@${u.username}`}</div>
                    </div>
                    <button type="button" className="lv-mini-btn" onClick={() => void handleFollow(u.id)}>
                      {u.isFollowing ? "Following" : "Follow"}
                    </button>
                    <button type="button" className="lv-mini-btn danger" onClick={() => void handleBlockUser(u.id, u.displayName)} title="Block/Unblock">
                      <ShieldBan size={12} />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
