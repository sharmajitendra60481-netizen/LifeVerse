import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { AVATAR_COLORS, sanitizeAvatarColor, sanitizeDisplayName } from "@lifeverse/game-config";
import type {
  AchievementDef,
  GameEventRewardPayload,
  LeaderboardEntry,
  PostComment,
  PostTag,
  SocialNotification,
  SocialPost,
  UserProfile,
} from "@lifeverse/shared-types";
import { generateToken, hashPassword, uuid, verifyPassword } from "./auth/crypto.js";
import { UPLOADS_DIR, db, initDatabase, levelFromXp } from "./db/database.js";

initDatabase();

const PORT = Number(process.env.API_PORT ?? process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? "0.0.0.0";
const VALID_TAGS = new Set<PostTag>(["City", "Parkour", "Supercar", "Bike", "Arena", "Social"]);

const app = express();
app.use(cors());
app.use(express.json({ limit: "6mb" }));

// Serve uploaded 3D gameplay screenshots
app.use("/api/v1/media", express.static(UPLOADS_DIR));

interface AuthedRequest extends Request {
  userId?: string;
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

function resolveUserId(req: Request): string | null {
  const token = extractToken(req);
  if (!token) return null;
  const row = db.prepare("SELECT user_id FROM sessions WHERE token = ?").get(token) as { user_id: string } | undefined;
  return row?.user_id ?? null;
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  req.userId = resolveUserId(req) ?? undefined;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const uid = resolveUserId(req);
  if (!uid) {
    res.status(401).json({ error: "Authentication required. Please sign in or create an account." });
    return;
  }
  req.userId = uid;
  next();
}

function normalizeUsername(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
  if (cleaned.length >= 2) return cleaned;
  return `player_${Math.floor(1000 + Math.random() * 8999)}`;
}

function ensureUniqueUsername(base: string): string {
  let candidate = normalizeUsername(base);
  const exists = db.prepare("SELECT 1 FROM profiles WHERE username = ?");
  if (!exists.get(candidate)) return candidate;
  for (let i = 0; i < 20; i++) {
    const attempt = `${candidate.slice(0, 19)}_${Math.floor(10 + Math.random() * 89)}`;
    if (!exists.get(attempt)) return attempt;
  }
  return `${candidate.slice(0, 14)}_${Date.now().toString(36).slice(-5)}`;
}

function getProfile(userId: string, viewerId?: string): UserProfile | null {
  const row = db
    .prepare(
      `SELECT id, username, display_name, bio, avatar_color, xp, level, drones_destroyed, best_parkour_ms, created_at
       FROM profiles WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        username: string;
        display_name: string;
        bio: string;
        avatar_color: string;
        xp: number;
        level: number;
        drones_destroyed: number;
        best_parkour_ms: number | null;
        created_at: string;
      }
    | undefined;
  if (!row) return null;

  const postsCount = (db.prepare("SELECT COUNT(*) as c FROM posts WHERE author_id = ?").get(userId) as { c: number }).c;
  const followersCount = (db.prepare("SELECT COUNT(*) as c FROM follows WHERE followee_id = ?").get(userId) as { c: number }).c;
  const followingCount = (db.prepare("SELECT COUNT(*) as c FROM follows WHERE follower_id = ?").get(userId) as { c: number }).c;
  const { nextLevelXp } = levelFromXp(row.xp);

  let isFollowing = false;
  let isBlocked = false;
  if (viewerId && viewerId !== userId) {
    isFollowing = Boolean(
      db.prepare("SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?").get(viewerId, userId)
    );
    isBlocked = Boolean(
      db.prepare("SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?").get(viewerId, userId)
    );
  }

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarColor: row.avatar_color,
    level: row.level,
    xp: row.xp,
    nextLevelXp,
    dronesDestroyed: row.drones_destroyed,
    bestParkourMs: row.best_parkour_ms,
    postsCount,
    followersCount,
    followingCount,
    isFollowing,
    isBlocked,
    createdAt: row.created_at,
  };
}

function getAchievementsForUser(userId?: string): AchievementDef[] {
  const all = db
    .prepare("SELECT id, title, description, icon, xp_reward FROM achievements ORDER BY xp_reward ASC")
    .all() as Array<{ id: string; title: string; description: string; icon: string; xp_reward: number }>;

  const unlockedMap = new Map<string, string>();
  if (userId) {
    const rows = db
      .prepare("SELECT achievement_id, unlocked_at FROM user_achievements WHERE user_id = ?")
      .all(userId) as Array<{ achievement_id: string; unlocked_at: string }>;
    for (const r of rows) unlockedMap.set(r.achievement_id, r.unlocked_at);
  }

  return all.map((a) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    icon: a.icon,
    xpReward: a.xp_reward,
    unlocked: unlockedMap.has(a.id),
    unlockedAt: unlockedMap.get(a.id) ?? null,
  }));
}

function addNotification(
  targetUserId: string,
  actorName: string,
  actorColor: string,
  type: SocialNotification["type"],
  message: string,
  postId: string | null = null
): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, actor_name, actor_color, type, message, post_id, read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(uuid(), targetUserId, actorName, actorColor, type, message, postId, new Date().toISOString());
}

function awardXpAndUnlock(
  userId: string,
  baseXp: number,
  achievementIdsToUnlock: string[]
): { xpGained: number; leveledUp: boolean; unlockedAchievements: AchievementDef[] } {
  const profileBefore = db
    .prepare("SELECT display_name, avatar_color, xp, level FROM profiles WHERE id = ?")
    .get(userId) as { display_name: string; avatar_color: string; xp: number; level: number } | undefined;
  if (!profileBefore) return { xpGained: 0, leveledUp: false, unlockedAchievements: [] };

  let xpGained = baseXp;
  const newlyUnlocked: AchievementDef[] = [];
  const nowIso = new Date().toISOString();

  for (const aid of achievementIdsToUnlock) {
    const already = db
      .prepare("SELECT 1 FROM user_achievements WHERE user_id = ? AND achievement_id = ?")
      .get(userId, aid);
    if (already) continue;

    const ach = db
      .prepare("SELECT id, title, description, icon, xp_reward FROM achievements WHERE id = ?")
      .get(aid) as { id: string; title: string; description: string; icon: string; xp_reward: number } | undefined;
    if (!ach) continue;

    db.prepare("INSERT INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)").run(
      userId,
      ach.id,
      nowIso
    );
    xpGained += ach.xp_reward;
    newlyUnlocked.push({
      id: ach.id,
      title: ach.title,
      description: ach.description,
      icon: ach.icon,
      xpReward: ach.xp_reward,
      unlocked: true,
      unlockedAt: nowIso,
    });
    addNotification(
      userId,
      "LIFEVERSE",
      "#FBBF24",
      "achievement",
      `Achievement unlocked: ${ach.icon} ${ach.title} (+${ach.xp_reward} XP)`
    );
  }

  const newXp = profileBefore.xp + xpGained;
  const { level: newLevel } = levelFromXp(newXp);
  db.prepare("UPDATE profiles SET xp = ?, level = ? WHERE id = ?").run(newXp, newLevel, userId);

  return {
    xpGained,
    leveledUp: newLevel > profileBefore.level,
    unlockedAchievements: newlyUnlocked,
  };
}

function saveDataUrlImage(dataUrl: string): string | null {
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buf = Buffer.from(match[2], "base64");
  if (buf.length > 4_500_000) return null;
  const filename = `${Date.now().toString(36)}_${uuid().slice(0, 8)}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  return `/api/v1/media/${filename}`;
}

// ============================================================
// Health
// ============================================================
app.get("/api/v1/health", (_req, res) => {
  res.json({ ok: true, service: "lifeverse-api", db: "sqlite", uptimeSec: Math.round(process.uptime()) });
});

// ============================================================
// Auth
// ============================================================
app.post("/api/v1/auth/register", (req, res) => {
  const emailRaw = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const displayName = sanitizeDisplayName(String(req.body?.displayName ?? req.body?.username ?? "Explorer"));
  const username = ensureUniqueUsername(String(req.body?.username ?? displayName));
  const avatarColor = sanitizeAvatarColor(String(req.body?.avatarColor ?? AVATAR_COLORS[0].hex));

  if (!emailRaw || !emailRaw.includes("@")) {
    res.status(400).json({ error: "Please enter a valid email address." });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: "Password must be at least 4 characters." });
    return;
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(emailRaw);
  if (existing) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  const id = uuid();
  const nowIso = new Date().toISOString();
  db.prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
    id,
    emailRaw,
    hashPassword(password),
    nowIso
  );
  db.prepare(
    `INSERT INTO profiles (id, username, display_name, bio, avatar_color, xp, level, drones_destroyed, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, 0, ?)`
  ).run(id, username, displayName, "Exploring LIFEVERSE Open City!", avatarColor, nowIso);

  awardXpAndUnlock(id, 0, ["first_steps"]);

  const token = generateToken();
  db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, id, nowIso);

  res.status(201).json({ token, user: getProfile(id, id) });
});

