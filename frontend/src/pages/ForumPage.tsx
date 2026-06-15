import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import TopNav from "../components/TopNav";
import { api } from "../lib/api";
import type { Note } from "../types";

export default function ForumPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .getNotes()
      .then((data: Note[]) => setNotes(data))
      .finally(() => setLoading(false));
  }, []);

  const forumThreads = useMemo(
    () =>
      [...notes].sort((left, right) => {
        const scoreDifference =
          right.like_count - right.dislike_count - (left.like_count - left.dislike_count);
        if (scoreDifference !== 0) {
          return scoreDifference;
        }
        return right.like_count - left.like_count;
      }),
    [notes],
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.16),_transparent_32%),_#030712] text-white">
      <TopNav />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 shadow-2xl shadow-blue-950/20">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-blue-300">
            Forum
          </p>
          <h1 className="mt-3 text-4xl font-semibold text-white">Full Discussion Feed</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-gray-300">
            Every note can become a thread. Open the most active note discussions, keep
            questions tied to the material, and follow the strongest community signals.
          </p>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="space-y-4">
            {loading ? (
              <p className="text-sm text-gray-400">Loading forum threads...</p>
            ) : forumThreads.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                Discussion will appear here once notes start getting likes and comments.
              </div>
            ) : (
              forumThreads.map((note) => (
                <Link
                  key={note.id}
                  to={`/notes/${note.id}`}
                  className="block rounded-3xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-blue-500"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                        Discussion thread
                      </p>
                      <h2 className="mt-2 text-2xl font-semibold text-white">{note.title}</h2>
                      <p className="mt-3 text-sm leading-6 text-gray-400">
                        {note.description ||
                          "Open this note to read the content, vote on quality, and join the discussion."}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-blue-500/15 px-3 py-1 text-blue-200">
                        {note.like_count} likes
                      </span>
                      <span className="rounded-full bg-white/5 px-3 py-1 text-gray-300">
                        {note.dislike_count} dislikes
                      </span>
                      {note.is_teacher_verified && (
                        <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-200">
                          Teacher verified
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-3 text-xs text-gray-400">
                    <span>By {note.uploader_name}</span>
                    <span>Class {note.class_level}</span>
                    <span>{note.subject_name}</span>
                    <span>{note.chapter_title}</span>
                  </div>
                </Link>
              ))
            )}
          </div>

          <aside className="rounded-[2rem] border border-white/10 bg-gradient-to-br from-blue-950/40 to-gray-900 p-6">
            <p className="text-xs uppercase tracking-[0.22em] text-blue-300">How it works</p>
            <h2 className="mt-3 text-2xl font-semibold text-white">
              Discussion stays attached to the exact note being studied.
            </h2>
            <ul className="mt-5 space-y-3 text-sm leading-6 text-gray-300">
              <li>Open any note thread to ask follow-up questions in context.</li>
              <li>Likes and dislikes help strong explanations float upward.</li>
              <li>Verified notes keep trusted material easy to spot while discussing.</li>
            </ul>
            <Link
              to="/upload"
              className="mt-6 inline-flex rounded-full bg-white px-4 py-2 text-sm text-gray-950"
            >
              Post a new note
            </Link>
          </aside>
        </section>
      </main>
    </div>
  );
}
