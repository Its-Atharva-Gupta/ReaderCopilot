import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import Leaderboard from "../components/Leaderboard";
import NoteCard from "../components/NoteCard";
import TopNav from "../components/TopNav";
import { BOOKS } from "../config/books";
import { api } from "../lib/api";
import type { LeaderboardData, Note } from "../types";

function SectionHeader({
  eyebrow,
  title,
  description,
  actionLabel,
  actionTo,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-blue-300">
          {eyebrow}
        </p>
        <h2 className="mt-3 text-3xl font-semibold text-white">{title}</h2>
        <p className="mt-3 text-sm leading-6 text-gray-400">{description}</p>
      </div>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="inline-flex rounded-full border border-white/10 px-4 py-2 text-sm text-gray-200 transition hover:border-blue-500 hover:text-white"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

function SectionShell({
  id,
  children,
  className = "",
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`mt-16 rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 shadow-2xl shadow-slate-950/20 ${className}`}
    >
      {children}
    </section>
  );
}

export default function Home() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardData | null>(null);

  useEffect(() => {
    setLoading(true);
    void api
      .getNotes()
      .then((data: Note[]) => setNotes(data))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void api.getLeaderboard().then((data: LeaderboardData) => setLeaderboardData(data));
  }, []);
  const handwrittenNotes = useMemo(
    () => notes.filter((note) => note.is_teacher_verified).slice(0, 3),
    [notes],
  );
  const feedPreview = useMemo(() => notes.slice(0, 4), [notes]);
  const forumThreads = useMemo(
    () => [...notes].sort((left, right) => right.like_count - left.like_count).slice(0, 3),
    [notes],
  );
  const featuredBooks = useMemo(() => BOOKS.slice(0, 4), []);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.16),_transparent_32%),_#030712] text-white">
      <TopNav />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 shadow-2xl shadow-blue-950/20">
          <div className="grid gap-10 lg:grid-cols-[1.3fr_0.9fr]">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.25em] text-blue-300">
                Your study dashboard
              </p>
              <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight text-white md:text-5xl">
                One place for textbooks, handwritten notes, discussion, and progress.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-gray-300">
                Jump between official books, student uploads, verified handwritten explanations,
                and the class leaderboard without leaving the feed.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/feed"
                  className="rounded-full bg-blue-600 px-5 py-3 text-sm text-white"
                >
                  Open Full Feed
                </Link>
                <Link
                  to="/books"
                  className="rounded-full border border-white/10 px-5 py-3 text-sm text-gray-200"
                >
                  Open Books
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-gray-900/70 p-5">
                <p className="text-xs uppercase tracking-[0.24em] text-gray-500">Books</p>
                <p className="mt-3 text-3xl font-semibold">{BOOKS.length}</p>
                <p className="mt-2 text-sm text-gray-400">Class-ready PDFs already loaded into the reader.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-gray-900/70 p-5">
                <p className="text-xs uppercase tracking-[0.24em] text-gray-500">Verified</p>
                <p className="mt-3 text-3xl font-semibold">{handwrittenNotes.length}</p>
                <p className="mt-2 text-sm text-gray-400">Teacher-verified handwritten notes surfaced first.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-gray-900/70 p-5">
                <p className="text-xs uppercase tracking-[0.24em] text-gray-500">Discussion</p>
                <p className="mt-3 text-3xl font-semibold">{forumThreads.length}</p>
                <p className="mt-2 text-sm text-gray-400">Popular note threads ready for follow-up questions.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-gray-900/70 p-5">
                <p className="text-xs uppercase tracking-[0.24em] text-gray-500">Leaderboard</p>
                <p className="mt-3 text-3xl font-semibold">
                  {leaderboardData?.top_uploaders.length ?? 0}
                </p>
                <p className="mt-2 text-sm text-gray-400">Top contributors highlighted for the class.</p>
              </div>
            </div>
          </div>
        </section>

        <SectionShell id="books">
          <SectionHeader
            eyebrow="Books"
            title="Official textbooks, ready to open"
            description="Start from school books before jumping into community notes so students can compare explanations with the source material."
            actionLabel="Open books workspace"
            actionTo="/books"
          />
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {featuredBooks.map((book, index) => (
              <Link
                key={book.id}
                to={`/books/${book.id}`}
                className="group rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 p-5 transition hover:border-blue-500"
              >
                <div className="flex h-full flex-col justify-between gap-8">
                  <div>
                    <p className="text-xs uppercase tracking-[0.22em] text-blue-300">
                      Book {index + 1}
                    </p>
                    <h3 className="mt-3 text-lg font-semibold text-white">{book.label}</h3>
                    <p className="mt-3 text-sm leading-6 text-gray-400">
                      Open the complete PDF in a new tab for focused reading.
                    </p>
                  </div>
                  <span className="text-sm text-gray-300 transition group-hover:text-white">
                    Open in reader
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </SectionShell>

        <SectionShell id="handwritten-notes">
          <SectionHeader
            eyebrow="Handwritten Notes"
            title="Clean handwritten explanations with extra trust"
            description="These uploads are surfaced from the current class filters and prioritized when they carry teacher verification."
            actionLabel="Open full handwritten notes page"
            actionTo="/handwritten-notes"
          />
          <div className="mt-8 space-y-4">
            {handwrittenNotes.length > 0 ? (
              handwrittenNotes.map((note) => <NoteCard key={note.id} note={note} />)
            ) : (
              <div className="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                No teacher-verified handwritten notes match the current filters yet.
              </div>
            )}
          </div>
        </SectionShell>

        <SectionShell id="notes">
          <SectionHeader
            eyebrow="Feed"
            title="Latest uploads from the main note feed"
            description="Home now shows only a preview. Open the full feed for a dedicated full-screen browsing experience with filters."
            actionLabel="Open full feed"
            actionTo="/feed"
          />

          <div className="mt-8 space-y-4">
            {loading ? (
              <p className="text-sm text-gray-400">Loading notes...</p>
            ) : feedPreview.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                No notes have been uploaded yet.
              </div>
            ) : (
              feedPreview.map((note) => <NoteCard key={note.id} note={note} />)
            )}
          </div>
        </SectionShell>

        <SectionShell id="forum">
          <SectionHeader
            eyebrow="Forum"
            title="Use note pages as discussion threads"
            description="Students can open a note, ask follow-up questions in comments, and build lightweight class discussion around the most useful uploads."
            actionLabel="Open full forum"
            actionTo="/forum"
          />

          <div className="mt-8 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-4">
              {forumThreads.length > 0 ? (
                forumThreads.map((note) => (
                  <Link
                    key={note.id}
                    to={`/notes/${note.id}`}
                    className="block rounded-3xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-blue-500"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.22em] text-gray-500">
                          Active thread
                        </p>
                        <h3 className="mt-2 text-xl font-semibold text-white">{note.title}</h3>
                        <p className="mt-3 text-sm leading-6 text-gray-400">
                          {note.description || "Open this note to read, vote, and join the discussion."}
                        </p>
                      </div>
                      <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs text-blue-200">
                        {note.like_count} likes
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-400">
                      <span>By {note.uploader_name}</span>
                      <span>{note.subject_name}</span>
                      <span>{note.chapter_title}</span>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                  Discussion will appear here once notes start getting likes and comments.
                </div>
              )}
            </div>

            <div className="rounded-[2rem] border border-white/10 bg-gradient-to-br from-blue-950/40 to-gray-900 p-6">
              <p className="text-xs uppercase tracking-[0.22em] text-blue-300">How forum works</p>
              <h3 className="mt-3 text-2xl font-semibold text-white">Every useful note can become a study thread.</h3>
              <ul className="mt-5 space-y-3 text-sm leading-6 text-gray-300">
                <li>Open a note to vote on quality and usefulness.</li>
                <li>Leave comments to ask doubts or suggest corrections.</li>
                <li>Replies keep class discussion tied to the exact note being studied.</li>
              </ul>
              <Link to="/upload" className="mt-6 inline-flex rounded-full bg-white px-4 py-2 text-sm text-gray-950">
                Post a new note
              </Link>
            </div>
          </div>
        </SectionShell>

        <SectionShell id="leaderboard" className="pb-12">
          <SectionHeader
            eyebrow="Leaderboard"
            title="Celebrate the students who contribute the most"
            description="Quickly spotlight the top uploaders and the note authors getting the strongest feedback from the class."
            actionLabel="Open full leaderboard"
            actionTo="/leaderboard"
          />
          <div className="mt-8">
            {leaderboardData ? (
              <Leaderboard data={leaderboardData} />
            ) : (
              <p className="text-sm text-gray-400">Loading leaderboard...</p>
            )}
          </div>
        </SectionShell>
      </main>
    </div>
  );
}