app.post("/api/v1/auth/login", (req, res) => {
  const identifier = String(req.body?.email ?? req.body?.username ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");

  if (!identifier || !password) {
    res.status(400).json({ error: "Email/username and password are required." });
    return;
  }

  const user = (db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(identifier) ??
    db
      .prepare(
        `SELECT u.id, u.password_hash FROM users u
         JOIN profiles p ON p.id = u.id
         WHERE LOWER(p.username) = ?`
      )
      .get(identifier)) as { id: string; password_hash: string } | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: "Invalid email/username or password." });
    return;
  }

  const token = generateToken();
  db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(
    token,
    user.id,
    new Date().toISOString()
  );

  res.json({ token, user: getProfile(user.id, user.id) });
});

/** Instant one-click profile creation for seamless Wi-Fi / mobile testing */
app.post("/api/v1/auth/guest", (req, res) => {
  const displayName = sanitizeDisplayName(String(req.body?.displayName ?? "Explorer"));
  const avatarColor = sanitizeAvatarColor(String(req.body?.avatarColor ?? AVATAR_COLORS[0].hex));
  const username = ensureUniqueUsername(displayName);
  const id = uuid();
  const nowIso = new Date().toISOString();

  db.prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
    id,
    `${username}_${id.slice(0, 6)}@guest.local`,
    hashPassword(generateToken()),
    nowIso
  );
  db.prepare(
    `INSERT INTO profiles (id, username, display_name, bio, avatar_color, xp, level, drones_destroyed, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, 0, ?)`
  ).run(id, username, displayName, "New citizen in LIFEVERSE!", avatarColor, nowIso);

  awardXpAndUnlock(id, 0, ["first_steps"]);

  const token = generateToken();
  db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, id, nowIso);

  res.status(201).json({ token, user: getProfile(id, id) });
});

