import type { ReaderDocument } from "../types";

interface Props {
  documents: ReaderDocument[];
  currentId: string;
  onSelect: (documentId: string) => void;
  onUpload: () => void;
  onBack: () => void;
}

export default function BookSelector({
  documents,
  currentId,
  onSelect,
  onUpload,
  onBack,
}: Props) {
  const libraryDocuments = documents.filter((document) => document.source === "library");
  const uploadedDocuments = documents.filter((document) => document.source === "upload");

  return (
    <div className="flex items-center justify-between gap-4 border-b border-black/8 bg-[#f8f1e8]/90 px-5 py-4 backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border border-black/10 bg-white/80 px-4 py-2 text-xs font-medium uppercase tracking-[0.2em] text-[#5d4b3e] transition hover:bg-white"
        >
          Back
        </button>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8a6f5c]">
            Active Document
          </p>
          <p className="mt-1 font-serif text-xl text-[#221a15]">Reader Workspace</p>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-3">
        <label className="flex min-w-0 items-center gap-3 rounded-full border border-black/10 bg-white/80 px-4 py-2 shadow-sm">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8a6f5c]">
            Document
          </span>
          <select
            value={currentId}
            onChange={(event) => onSelect(event.target.value)}
            className="min-w-0 bg-transparent text-sm font-medium text-[#221a15] outline-none"
          >
            <optgroup label="Library">
              {libraryDocuments.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.label}
                </option>
              ))}
            </optgroup>
            {uploadedDocuments.length > 0 && (
              <optgroup label="Uploads">
                {uploadedDocuments.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        <button
          type="button"
          onClick={onUpload}
          className="rounded-full border border-black/10 bg-white/80 px-4 py-2 text-xs font-medium uppercase tracking-[0.18em] text-[#5d4b3e] transition hover:bg-white"
        >
          Upload
        </button>
      </div>
    </div>
  );
}
