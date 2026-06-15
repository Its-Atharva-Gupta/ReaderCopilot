import { useReaderStore } from "../store/useReaderStore";

export default function ContextBadge() {
  const { currentPage, totalPages, selectedText, highlights, clearHighlights } =
    useReaderStore();

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-black/8 bg-[#fffaf4] px-4 py-3 text-xs text-[#5d4b3e]">
      <span className="rounded-full bg-[#efe2d0] px-3 py-1 font-medium text-[#3f3128]">
        Page {currentPage}/{totalPages}
      </span>

      {selectedText && (
        <span className="max-w-xs truncate rounded-full bg-[#dce7f8] px-3 py-1 text-[#264264]">
          Selected: "{selectedText.slice(0, 40)}
          {selectedText.length > 40 ? "…" : ""}"
        </span>
      )}

      {highlights.length > 0 && (
        <span className="flex items-center gap-1 rounded-full bg-[#f7df9c] px-3 py-1 text-[#5e4710]">
          {highlights.length} highlight{highlights.length > 1 ? "s" : ""}
          <button
            onClick={clearHighlights}
            className="ml-1 text-[#7a5b10] transition hover:text-[#2d2110]"
          >
            ×
          </button>
        </span>
      )}
    </div>
  );
}