app.post("/api/v1/auth/logout", requireAuth, (req, res) => {
  const token = extractToken(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.json({ ok: true });
});

app.get("/api/v1/auth/me", requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: getProfile(req.userId!, req.userId!) });
});

// ============================================================
// Profiles & Follows
// ============================================================
app.get("/api/v1/users", optionalAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare("SELECT id FROM profiles ORDER BY xp DESC LIMIT 50")
    .all() as Array<{ id: string }>;
  const users = rows.map((r) => getProfile(r.id, req.userId)).filter(Boolean);
  res.json({ users });
});

app.get("/api/v1/users/:id", optionalAuth, (req: AuthedRequest, res) => {
  const profile = getProfile(String(req.params.id), req.userId);
  if (!profile) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  res.json({ user: profile });
});

app.patch("/api/v1/users/me", requireAuth, (req: AuthedRequest, res) => {
  const current = getProfile(req.userId!, req.userId!);
  if (!current) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }
  const displayName =
    req.body?.displayName !== undefined
      ? sanitizeDisplayName(String(req.body.displayName))
      : current.displayName;
  const bio =
    req.body?.bio !== undefined ? String(req.body.bio).trim().slice(0, 180) : current.bio;
  const avatarColor =
    req.body?.avatarColor !== undefined
      ? sanitizeAvatarColor(String(req.body.avatarColor))
      : current.avatarColor;

  db.prepare("UPDATE profiles SET display_name = ?, bio = ?, avatar_color = ? WHERE id = ?").run(
    displayName,
    bio,
    avatarColor,
    req.userId!
  );
  res.json({ user: getProfile(req.userId!, req.userId!) });
});

