import { Link } from "react-router-dom";

import type { Note } from "../types";

export default function NoteCard({ note }: { note: Note }) {
  return (
    <Link
      to={`/notes/${note.id}`}
      className="block rounded-2xl border border-gray-800 bg-gray-900 p-5 transition hover:border-blue-500"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-white">{note.title}</h3>
          <p className="mt-2 text-sm text-gray-400">
            Class {note.class_level} · {note.subject_name} · {note.chapter_title}
          </p>
          <p className="mt-3 text-sm text-gray-300">
            {note.description || "No description provided."}
          </p>
        </div>
        {note.image_urls[0] && (
          <img
            src={note.image_urls[0]}
            alt={note.title}
            className="h-20 w-20 rounded-xl object-cover"
          />
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-400">
        <span>By {note.uploader_name}</span>
        <span>{note.like_count} likes</span>
        <span>{note.dislike_count} dislikes</span>
        {note.is_teacher_verified && (
          <span className="rounded-full bg-emerald-900/40 px-2 py-1 text-emerald-300">
            Teacher verified
          </span>
        )}
      </div>
    </Link>
  );
}
