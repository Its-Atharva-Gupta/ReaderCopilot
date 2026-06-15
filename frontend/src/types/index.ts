export interface Book {
  id: string;
  label: string;
  path: string;
}

export type ReaderDocumentKind = "pdf" | "image" | "text";

export interface ReaderDocument {
  id: string;
  label: string;
  kind: ReaderDocumentKind;
  source: "library" | "upload";
  src: string;
  textContent?: string;
}

export interface ContextPacket {
  currentPage: number;
  totalPages: number;
  pageText: string;
  pageImageBase64: string;
  selectedText: string;
  highlights: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface Chapter {
  id: number;
  number: number;
  title: string;
}

export interface Subject {
  id: number;
  name: string;
  class_level: string;
  chapters: Chapter[];
}

export interface Note {
  id: number;
  title: string;
  description: string;
  image_urls: string[];
  pdf_url: string;
  uploader_id: number;
  chapter_id: number;
  subject_id: number;
  is_teacher_verified: boolean;
  like_count: number;
  dislike_count: number;
  net_score: number;
  uploader_name: string;
  chapter_title: string;
  subject_name: string;
  class_level: string;
  created_at: string;
}

export interface Comment {
  id: number;
  author: string;
  author_handle: string;
  author_id: number;
  content: string;
  created_at: string;
  edited_at: string | null;
  is_edited: boolean;
  parent_id: number | null;
  depth: number;
  reply_count: number;
  descendant_count: number;
  can_edit: boolean;
  can_delete: boolean;
  mentioned_users: MentionableUser[];
  replies: Comment[];
}

export interface MentionableUser {
  id: number;
  display_name: string;
  email?: string;
  handle: string;
}

export interface LeaderboardEntry {
  display_name: string;
  note_count?: number;
  verified_count?: number;
  total_likes?: number | null;
}

export interface LeaderboardData {
  top_uploaders: LeaderboardEntry[];
  top_liked: LeaderboardEntry[];
}

export interface MeResponse {
  display_name: string;
  username: string;
  email: string;
  is_staff_member: boolean;
  mention_handle: string;
  profile_picture_url: string;
  created_at: string;
}

export interface ProfileStats {
  notes_uploaded: number;
  teacher_verified_notes: number;
  likes_received: number;
  dislikes_received: number;
  net_score: number;
  comments_received: number;
  comments_written: number;
  note_views: number;
  unique_viewers: number;
  copilot_queries: number;
  note_views_logged: number;
  most_liked_note: {
    id: number;
    title: string;
    like_count: number;
    dislike_count: number;
  } | null;
  recent_copilot_activity: Array<{
    subject_name: string;
    chapter_title: string;
    queried_at: string;
  }>;
}

export interface ProfileResponse {
  profile: MeResponse;
  stats: ProfileStats;
  notes: Note[];
}

export interface DashboardMonthlyPoint {
  month: string;
  value: number;
}

export interface DashboardWeeklyPoint {
  week: string;
  value: number;
}

export interface DashboardStats {
  overview: {
    total_notes: number;
    total_users: number;
    total_likes: number;
    total_dislikes: number;
    total_comments: number;
    total_views: number;
    total_copilot_queries: number;
    teacher_verified_pct: number;
    like_ratio_pct: number;
    new_notes_this_period: number;
    new_users_this_period: number;
  };
  monthly_growth: {
    notes: DashboardMonthlyPoint[];
    users: DashboardMonthlyPoint[];
    likes: DashboardMonthlyPoint[];
    comments: DashboardMonthlyPoint[];
    views: DashboardMonthlyPoint[];
    copilot: DashboardMonthlyPoint[];
    verified: DashboardMonthlyPoint[];
  };
  weekly_activity: {
    notes: DashboardWeeklyPoint[];
    views: DashboardWeeklyPoint[];
    copilot: DashboardWeeklyPoint[];
    comments: DashboardWeeklyPoint[];
  };
  content: {
    by_class: Array<{ class_level: string; count: number }>;
    by_subject: Array<{
      subject: string;
      class_level: string;
      total_chapters: number;
      verified_chapters: number;
      verified_chapter_completion_pct: number;
    }>;
    chapter_coverage: Array<{
      title: string;
      number: number;
      subject_name: string;
      class_level: string;
      note_count: number;
      verified_note_count: number;
      has_verified_note: number;
    }>;
    uncovered_chapters: Array<{
      title: string;
      number: number;
      subject_name: string;
      class_level: string;
    }>;
    verified_by_subject: Array<{ subject: string; verified_count: number }>;
  };
  engagement: {
    mau_per_month: DashboardMonthlyPoint[];
    avg_likes_per_note: number;
    avg_views_per_note: number;
    view_to_like_conversion: number;
    most_viewed_notes: Array<{ id: number; title: string; subject: string; view_count: number; like_count: number }>;
    most_liked_notes: Array<{
      id: number;
      title: string;
      uploader_name: string;
      subject_name: string;
      like_count: number;
      dislike_count: number;
      is_teacher_verified: boolean;
    }>;
    most_commented_notes: Array<{ id: number; title: string; subject: string; comment_count: number }>;
    most_commented_chapters: Array<{
      title: string;
      number: number;
      subject_name: string;
      class_level: string;
      comment_count: number;
    }>;
    comment_reply_rate_pct: number;
    avg_comment_length: number;
  };
  community: {
    signups_per_month: DashboardMonthlyPoint[];
    invite_usage_pct: number;
    total_invites: number;
    used_invites: number;
    lurker_pct: number;
    lurker_count: number;
    uploader_retention_pct: number;
  };
  copilot: {
    total_queries: number;
    avg_queries_per_user: number;
    copilot_adoption_pct: number;
    most_queried_subjects: Array<{ subject_name: string; query_count: number }>;
    most_queried_chapters: Array<{
      chapter_title: string;
      chapter_number: number;
      subject_name: string;
      class_level: string;
      query_count: number;
    }>;
    queries_per_month: DashboardMonthlyPoint[];
  };
  retention: Array<{
    month: string;
    cohort_size: number;
    retained: number;
    retention_pct: number;
  }>;
  leaderboard: {
    top_uploaders: Array<{
      display_name: string;
      note_count: number;
      total_likes: number | null;
      verified_count: number;
    }>;
    top_by_likes: Array<{
      display_name: string;
      total_likes: number;
      note_count: number;
    }>;
  };
}