app.post("/api/v1/users/:id/follow", requireAuth, (req: AuthedRequest, res) => {
  const targetId = String(req.params.id);
  const viewerId = req.userId!;
  if (targetId === viewerId) {
    res.status(400).json({ error: "You cannot follow yourself." });
    return;
  }
  const target = getProfile(targetId);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  const existing = db
    .prepare("SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?")
    .get(viewerId, targetId);

  let following = false;
  if (existing) {
    db.prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").run(viewerId, targetId);
  } else {
    db.prepare("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)").run(
      viewerId,
      targetId,
      new Date().toISOString()
    );
    following = true;
    const actor = getProfile(viewerId)!;
    addNotification(targetId, actor.displayName, actor.avatarColor, "follow", `${actor.displayName} started following you.`);
    awardXpAndUnlock(viewerId, 10, ["social_butterfly"]);
  }

  res.json({ following, target: getProfile(targetId, viewerId) });
});

// ============================================================
// Social Feed, Posts, Reactions, Comments
// ============================================================
function mapPostRow(
  r: {
    id: string;
    author_id: string;
    author_name: string;
    author_username: string;
    author_color: string;
    author_level: number;
    caption: string;
    tag: string;
    image_url: string | null;
    zone: string;
    created_at: string;
  },
  viewerId?: string
): SocialPost {
  const likesCount = (db.prepare("SELECT COUNT(*) as c FROM post_likes WHERE post_id = ?").get(r.id) as { c: number }).c;
  const commentsCount = (db.prepare("SELECT COUNT(*) as c FROM comments WHERE post_id = ?").get(r.id) as { c: number }).c;
  const likedByMe = viewerId
    ? Boolean(db.prepare("SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?").get(r.id, viewerId))
    : false;
  const authorFollowedByMe =
    viewerId && viewerId !== r.author_id
      ? Boolean(
          db.prepare("SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?").get(viewerId, r.author_id)
        )
      : false;

  return {
    id: r.id,
    authorId: r.author_id,
    authorName: r.author_name,
    authorUsername: r.author_username,
    authorColor: r.author_color,
    authorLevel: r.author_level,
    caption: r.caption,
    tag: (VALID_TAGS.has(r.tag as PostTag) ? r.tag : "City") as PostTag,
    imageUrl: r.image_url,
    zone: r.zone,
    likesCount,
    commentsCount,
    likedByMe,
    authorFollowedByMe,
    createdAt: r.created_at,
  };
}

app.get("/api/v1/feed", optionalAuth, (req: AuthedRequest, res) => {
  const tab = String(req.query.tab ?? "explore");
  const tag = String(req.query.tag ?? "");
  const viewerId = req.userId;

  const baseSelect = `
    SELECT p.id, p.author_id, pr.display_name as author_name, pr.username as author_username,
           pr.avatar_color as author_color, pr.level as author_level,
           p.caption, p.tag, p.image_url, p.zone, p.created_at
    FROM posts p
    JOIN profiles pr ON pr.id = p.author_id
  `;

  let where: string[] = [];
  const params: Array<string> = [];

  if (viewerId) {
    where.push("p.author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)");
    params.push(viewerId);
  }
  if (tab === "following" && viewerId) {
    where.push("(p.author_id IN (SELECT followee_id FROM follows WHERE follower_id = ?) OR p.author_id = ?)");
    params.push(viewerId, viewerId);
  }
  if (tag && VALID_TAGS.has(tag as PostTag)) {
    where.push("p.tag = ?");
    params.push(tag);
  }

  const sql = `${baseSelect} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY p.created_at DESC LIMIT 60`;
  const rows = db.prepare(sql).all(...params) as Parameters<typeof mapPostRow>[0][];
  res.json({ posts: rows.map((r) => mapPostRow(r, viewerId)) });
});

