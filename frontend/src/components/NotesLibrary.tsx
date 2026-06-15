import { useEffect, useMemo, useState } from "react";

import type { Chapter, Note, Subject } from "../types";
import { api } from "../lib/api";
import NoteCard from "./NoteCard";

interface NotesLibraryProps {
  title: string;
  description: string;
  emptyMessage: string;
  onlyVerified?: boolean;
}

export default function NotesLibrary({
  title,
  description,
  emptyMessage,
  onlyVerified = false,
}: NotesLibraryProps) {
  const [classLevel, setClassLevel] = useState("8");
  const [taxonomy, setTaxonomy] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api.getTaxonomy(classLevel).then((data: Subject[]) => {
      setTaxonomy(data);
      setSubjectId("");
      setChapterId("");
    });
  }, [classLevel]);

  useEffect(() => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (classLevel) {
      params.class_level = classLevel;
    }
    if (subjectId) {
      params.subject_id = subjectId;
    }
    if (chapterId) {
      params.chapter_id = chapterId;
    }

    void api
      .getNotes(params)
      .then((data: Note[]) => setNotes(data))
      .finally(() => setLoading(false));
  }, [chapterId, classLevel, subjectId]);

  const selectedSubject = useMemo(
    () => taxonomy.find((subject) => String(subject.id) === subjectId),
    [subjectId, taxonomy],
  );
  const chapters: Chapter[] = selectedSubject?.chapters ?? [];

  const visibleNotes = useMemo(() => {
    if (!onlyVerified) {
      return notes;
    }
    return notes.filter((note) => note.is_teacher_verified);
  }, [notes, onlyVerified]);

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 shadow-2xl shadow-blue-950/20">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-blue-300">
          Notes Library
        </p>
        <h1 className="mt-3 text-4xl font-semibold text-white">{title}</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-gray-300">{description}</p>
        <div className="mt-6 flex flex-wrap gap-3 text-sm text-gray-300">
          <span className="rounded-full border border-white/10 bg-gray-900/70 px-4 py-2">
            {visibleNotes.length} results
          </span>
          {onlyVerified && (
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-4 py-2 text-emerald-200">
              Teacher-verified only
            </span>
          )}
        </div>
      </section>

      <section className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-6 shadow-2xl shadow-slate-950/20">
        <div className="grid gap-4 md:grid-cols-3">
          <select
            value={classLevel}
            onChange={(event) => setClassLevel(event.target.value)}
            className="rounded-xl border border-white/10 bg-gray-950 px-4 py-3 text-sm text-white"
          >
            {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((value) => (
              <option key={value} value={value}>
                Class {value}
              </option>
            ))}
          </select>

          <select
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
            className="rounded-xl border border-white/10 bg-gray-950 px-4 py-3 text-sm text-white"
          >
            <option value="">All subjects</option>
            {taxonomy.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>

          <select
            value={chapterId}
            onChange={(event) => setChapterId(event.target.value)}
            className="rounded-xl border border-white/10 bg-gray-950 px-4 py-3 text-sm text-white"
          >
            <option value="">All chapters</option>
            {chapters.map((chapter) => (
              <option key={chapter.id} value={chapter.id}>
                Chapter {chapter.number}: {chapter.title}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="space-y-4">
        {loading ? (
          <p className="text-sm text-gray-400">Loading notes...</p>
        ) : visibleNotes.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
            {emptyMessage}
          </div>
        ) : (
          visibleNotes.map((note) => <NoteCard key={note.id} note={note} />)
        )}
      </section>
    </div>
  );
}
