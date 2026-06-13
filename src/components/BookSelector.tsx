import { BOOKS } from "../config/books";

interface Props {
  onSelect: (path: string) => void;
  current: string;
  onBack: () => void;
}

export default function BookSelector({ onSelect, current, onBack }: Props) {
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
            Active Book
          </p>
          <p className="mt-1 font-serif text-xl text-[#221a15]">Reader Workspace</p>
        </div>
      </div>

      <label className="flex min-w-0 items-center gap-3 rounded-full border border-black/10 bg-white/80 px-4 py-2 shadow-sm">
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8a6f5c]">
          Subject
        </span>
        <select
          value={current}
          onChange={(event) => onSelect(event.target.value)}
          className="min-w-0 bg-transparent text-sm font-medium text-[#221a15] outline-none"
        >
          {BOOKS.map((book) => (
            <option key={book.id} value={book.path}>
              {book.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