app.post("/api/v1/posts", requireAuth, (req: AuthedRequest, res) => {
  const caption = String(req.body?.caption ?? "").trim().slice(0, 400);
  const tagRaw = String(req.body?.tag ?? "City") as PostTag;
  const tag: PostTag = VALID_TAGS.has(tagRaw) ? tagRaw : "City";
  const zone = String(req.body?.zone ?? "Central Plaza").trim().slice(0, 48);
  const imageDataUrl = typeof req.body?.imageDataUrl === "string" ? req.body.imageDataUrl : "";

  if (!caption && !imageDataUrl) {
    res.status(400).json({ error: "Add a caption or capture a screenshot moment to post." });
    return;
  }

  let imageUrl: string | null = null;
  if (imageDataUrl) {
    imageUrl = saveDataUrlImage(imageDataUrl);
    if (!imageUrl) {
      res.status(400).json({ error: "Invalid image format or file too large (max 4.5MB)." });
      return;
    }
  }

  const id = uuid();
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO posts (id, author_id, caption, tag, image_url, zone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, req.userId!, caption || "Captured a moment in LIFEVERSE!", tag, imageUrl, zone, createdAt);

  const reward = awardXpAndUnlock(req.userId!, 35, ["first_post"]);

  const row = db
    .prepare(
      `SELECT p.id, p.author_id, pr.display_name as author_name, pr.username as author_username,
              pr.avatar_color as author_color, pr.level as author_level,
              p.caption, p.tag, p.image_url, p.zone, p.created_at
       FROM posts p JOIN profiles pr ON pr.id = p.author_id WHERE p.id = ?`
    )
    .get(id) as Parameters<typeof mapPostRow>[0];

  res.status(201).json({
    post: mapPostRow(row, req.userId),
    profile: getProfile(req.userId!, req.userId!),
    ...reward,
  });
});

