import type {
  AchievementDef,
  AuthSession,
  GameEventRewardPayload,
  GameEventRewardResponse,
  LeaderboardEntry,
  PostComment,
  PostTag,
  SocialNotification,
  SocialPost,
  UserProfile,
} from "@lifeverse/shared-types";

const TOKEN_KEY = "lifeverse.auth.token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const socialApi = {
  health: () => apiFetch<{ ok: boolean; db: string }>("/health"),

  // Auth
  me: () => apiFetch<{ user: UserProfile }>("/auth/me"),
  register: (payload: { email: string; password: string; displayName: string; avatarColor: string }) =>
    apiFetch<AuthSession>("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<AuthSession>("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  guest: (payload: { displayName: string; avatarColor: string }) =>
    apiFetch<AuthSession>("/auth/guest", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => apiFetch<{ ok: boolean }>("/auth/logout", { method: "POST" }),

  // Profiles & Follow
  listUsers: () => apiFetch<{ users: UserProfile[] }>("/users"),
  updateMe: (payload: { displayName?: string; bio?: string; avatarColor?: string }) =>
    apiFetch<{ user: UserProfile }>("/users/me", { method: "PATCH", body: JSON.stringify(payload) }),
  toggleFollow: (userId: string) =>
    apiFetch<{ following: boolean; target: UserProfile }>(`/users/${userId}/follow`, { method: "POST" }),
  toggleBlock: (userId: string) =>
    apiFetch<{ blocked: boolean }>(`/blocks/${userId}`, { method: "POST" }),

  // Feed & Posts
  getFeed: (tab: "explore" | "following", tag?: PostTag | "") => {
    const qs = new URLSearchParams({ tab });
    if (tag) qs.set("tag", tag);
    return apiFetch<{ posts: SocialPost[] }>(`/feed?${qs.toString()}`);
  },
  createPost: (payload: { caption: string; tag: PostTag; zone: string; imageDataUrl?: string | null }) =>
    apiFetch<{ post: SocialPost } & GameEventRewardResponse>("/posts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deletePost: (postId: string) =>
    apiFetch<{ ok: boolean }>(`/posts/${postId}`, { method: "DELETE" }),
  toggleLike: (postId: string) =>
    apiFetch<{ liked: boolean; likesCount: number }>(`/posts/${postId}/reactions`, { method: "POST" }),
  getComments: (postId: string) =>
    apiFetch<{ comments: PostComment[] }>(`/posts/${postId}/comments`),
  addComment: (postId: string, text: string) =>
    apiFetch<{ comment: PostComment }>(`/posts/${postId}/comments`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  report: (targetType: "post" | "user", targetId: string, reason: string) =>
    apiFetch<{ ok: boolean; message: string }>("/reports", {
      method: "POST",
      body: JSON.stringify({ targetType, targetId, reason }),
    }),

  // Progression & Leaderboard
  getAchievements: () => apiFetch<{ achievements: AchievementDef[] }>("/achievements"),
  getLeaderboard: (by: "xp" | "parkour" | "drones") =>
    apiFetch<{ entries: LeaderboardEntry[] }>(`/leaderboard?by=${by}`),
  reportGameEvent: (payload: GameEventRewardPayload) =>
    apiFetch<GameEventRewardResponse>("/game-events", { method: "POST", body: JSON.stringify(payload) }),

  // Notifications
  getNotifications: () => apiFetch<{ notifications: SocialNotification[] }>("/notifications"),
  markNotificationsRead: () => apiFetch<{ ok: boolean }>("/notifications/read", { method: "POST" }),
};
