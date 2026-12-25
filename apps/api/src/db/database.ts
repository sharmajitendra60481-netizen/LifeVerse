import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword, uuid } from "../auth/crypto.js";

const DATA_DIR = path.resolve(process.cwd(), "data");
export const UPLOADS_DIR = path.resolve(DATA_DIR, "uploads");
const DB_PATH = path.resolve(DATA_DIR, "lifeverse.sqlite");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export function levelFromXp(xp: number): { level: number; nextLevelXp: number } {
  // Clean progressive curve: Lv1=0, Lv2=200, Lv3=500, Lv4=900, Lv5=1400...
  let level = 1;
  let threshold = 200;
  let step = 300;
  while (xp >= threshold && level < 99) {
    level += 1;
    threshold += step;
    step += 100;
  }
  return { level, nextLevelXp: threshold };
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#22D3EE',
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      drones_destroyed INTEGER NOT NULL DEFAULT 0,
      best_parkour_ms INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id TEXT NOT NULL,
      followee_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (follower_id, followee_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (followee_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      caption TEXT NOT NULL,
      tag TEXT NOT NULL DEFAULT 'City',
      image_url TEXT,
      zone TEXT NOT NULL DEFAULT 'Central Plaza',
      created_at TEXT NOT NULL,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      xp_reward INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_achievements (
      user_id TEXT NOT NULL,
      achievement_id TEXT NOT NULL,
      unlocked_at TEXT NOT NULL,
      PRIMARY KEY (user_id, achievement_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (achievement_id) REFERENCES achievements(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_color TEXT NOT NULL,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      post_id TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blocks (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_profiles_xp ON profiles(xp DESC);
  `);

  seedAchievements();
  seedDemoCreators();
}

function seedAchievements(): void {
  const catalog = [
    {
      id: "first_steps",
      title: "City Explorer",
      description: "Join LIFEVERSE Open City and create your identity.",
      icon: "🚀",
      xp_reward: 50,
    },
    {
      id: "first_post",
      title: "Moment Maker",
      description: "Publish your first moment or screenshot to the Social Feed.",
      icon: "📸",
      xp_reward: 120,
    },
    {
      id: "first_drive",
      title: "Street Cruiser",
      description: "Hop behind the wheel of a supercar or sport bike.",
      icon: "🏎️",
      xp_reward: 100,
    },
    {
      id: "drone_hunter",
      title: "Drone Hunter",
      description: "Destroy your first cyber drone in the arena or boulevard.",
      icon: "🎯",
      xp_reward: 150,
    },
    {
      id: "drone_ace",
      title: "Cyber Ace",
      description: "Destroy 5 cyber drones.",
      icon: "🔥",
      xp_reward: 350,
    },
    {
      id: "parkour_finisher",
      title: "Sky Runner",
      description: "Reach the golden finish beacon in Sky Parkour.",
      icon: "🏆",
      xp_reward: 400,
    },
    {
      id: "parkour_speedster",
      title: "Lightning Leap",
      description: "Complete Sky Parkour in under 25 seconds.",
      icon: "⚡",
      xp_reward: 600,
    },
    {
      id: "social_butterfly",
      title: "Social Spark",
      description: "Send a message in City Chat or follow another player.",
      icon: "💬",
      xp_reward: 80,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO achievements (id, title, description, icon, xp_reward)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      icon = excluded.icon,
      xp_reward = excluded.xp_reward
  `);

  for (const a of catalog) {
    stmt.run(a.id, a.title, a.description, a.icon, a.xp_reward);
  }
}

function seedDemoCreators(): void {
  const existing = db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number };
  if (existing.c > 0) return;

  const now = Date.now();
  const demoPass = hashPassword("lifeverse-demo-not-for-login");

  const creators = [
    {
      id: uuid(),
      email: "nova@lifeverse.local",
      username: "nova_rider",
      display_name: "Nova",
      bio: "Midnight supercar drifts along Apex Boulevard & rooftop photography.",
      avatar_color: "#22D3EE",
      xp: 1620,
      drones: 14,
      parkour: 19420,
      caption: "Golden hour reflections off the Downtown Skyline look unreal tonight. Who wants to race from Central Plaza to the Waterfront?",
      tag: "Supercar",
      zone: "Apex Boulevard",
      ageMin: 180,
    },
    {
      id: uuid(),
      email: "kai@lifeverse.local",
      username: "kai_parkour",
      display_name: "Kai",
      bio: "Chasing sub-18s Sky Parkour runs. Catch me on the launch pad!",
      avatar_color: "#8B5CF6",
      xp: 1240,
      drones: 6,
      parkour: 17850,
      caption: "Just shaved 2 seconds off my Sky Parkour PB! Beat 17.85s and drop your screenshot below 🏆",
      tag: "Parkour",
      zone: "Sky Parkour",
      ageMin: 95,
    },
    {
      id: uuid(),
      email: "zara@lifeverse.local",
      username: "zara_arena",
      display_name: "Zara",
      bio: "Neon SMG main in Cyber Drone Arena. Always looking for squad mates.",
      avatar_color: "#E879F9",
      xp: 980,
      drones: 22,
      parkour: 26300,
      caption: "Cleared all 4 patrolling drones in the Cyber Arena in one mag. Apex Scatter + SMG combo is unstoppable 🔥",
      tag: "Arena",
      zone: "Cyber Drone Arena",
      ageMin: 35,
    },
  ];

  const insUser = db.prepare(
    "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
  );
  const insProfile = db.prepare(
    "INSERT INTO profiles (id, username, display_name, bio, avatar_color, xp, level, drones_destroyed, best_parkour_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const insPost = db.prepare(
    "INSERT INTO posts (id, author_id, caption, tag, image_url, zone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  const insAch = db.prepare(
    "INSERT OR IGNORE INTO user_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)"
  );

  const postIds: string[] = [];
  for (const c of creators) {
    const createdAt = new Date(now - c.ageMin * 60_000).toISOString();
    const { level } = levelFromXp(c.xp);
    insUser.run(c.id, c.email, demoPass, createdAt);
    insProfile.run(c.id, c.username, c.display_name, c.bio, c.avatar_color, c.xp, level, c.drones, c.parkour, createdAt);
    const pid = uuid();
    postIds.push(pid);
    insPost.run(pid, c.id, c.caption, c.tag, null, c.zone, createdAt);
    insAch.run(c.id, "first_steps", createdAt);
    insAch.run(c.id, "first_post", createdAt);
    insAch.run(c.id, "parkour_finisher", createdAt);
    if (c.drones >= 5) insAch.run(c.id, "drone_ace", createdAt);
  }

  // Seed friendly likes & comments
  const insLike = db.prepare("INSERT OR IGNORE INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)");
  const insComment = db.prepare("INSERT INTO comments (id, post_id, author_id, text, created_at) VALUES (?, ?, ?, ?, ?)");
  const ts = new Date(now - 20 * 60_000).toISOString();

  insLike.run(postIds[0], creators[1].id, ts);
  insLike.run(postIds[0], creators[2].id, ts);
  insLike.run(postIds[1], creators[0].id, ts);
  insLike.run(postIds[2], creators[0].id, ts);
  insLike.run(postIds[2], creators[1].id, ts);

  insComment.run(uuid(), postIds[0], creators[1].id, "Bringing the Volt R1 bike — see you at the boulevard!", ts);
  insComment.run(uuid(), postIds[1], creators[2].id, "17.85s is crazy fast! Trying to beat it tonight.", ts);
}