app.delete("/api/v1/posts/:id", requireAuth, (req: AuthedRequest, res) => {
  const postId = String(req.params.id);
  const post = db.prepare("SELECT author_id, image_url FROM posts WHERE id = ?").get(postId) as
    | { author_id: string; image_url: string | null }
    | undefined;
  if (!post) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  if (post.author_id !== req.userId) {
    res.status(403).json({ error: "You can only delete your own posts." });
    return;
  }
  db.prepare("DELETE FROM posts WHERE id = ?").run(postId);
  if (post.image_url?.startsWith("/api/v1/media/")) {
    const file = path.join(UPLOADS_DIR, path.basename(post.image_url));
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  res.json({ ok: true });
});

app.post("/api/v1/posts/:id/reactions", requireAuth, (req: AuthedRequest, res) => {
  const postId = String(req.params.id);
  const userId = req.userId!;
  const post = db.prepare("SELECT author_id FROM posts WHERE id = ?").get(postId) as
    | { author_id: string }
    | undefined;
  if (!post) {
    res.status(404).json({ error: "Post not found." });
    return;
  }

  const existing = db.prepare("SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?").get(postId, userId);
  let liked = false;
  if (existing) {
    db.prepare("DELETE FROM post_likes WHERE post_id = ? AND user_id = ?").run(postId, userId);
  } else {
    db.prepare("INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)").run(
      postId,
      userId,
      new Date().toISOString()
    );
    liked = true;
    if (post.author_id !== userId) {
      const actor = getProfile(userId)!;
      addNotification(post.author_id, actor.displayName, actor.avatarColor, "like", `${actor.displayName} liked your moment.`, postId);
    }
  }
  const likesCount = (db.prepare("SELECT COUNT(*) as c FROM post_likes WHERE post_id = ?").get(postId) as { c: number }).c;
  res.json({ liked, likesCount });
});

app.get("/api/v1/posts/:id/comments", (_req, res) => {
  const postId = String(_req.params.id);
  const rows = db
    .prepare(
      `SELECT c.id, c.post_id, c.author_id, pr.display_name as author_name, pr.username as author_username,
              pr.avatar_color as author_color, pr.level as author_level, c.text, c.created_at
       FROM comments c JOIN profiles pr ON pr.id = c.author_id
       WHERE c.post_id = ? ORDER BY c.created_at ASC LIMIT 80`
    )
    .all(postId) as Array<{
    id: string;
    post_id: string;
    author_id: string;
    author_name: string;
    author_username: string;
    author_color: string;
    author_level: number;
    text: string;
    created_at: string;
  }>;

  const comments: PostComment[] = rows.map((r) => ({
    id: r.id,
    postId: r.post_id,
    authorId: r.author_id,
    authorName: r.author_name,
    authorUsername: r.author_username,
    authorColor: r.author_color,
    authorLevel: r.author_level,
    text: r.text,
    createdAt: r.created_at,
  }));
  res.json({ comments });
});

app.post("/api/v1/posts/:id/comments", requireAuth, (req: AuthedRequest, res) => {
  const postId = String(req.params.id);
  const text = String(req.body?.text ?? "").trim().slice(0, 260);
  if (!text) {
    res.status(400).json({ error: "Comment cannot be empty." });
    return;
  }
  const post = db.prepare("SELECT author_id FROM posts WHERE id = ?").get(postId) as { author_id: string } | undefined;
  if (!post) {
    res.status(404).json({ error: "Post not found." });
    return;
  }

  const id = uuid();
  const createdAt = new Date().toISOString();
  db.prepare("INSERT INTO comments (id, post_id, author_id, text, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    postId,
    req.userId!,
    text,
    createdAt
  );
  const actor = getProfile(req.userId!)!;
  if (post.author_id !== req.userId) {
    addNotification(post.author_id, actor.displayName, actor.avatarColor, "comment", `${actor.displayName} commented: "${text.slice(0, 48)}"`, postId);
  }
  awardXpAndUnlock(req.userId!, 10, ["social_butterfly"]);

  const comment: PostComment = {
    id,
    postId,
    authorId: actor.id,
    authorName: actor.displayName,
    authorUsername: actor.username,
    authorColor: actor.avatarColor,
    authorLevel: actor.level,
    text,
    createdAt,
  };
  res.status(201).json({ comment });
});

// ============================================================
// Achievements, Progression & Leaderboard
// ============================================================
app.get("/api/v1/achievements", optionalAuth, (req: AuthedRequest, res) => {
  res.json({ achievements: getAchievementsForUser(req.userId) });
});

app.get("/api/v1/leaderboard", (_req, res) => {
  const by = String(_req.query.by ?? "xp");
  let orderClause = "ORDER BY xp DESC";
  if (by === "drones") orderClause = "ORDER BY drones_destroyed DESC, xp DESC";
  else if (by === "parkour") orderClause = "ORDER BY (best_parkour_ms IS NULL) ASC, best_parkour_ms ASC";

  const rows = db
    .prepare(
      `SELECT id, username, display_name, avatar_color, level, xp, drones_destroyed, best_parkour_ms
       FROM profiles ${orderClause} LIMIT 25`
    )
    .all() as Array<{
    id: string;
    username: string;
    display_name: string;
    avatar_color: string;
    level: number;
    xp: number;
    drones_destroyed: number;
    best_parkour_ms: number | null;
  }>;

  const entries: LeaderboardEntry[] = rows.map((r, i) => ({
    rank: i + 1,
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    avatarColor: r.avatar_color,
    level: r.level,
    xp: r.xp,
    dronesDestroyed: r.drones_destroyed,
    bestParkourMs: r.best_parkour_ms,
  }));
  res.json({ entries });
});

app.post("/api/v1/game-events", requireAuth, (req: AuthedRequest, res) => {
  const body = req.body as GameEventRewardPayload;
  const userId = req.userId!;
  const current = db
    .prepare("SELECT drones_destroyed, best_parkour_ms FROM profiles WHERE id = ?")
    .get(userId) as { drones_destroyed: number; best_parkour_ms: number | null } | undefined;
  if (!current) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }

  let baseXp = 0;
  const unlock: string[] = [];

  if (body.kind === "drone_kill") {
    const newCount = current.drones_destroyed + 1;
    db.prepare("UPDATE profiles SET drones_destroyed = ? WHERE id = ?").run(newCount, userId);
    baseXp = 45;
    unlock.push("drone_hunter");
    if (newCount >= 5) unlock.push("drone_ace");
  } else if (body.kind === "parkour_complete" && Number.isFinite(body.elapsedMs)) {
    const ms = Math.max(1000, Math.round(Number(body.elapsedMs)));
    if (current.best_parkour_ms === null || ms < current.best_parkour_ms) {
      db.prepare("UPDATE profiles SET best_parkour_ms = ? WHERE id = ?").run(ms, userId);
    }
    baseXp = 150;
    unlock.push("parkour_finisher");
    if (ms <= 25000) unlock.push("parkour_speedster");
  } else if (body.kind === "drive_start") {
    baseXp = 15;
    unlock.push("first_drive");
  } else if (body.kind === "chat_hello") {
    baseXp = 5;
    unlock.push("social_butterfly");
  }

  const reward = awardXpAndUnlock(userId, baseXp, unlock);
  res.json({
    profile: getProfile(userId, userId),
    ...reward,
  });
});

