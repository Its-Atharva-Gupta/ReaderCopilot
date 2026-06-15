import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { api } from "../lib/api";
import type { Comment, MentionableUser } from "../types";

const sortOptions = [
  { value: "top", label: "Top" },
  { value: "new", label: "New" },
  { value: "oldest", label: "Oldest" },
] as const;

function formatTimestamp(timestamp: string) {
  const value = new Date(timestamp);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function countComments(comments: Comment[]): number {
  return comments.reduce((total, comment) => total + 1 + countComments(comment.replies), 0);
}

function renderCommentText(content: string) {
  const segments = content.split(/(@[A-Za-z0-9_]+)/g);
  return segments.map((segment, index) => {
    if (/^@[A-Za-z0-9_]+$/.test(segment)) {
      return (
        <span key={`${segment}-${index}`} className="font-medium text-[#4363b5]">
          {segment}
        </span>
      );
    }
    return <span key={`${segment}-${index}`}>{segment}</span>;
  });
}

function findActiveMention(text: string, cursorPosition: number) {
  const uptoCursor = text.slice(0, cursorPosition);
  const mentionStart = uptoCursor.lastIndexOf("@");
  if (mentionStart < 0) {
    return null;
  }

  const beforeMention = mentionStart === 0 ? " " : uptoCursor[mentionStart - 1];
  if (/\S/.test(beforeMention)) {
    return null;
  }

  const rawQuery = uptoCursor.slice(mentionStart + 1);
  if (/\s/.test(rawQuery)) {
    return null;
  }

  return {
    start: mentionStart,
    end: cursorPosition,
    query: rawQuery,
  };
}

function ComposerActions({
  left,
  right,
}: {
  left?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <div className="text-xs text-[#8a6f5c]">{left}</div>
      <div className="flex flex-wrap items-center gap-2">{right}</div>
    </div>
  );
}

function CommentComposer({
  initialValue = "",
  submitLabel,
  placeholder,
  onSubmit,
  onCancel,
  autoFocus = false,
}: {
  initialValue?: string;
  submitLabel: string;
  placeholder: string;
  onSubmit: (content: string) => Promise<void>;
  onCancel?: () => void;
  autoFocus?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [content, setContent] = useState(initialValue);
  const [cursorPosition, setCursorPosition] = useState(initialValue.length);
  const [submitting, setSubmitting] = useState(false);
  const [suggestions, setSuggestions] = useState<MentionableUser[]>([]);
  const [activeMention, setActiveMention] = useState<ReturnType<typeof findActiveMention>>(null);

  useEffect(() => {
    setContent(initialValue);
    setCursorPosition(initialValue.length);
  }, [initialValue]);

  useEffect(() => {
    if (!autoFocus || !textareaRef.current) {
      return;
    }
    textareaRef.current.focus();
  }, [autoFocus]);

  useEffect(() => {
    const mention = findActiveMention(content, cursorPosition);
    setActiveMention(mention);
  }, [content, cursorPosition]);

  useEffect(() => {
    if (!activeMention) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      void api
        .getMentionableUsers(activeMention.query)
        .then((users) => setSuggestions(users))
        .catch(() => setSuggestions([]));
    }, 120);

    return () => window.clearTimeout(timer);
  }, [activeMention]);

  const submit = async () => {
    const trimmed = content.trim();
    if (!trimmed || submitting) {
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      setContent("");
      setSuggestions([]);
      setCursorPosition(0);
    } finally {
      setSubmitting(false);
    }
  };

  const applyMention = (user: MentionableUser) => {
    if (!activeMention) {
      return;
    }

    const nextContent =
      content.slice(0, activeMention.start) +
      `@${user.handle} ` +
      content.slice(activeMention.end);
    setContent(nextContent);
    setSuggestions([]);
    const nextCursor = activeMention.start + user.handle.length + 2;
    setCursorPosition(nextCursor);
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) {
        return;
      }
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <div className="rounded-[22px] border border-black/8 bg-white/90 p-4 shadow-sm">
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setCursorPosition(event.target.selectionStart ?? event.target.value.length);
          }}
          onClick={(event) => setCursorPosition(event.currentTarget.selectionStart ?? 0)}
          onKeyUp={(event) => setCursorPosition(event.currentTarget.selectionStart ?? 0)}
          onSelect={(event) => setCursorPosition(event.currentTarget.selectionStart ?? 0)}
          onKeyDown={handleKeyDown}
          rows={3}
          className="w-full rounded-2xl border border-black/10 bg-[#fffaf4] px-4 py-3 text-sm text-[#241d18] outline-none transition focus:border-[#4363b5]"
          placeholder={placeholder}
        />
        {activeMention && suggestions.length > 0 && (
          <div className="absolute left-0 top-full z-10 mt-2 w-full rounded-2xl border border-black/8 bg-white p-2 shadow-xl">
            {suggestions.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => applyMention(user)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-[#f7efe6]"
              >
                <div>
                  <p className="text-sm font-medium text-[#241d18]">{user.display_name}</p>
                  <p className="text-xs text-[#8a6f5c]">@{user.handle}</p>
                </div>
                <span className="text-xs text-[#8a6f5c]">{user.email}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <ComposerActions
        left="Press Enter to post, Shift+Enter for a new line, and @ to tag someone."
        right={
          <>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-black/10 px-3 py-2 text-sm text-[#5d4b3e]"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => void submit()}
              disabled={submitting}
              className="rounded-xl bg-[#1b1a18] px-4 py-2 text-sm text-[#f8f3eb] disabled:opacity-60"
            >
              {submitting ? "Posting..." : submitLabel}
            </button>
          </>
        }
      />
    </div>
  );
}

function CommentCard({
  comment,
  noteId,
  onRefresh,
  collapsed,
  onToggleCollapse,
  highlightedCommentId,
}: {
  comment: Comment;
  noteId: number;
  onRefresh: () => Promise<void>;
  collapsed: Record<number, boolean>;
  onToggleCollapse: (commentId: number) => void;
  highlightedCommentId: number | null;
}) {
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [editing, setEditing] = useState(false);

  const permalink = `${window.location.pathname}${window.location.search}#comment-${comment.id}`;
  const isCollapsed = collapsed[comment.id] ?? false;

  const copyPermalink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${permalink}`);
    } catch {
      window.location.hash = `comment-${comment.id}`;
    }
  };

  const deleteComment = async () => {
    if (!window.confirm("Delete this comment and all of its replies?")) {
      return;
    }
    await api.deleteComment(comment.id);
    await onRefresh();
  };

  return (
    <div
      id={`comment-${comment.id}`}
      className={`rounded-[22px] border bg-white/80 p-4 shadow-sm transition ${
        highlightedCommentId === comment.id
          ? "border-[#4363b5] ring-2 ring-[#4363b5]/20"
          : "border-black/8"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-[#241d18]">{comment.author}</p>
            <span className="text-xs text-[#8a6f5c]">@{comment.author_handle}</span>
            <span className="text-xs text-[#8a6f5c]">·</span>
            <span className="text-xs text-[#8a6f5c]">{formatTimestamp(comment.created_at)}</span>
            {comment.is_edited && (
              <span className="text-xs text-[#8a6f5c]">(edited {formatTimestamp(comment.edited_at ?? comment.created_at)})</span>
            )}
          </div>
          {comment.mentioned_users.length > 0 && (
            <p className="mt-2 text-xs text-[#8a6f5c]">
              Tagged:{" "}
              {comment.mentioned_users.map((user, index) => (
                <span key={user.id}>
                  @{user.handle}
                  {index < comment.mentioned_users.length - 1 ? ", " : ""}
                </span>
              ))}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5d4b3e]">
          {comment.replies.length > 0 && (
            <button type="button" onClick={() => onToggleCollapse(comment.id)} className="rounded-full border border-black/10 px-3 py-1.5">
              {isCollapsed ? `Expand (${comment.descendant_count})` : "Collapse"}
            </button>
          )}
          <button type="button" onClick={() => void copyPermalink()} className="rounded-full border border-black/10 px-3 py-1.5">
            Share
          </button>
          {comment.can_edit && (
            <button type="button" onClick={() => setEditing((value) => !value)} className="rounded-full border border-black/10 px-3 py-1.5">
              {editing ? "Close edit" : "Edit"}
            </button>
          )}
          {comment.can_delete && (
            <button type="button" onClick={() => void deleteComment()} className="rounded-full border border-[#d7b6ab] px-3 py-1.5 text-[#9c4d37]">
              Delete
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="mt-4">
          <CommentComposer
            initialValue={comment.content}
            submitLabel="Save"
            placeholder="Edit your comment..."
            autoFocus
            onCancel={() => setEditing(false)}
            onSubmit={async (content) => {
              await api.updateComment(comment.id, content);
              setEditing(false);
              await onRefresh();
            }}
          />
        </div>
      ) : (
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#5d4b3e]">
          {renderCommentText(comment.content)}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#5d4b3e]">
        <button
          type="button"
          onClick={() => setShowReplyBox((value) => !value)}
          className="font-medium text-[#4363b5]"
        >
          {showReplyBox ? "Cancel reply" : "Reply"}
        </button>
        {comment.reply_count > 0 && <span>{comment.reply_count} direct replies</span>}
        {comment.descendant_count > 0 && <span>{comment.descendant_count} total in thread</span>}
      </div>

      {showReplyBox && (
        <div className="mt-4">
          <CommentComposer
            initialValue={`@${comment.author_handle} `}
            submitLabel="Reply"
            placeholder="Write a reply..."
            autoFocus
            onCancel={() => setShowReplyBox(false)}
            onSubmit={async (content) => {
              await api.addReply(noteId, comment.id, content);
              setShowReplyBox(false);
              await onRefresh();
            }}
          />
        </div>
      )}

      {!isCollapsed && comment.replies.length > 0 && (
        <div className="mt-4 space-y-4 border-l border-black/8 pl-4">
          {comment.replies.map((reply) => (
            <CommentCard
              key={reply.id}
              comment={reply}
              noteId={noteId}
              onRefresh={onRefresh}
              collapsed={collapsed}
              onToggleCollapse={onToggleCollapse}
              highlightedCommentId={highlightedCommentId}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CommentSection({ noteId }: { noteId: number }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<(typeof sortOptions)[number]["value"]>("top");
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [highlightedCommentId, setHighlightedCommentId] = useState<number | null>(null);

  const totalComments = useMemo(() => countComments(comments), [comments]);

  const loadComments = async () => {
    const data = await api.getComments(noteId, sort);
    setComments(data);
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    void loadComments();
  }, [noteId, sort]);

  useEffect(() => {
    if (!comments.length || !window.location.hash.startsWith("#comment-")) {
      return;
    }

    const targetId = Number(window.location.hash.replace("#comment-", ""));
    if (!targetId) {
      return;
    }

    setHighlightedCommentId(targetId);
    window.setTimeout(() => {
      document.getElementById(`comment-${targetId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);
  }, [comments]);

  const toggleCollapse = (commentId: number) => {
    setCollapsed((current) => ({
      ...current,
      [commentId]: !current[commentId],
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 rounded-[22px] border border-black/8 bg-[#f8f1e8] p-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium text-[#241d18]">{totalComments} comments</p>
          <p className="mt-1 text-xs text-[#8a6f5c]">
            Infinite reply chains, editable comments, permalinks, and @mentions are enabled.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {sortOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSort(option.value)}
              className={`rounded-full px-3 py-2 text-sm ${
                sort === option.value
                  ? "bg-[#1b1a18] text-[#f8f3eb]"
                  : "border border-black/10 bg-white text-[#5d4b3e]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <CommentComposer
        submitLabel="Post"
        placeholder="Add a comment to this note..."
        onSubmit={async (content) => {
          await api.addComment(noteId, content);
          await loadComments();
        }}
      />

      {loading ? (
        <p className="text-sm text-[#8a6f5c]">Loading comments...</p>
      ) : comments.length === 0 ? (
        <p className="rounded-[22px] border border-dashed border-black/10 bg-white/50 p-6 text-sm text-[#8a6f5c]">
          No comments yet. Start the thread.
        </p>
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => (
            <CommentCard
              key={comment.id}
              comment={comment}
              noteId={noteId}
              onRefresh={loadComments}
              collapsed={collapsed}
              onToggleCollapse={toggleCollapse}
              highlightedCommentId={highlightedCommentId}
            />
          ))}
        </div>
      )}
    </div>
  );
}
