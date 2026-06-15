import type { DashboardStats, MeResponse, MentionableUser, ProfileResponse } from "../types";
import type { ChatMessage, ContextPacket } from "../types";
import { useAuthStore } from "../store/useAuthStore";

const BASE = import.meta.env.VITE_API_BASE_URL;

function extractErrorMessage(body: unknown): string {
  if (typeof body === "string" && body.trim()) {
    return body;
  }

  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const directError = typeof record.error === "string" ? record.error : "";
    if (directError) {
      return directError;
    }

    for (const value of Object.values(record)) {
      if (typeof value === "string" && value.trim()) {
        return value;
      }
      if (Array.isArray(value) && typeof value[0] === "string" && value[0].trim()) {
        return value[0];
      }
    }

    try {
      return JSON.stringify(body);
    } catch {
      return "Request failed.";
    }
  }

  return "Request failed.";
}

async function authFetch(path: string, options: RequestInit = {}) {
  const token = useAuthStore.getState().idToken;
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const contentType = response.headers.get("content-type") ?? "";
    const errorBody = contentType.includes("application/json")
      ? await response.json()
      : await response.text();
    throw new Error(extractErrorMessage(errorBody));
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json();
  }

  return response;
}

export const api = {
  register: (id_token: string, invite_code: string) =>
    fetch(`${BASE}/api/users/register/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_token, invite_code }),
    }).then(async (response) => {
      const contentType = response.headers.get("content-type") ?? "";
      const body = contentType.includes("application/json")
        ? await response.json()
        : { error: await response.text() };

      if (!response.ok) {
        return body;
      }

      return body;
    }),

  me: () => authFetch("/api/users/me/") as Promise<MeResponse>,
  getProfile: () => authFetch("/api/users/profile/") as Promise<ProfileResponse>,
  updateProfile: (data: {
    display_name?: string;
    username?: string;
    profile_picture_url?: string;
  }) =>
    authFetch("/api/users/profile/", {
      method: "PATCH",
      body: JSON.stringify(data),
    }) as Promise<{ profile: MeResponse }>,

  getTaxonomy: (class_level?: string) =>
    authFetch(`/api/notes/taxonomy/${class_level ? `?class_level=${class_level}` : ""}`),

  getNotes: (params: Record<string, string> = {}) => {
    const queryString = new URLSearchParams(params).toString();
    return authFetch(`/api/notes/${queryString ? `?${queryString}` : ""}`);
  },

  getNote: (id: number) => authFetch(`/api/notes/${id}/`),
  deleteNote: (id: number) =>
    authFetch(`/api/notes/${id}/`, {
      method: "DELETE",
    }),

  createNote: (data: {
    chapter_id: number;
    title: string;
    description: string;
    image_urls: string[];
  }) => authFetch("/api/notes/", { method: "POST", body: JSON.stringify(data) }),

  uploadNoteImage: async (file: File) => {
    const token = useAuthStore.getState().idToken;
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${BASE}/api/notes/upload/`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json")
      ? await response.json()
      : { error: await response.text() };

    if (!response.ok) {
      throw new Error(body.error || "Unable to upload file to local storage.");
    }

    return body.url as string;
  },

  uploadProfilePicture: async (file: File) => {
    const token = useAuthStore.getState().idToken;
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${BASE}/api/users/profile-picture/`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const body = contentType.includes("application/json")
      ? await response.json()
      : { error: await response.text() };

    if (!response.ok) {
      throw new Error(body.error || "Unable to upload profile picture.");
    }

    return body.url as string;
  },

  vote: (noteId: number, value: 1 | -1) =>
    authFetch(`/api/social/notes/${noteId}/vote/`, {
      method: "POST",
      body: JSON.stringify({ value }),
    }),

  getComments: (noteId: number, sort = "top") =>
    authFetch(`/api/social/notes/${noteId}/comments/?sort=${sort}`),

  addComment: (noteId: number, content: string, parent_id?: number) =>
    authFetch(`/api/social/notes/${noteId}/comments/`, {
      method: "POST",
      body: JSON.stringify({ content, parent_id }),
    }),

  addReply: (noteId: number, commentId: number, content: string) =>
    api.addComment(noteId, content, commentId),

  updateComment: (commentId: number, content: string) =>
    authFetch(`/api/social/comments/${commentId}/`, {
      method: "PATCH",
      body: JSON.stringify({ content }),
    }),

  deleteComment: (commentId: number) =>
    authFetch(`/api/social/comments/${commentId}/`, {
      method: "DELETE",
    }),

  getMentionableUsers: (query: string) =>
    authFetch(`/api/users/mentionable/?q=${encodeURIComponent(query)}`) as Promise<MentionableUser[]>,

  runOCR: (noteId: number, image_url: string) =>
    authFetch(`/api/notes/${noteId}/ocr/`, {
      method: "POST",
      body: JSON.stringify({ image_url }),
    }),

  exportPDF: (noteId: number, text: string) =>
    fetch(`${BASE}/api/notes/${noteId}/pdf/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${useAuthStore.getState().idToken}`,
      },
      body: JSON.stringify({ text }),
    }),
  sendCopilotMessage: (messages: ChatMessage[], context: ContextPacket) =>
    authFetch("/api/notes/copilot-chat/", {
      method: "POST",
      body: JSON.stringify({ messages, context }),
    }) as Promise<{ reply: string }>,

  getLeaderboard: () => authFetch("/api/leaderboard/"),
  getDashboardStats: (months = 6) =>
    authFetch(`/api/analytics/dashboard/?months=${months}`) as Promise<DashboardStats>,
  recordCopilotQuery: (subject_id?: number, chapter_id?: number) =>
    authFetch("/api/notes/copilot-query/", {
      method: "POST",
      body: JSON.stringify({ subject_id, chapter_id }),
    }).catch(() => {}),
};
