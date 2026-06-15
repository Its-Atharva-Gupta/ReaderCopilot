import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../lib/api";
import { useAuthStore } from "../store/useAuthStore";
import type { Subject } from "../types";

export default function Upload() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const [classLevel, setClassLevel] = useState("8");
  const [taxonomy, setTaxonomy] = useState<Subject[]>([]);
  const [taxonomyLoading, setTaxonomyLoading] = useState(true);
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [taxonomyError, setTaxonomyError] = useState("");

  useEffect(() => {
    setTaxonomyLoading(true);
    setTaxonomyError("");
    void api
      .getTaxonomy(classLevel)
      .then((data: Subject[]) => {
        setTaxonomy(data);
        setSubjectId("");
        setChapterId("");
      })
      .catch((loadError) => {
        setTaxonomy([]);
        setSubjectId("");
        setChapterId("");
        setTaxonomyError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load subjects and chapters right now.",
        );
      })
      .finally(() => setTaxonomyLoading(false));
  }, [classLevel]);

  const selectedSubject = useMemo(
    () => taxonomy.find((subject) => String(subject.id) === subjectId),
    [subjectId, taxonomy],
  );
  const hasSubjects = taxonomy.length > 0;
  const hasChapters = Boolean(selectedSubject?.chapters.length);
  const canSubmit = Boolean(user && subjectId && chapterId && title.trim() && files.length > 0);

  const handleSubmit = async () => {
    if (!user) {
      setError("You need to be signed in to upload notes.");
      return;
    }

    if (!subjectId) {
      setError("Select a subject before uploading.");
      return;
    }

    if (!chapterId) {
      setError("Select a chapter before uploading.");
      return;
    }

    if (!title.trim()) {
      setError("Enter a title for the note set.");
      return;
    }

    if (files.length === 0) {
      setError("Choose at least one image to upload.");
      return;
    }

    setLoading(true);
    setError("");
    setStatus("Uploading images to local backend storage...");
    try {
      const imageUrls = await Promise.all(
        files.slice(0, 10).map((file) => api.uploadNoteImage(file)),
      );
      setStatus("Saving note details...");
      const note = await api.createNote({
        chapter_id: Number(chapterId),
        title: title.trim(),
        description: description.trim(),
        image_urls: imageUrls,
      });
      navigate(`/notes/${note.id}`);
    } catch (submitError) {
      const message =
        submitError instanceof Error ? submitError.message : "Unable to upload this note right now.";
      setError(message);
    } finally {
      setLoading(false);
      setStatus("");
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 px-6 py-8 text-white">
      <div className="mx-auto max-w-3xl rounded-2xl border border-gray-800 bg-gray-900 p-6">
        <h1 className="text-3xl font-bold">Upload Notes</h1>
        <p className="mt-2 text-sm text-gray-400">
          Upload up to 10 images for a single note set.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <select
            value={classLevel}
            onChange={(event) => setClassLevel(event.target.value)}
            className="rounded-xl border border-gray-700 bg-gray-950 px-4 py-3 text-sm text-white"
          >
            {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((value) => (
              <option key={value} value={value}>
                Class {value}
              </option>
            ))}
          </select>

          <select
            value={subjectId}
            onChange={(event) => {
              setSubjectId(event.target.value);
              setChapterId("");
              setError("");
            }}
            disabled={taxonomyLoading || !hasSubjects}
            className="rounded-xl border border-gray-700 bg-gray-950 px-4 py-3 text-sm text-white"
          >
            <option value="">
              {taxonomyLoading
                ? "Loading subjects..."
                : hasSubjects
                  ? "Select subject"
                  : "No subjects available"}
            </option>
            {taxonomy.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>

          <select
            value={chapterId}
            onChange={(event) => {
              setChapterId(event.target.value);
              setError("");
            }}
            disabled={!subjectId || !hasChapters}
            className="rounded-xl border border-gray-700 bg-gray-950 px-4 py-3 text-sm text-white"
          >
            <option value="">
              {!subjectId
                ? "Select subject first"
                : hasChapters
                  ? "Select chapter"
                  : "No chapters available"}
            </option>
            {(selectedSubject?.chapters ?? []).map((chapter) => (
              <option key={chapter.id} value={chapter.id}>
                Chapter {chapter.number}: {chapter.title}
              </option>
            ))}
          </select>
        </div>
        {taxonomyError && <p className="mt-4 text-sm text-red-400">{taxonomyError}</p>}
        {!taxonomyLoading && !taxonomyError && !hasSubjects && (
          <p className="mt-4 text-sm text-amber-300">
            No subjects or chapters are configured for Class {classLevel} yet.
          </p>
        )}

        <div className="mt-4 space-y-4">
          <input
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setError("");
            }}
            className="w-full rounded-xl border border-gray-700 bg-gray-950 px-4 py-3 text-sm text-white"
            placeholder="Note title"
          />
          <textarea
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setError("");
            }}
            className="min-h-32 w-full rounded-xl border border-gray-700 bg-gray-950 px-4 py-3 text-sm text-white"
            placeholder="Describe what these notes cover"
          />
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => {
              setFiles(Array.from(event.target.files ?? []).slice(0, 10));
              setError("");
            }}
            className="w-full rounded-xl border border-gray-700 bg-gray-950 px-4 py-3 text-sm text-white"
          />
          {files.length > 0 && (
            <p className="text-sm text-gray-400">{files.length} file(s) selected</p>
          )}
          {loading && status && <p className="text-sm text-blue-300">{status}</p>}
          {error && <p className="text-sm text-red-400">{error}</p>}
          {!error && !canSubmit && (
            <p className="text-sm text-gray-400">
              Select a subject and chapter, add a title, and choose at least one image to enable upload.
            </p>
          )}
        </div>

        <button
          onClick={() => void handleSubmit()}
          disabled={loading || !canSubmit}
          className="mt-6 rounded-full bg-blue-600 px-5 py-3 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Uploading..." : "Upload Note"}
        </button>
      </div>
    </div>
  );
}