// ============================================================
// Notifications & Moderation
// ============================================================
app.get("/api/v1/notifications", requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, type, actor_name, actor_color, message, post_id, read, created_at
       FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`
    )
    .all(req.userId!) as Array<{
    id: string;
    type: SocialNotification["type"];
    actor_name: string;
    actor_color: string;
    message: string;
    post_id: string | null;
    read: number;
    created_at: string;
  }>;

  res.json({
    notifications: rows.map((r) => ({
      id: r.id,
      type: r.type,
      actorName: r.actor_name,
      actorColor: r.actor_color,
      message: r.message,
      postId: r.post_id,
      read: Boolean(r.read),
      createdAt: r.created_at,
    })),
  });
});

app.post("/api/v1/notifications/read", requireAuth, (req: AuthedRequest, res) => {
  db.prepare("UPDATE notifications SET read = 1 WHERE user_id = ?").run(req.userId!);
  res.json({ ok: true });
});

app.post("/api/v1/blocks/:id", requireAuth, (req: AuthedRequest, res) => {
  const targetId = String(req.params.id);
  const viewerId = req.userId!;
  if (targetId === viewerId) {
    res.status(400).json({ error: "Cannot block yourself." });
    return;
  }
  const existing = db
    .prepare("SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?")
    .get(viewerId, targetId);
  if (existing) {
    db.prepare("DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?").run(viewerId, targetId);
    res.json({ blocked: false });
  } else {
    db.prepare("INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)").run(
      viewerId,
      targetId,
      new Date().toISOString()
    );
    res.json({ blocked: true });
  }
});

app.post("/api/v1/reports", requireAuth, (req: AuthedRequest, res) => {
  const targetType = String(req.body?.targetType ?? "post").slice(0, 20);
  const targetId = String(req.body?.targetId ?? "").slice(0, 80);
  const reason = String(req.body?.reason ?? "Inappropriate content").trim().slice(0, 240);
  if (!targetId) {
    res.status(400).json({ error: "Missing targetId." });
    return;
  }
  db.prepare("INSERT INTO reports (id, reporter_id, target_type, target_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    uuid(),
    req.userId!,
    targetType,
    targetId,
    reason,
    new Date().toISOString()
  );
  res.status(201).json({ ok: true, message: "Report submitted for review. Thank you for keeping LIFEVERSE safe!" });
});

app.listen(PORT, HOST, () => {
  console.log(`
================================================
  LIFEVERSE Social API Server (Stage 3)
  REST API:    http://localhost:${PORT}/api/v1
  Health:      http://localhost:${PORT}/api/v1/health
  Database:    SQLite (data/lifeverse.sqlite)
================================================
`);
});
