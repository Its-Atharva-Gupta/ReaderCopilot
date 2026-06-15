import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import ChatPanel from "../components/ChatPanel";
import CommentSection from "../components/CommentSection";
import ContextBadge from "../components/ContextBadge";
import NoteImageViewer from "../components/NoteImageViewer";
import PDFViewer from "../components/PDFViewer";
import VoteButtons from "../components/VoteButtons";
import { useReaderStore } from "../store/useReaderStore";
import { api } from "../lib/api";
import type { Note } from "../types";

function resetReaderState(totalPages = 0) {
  useReaderStore.setState({
    currentPage: 1,
    totalPages,
    pageText: "",
    pageImageBase64: "",
    selectedText: "",
    highlights: [],
    messages: [],
    isLoading: false,
  });
}

export default function NoteDetail() {
  const params = useParams();
  const noteId = Number(params.id);
  const [note, setNote] = useState<Note | null>(null);
  const currentPage = useReaderStore((state) => state.currentPage);
  const queuePrompt = useReaderStore((state) => state.queuePrompt);

  const loadNote = async () => {
    const data = await api.getNote(noteId);
    setNote(data);
  };

  useEffect(() => {
    if (!noteId) {
      return;
    }

    resetReaderState();
    void loadNote();
  }, [noteId]);

  useEffect(() => {
    if (note) {
      resetReaderState(note.image_urls.length);
    }
  }, [note]);

  const handleVote = async (value: 1 | -1) => {
    if (!note) {
      return;
    }

    const response = await api.vote(note.id, value);
    setNote({
      ...note,
      like_count: response.like_count,
      dislike_count: response.dislike_count,
      net_score: response.like_count - response.dislike_count,
    });
  };

  const handleOCR = () => {
    if (!note) {
      return;
    }

    queuePrompt(
      `Please read this note page carefully and transcribe the visible handwritten or printed text from the current page before answering. Then summarize the key points from this page in clean bullet points.`,
    );
  };

  if (!note) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3ede4] text-[#6f5b4c]">
        Loading note...
      </div>
    );
  }

  const noteDocument = note.pdf_url
    ? {
        id: `note-${note.id}`,
        label: note.title,
        kind: "pdf" as const,
        source: "upload" as const,
        src: note.pdf_url,
      }
    : null;

  return (
    <div className="flex h-screen overflow-hidden bg-[#f3ede4] text-[#1f1a17]">
      <div className="flex min-h-0 w-[58%] flex-col border-r border-black/8 bg-[#ece2d3]">
        <div className="flex items-center justify-between gap-4 border-b border-black/8 bg-[#f8f1e8]/90 px-5 py-4 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-full border border-black/10 bg-white/80 px-4 py-2 text-xs font-medium uppercase tracking-[0.2em] text-[#5d4b3e] transition hover:bg-white"
            >
              Back
            </Link>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8a6f5c]">
                Note Reader
              </p>
              <p className="mt-1 font-serif text-xl text-[#221a15]">{note.title}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6f5b4c]">
            <span className="rounded-full border border-black/10 bg-white/80 px-3 py-2">
              Class {note.class_level}
            </span>
            <span className="rounded-full border border-black/10 bg-white/80 px-3 py-2">
              {note.subject_name}
            </span>
            {note.is_teacher_verified && (
              <span className="rounded-full bg-[#dcead7] px-3 py-2 text-[#2f6a42]">
                Handwritten Verified
              </span>
            )}
          </div>
        </div>

        {noteDocument ? (
          <PDFViewer document={noteDocument} />
        ) : (
          <NoteImageViewer imageUrls={note.image_urls} noteTitle={note.title} />
        )}
      </div>

      <div className="flex min-h-0 w-[42%] flex-col overflow-hidden bg-[#f8f4ee]">
        <ContextBadge />
        <div className="border-b border-black/8 bg-[#fffaf4] px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8a6f5c]">
            Note Details
          </p>
          <p className="mt-2 text-sm leading-6 text-[#6f5b4c]">
            {note.description || "Open the note pages, ask questions in the copilot, and use comments for discussion."}
          </p>
          <p className="mt-3 text-sm text-[#3c3028]">
            By {note.uploader_name} · {note.chapter_title}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <VoteButtons
              likeCount={note.like_count}
              dislikeCount={note.dislike_count}
              onVote={handleVote}
            />
            <button
              onClick={handleOCR}
              className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm text-[#241d18] transition hover:bg-[#faf4ec]"
            >
              Run OCR
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <ChatPanel
            currentSubjectId={note.subject_id}
            currentChapterId={note.chapter_id}
          />
        </div>

        <div className="min-h-0 max-h-[38vh] shrink-0 overflow-y-auto border-t border-black/8 bg-[#fffaf4] p-4">
          <h2 className="font-serif text-2xl text-[#201915]">Discussion</h2>
          <div className="mt-4">
            <CommentSection noteId={note.id} />
          </div>
        </div>
      </div>

    </div>
  );
}
