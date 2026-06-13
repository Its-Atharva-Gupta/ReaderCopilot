import { useState } from "react";
import BookSelector from "./components/BookSelector";
import ChatPanel from "./components/ChatPanel";
import ContextBadge from "./components/ContextBadge";
import PDFViewer from "./components/PDFViewer";
import { BOOKS } from "./config/books";
import { useReaderStore } from "./store/useReaderStore";
import type { Book } from "./types";

const CLASSES = ["Class 8"];

const SUBJECT_STYLES: Record<string, string> = {
  "class8-english-poorvi": "from-[#f6d8b8] via-[#f5b58e] to-[#d97757]",
  "class8-hindi-malhar": "from-[#f2d2d7] via-[#d89aa9] to-[#8f4f61]",
  "class8-science-curiosity": "from-[#d2efe6] via-[#89c9b6] to-[#2f7f73]",
  "class8-social-science-part-1": "from-[#e8ddc8] via-[#c8a978] to-[#7f5d34]",
  "class8-maths-part-1": "from-[#dbe6ff] via-[#9cbcff] to-[#4363b5]",
  "class8-maths-part-2": "from-[#e3dcff] via-[#bba9ff] to-[#6353c8]",
};

function resetReaderState() {
  useReaderStore.setState({
    currentPage: 1,
    totalPages: 0,
    pageText: "",
    pageImageBase64: "",
    selectedText: "",
    highlights: [],
    messages: [],
    isLoading: false,
  });
}

function BookCard({
  selectedBook,
}: {
  selectedBook: Book;
}) {
  return (
    <div className="overflow-hidden rounded-[28px] border border-black/10 bg-white/72 p-5 shadow-[0_24px_90px_rgba(34,24,18,0.08)] backdrop-blur-sm">
      <div
        className={`mb-5 h-28 rounded-[22px] bg-gradient-to-br ${
          SUBJECT_STYLES[selectedBook.id] ?? "from-[#d6d6d6] to-[#8f8f8f]"
        }`}
      />
      <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#8a6f5c]">
        Selected Subject
      </p>
      <h3 className="mt-3 font-serif text-3xl leading-tight text-[#201915]">
        {selectedBook.label}
      </h3>
      <p className="mt-3 text-sm leading-6 text-[#6f5b4c]">
        Read the full NCERT text, select passages, save highlights, and ask grounded
        questions from the exact page in view.
      </p>
    </div>
  );
}

export default function App() {
  const [selectedClass, setSelectedClass] = useState(CLASSES[0]);
  const [bookPath, setBookPath] = useState(BOOKS[0].path);
  const [isReaderOpen, setIsReaderOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const handleBookChange = (path: string) => {
    setBookPath(path);
    resetReaderState();
  };

  const openReader = (path?: string) => {
    if (path) {
      setBookPath(path);
    }
    resetReaderState();
    setIsReaderOpen(true);
    setIsPickerOpen(false);
  };

  if (!isReaderOpen) {
    const selectedBook = BOOKS.find((book) => book.path === bookPath) ?? BOOKS[0];

    return (
      <div className="min-h-screen overflow-hidden bg-[#f7f1e8] text-[#1f1a17]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(214,170,118,0.24),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(96,129,180,0.18),_transparent_24%)]" />

        <main className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-6 pb-12 pt-6 sm:px-8 lg:px-10">
          <header className="mb-10 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#7c6656]">
                SiteGPT Reader
              </p>
              <h1 className="mt-2 font-serif text-2xl text-[#241d18]">Study beautifully.</h1>
            </div>
            <button
              type="button"
              onClick={() => setIsPickerOpen(true)}
              className="rounded-full border border-[#1f1a17]/12 bg-white/80 px-5 py-2 text-sm font-medium text-[#241d18] shadow-sm transition hover:bg-white"
            >
              Open Reader
            </button>
          </header>

          <section className="grid flex-1 items-start gap-8">
            <div className="flex flex-col rounded-[36px] border border-black/8 bg-[linear-gradient(135deg,#fff8ee_0%,#f6ead8_42%,#f0e1d6_100%)] p-8 shadow-[0_40px_120px_rgba(89,58,24,0.10)] sm:p-10">
              <div>
                <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.34em] text-[#8a6f5c]">
                  AI Study Co-Pilot
                </p>
                <h2 className="landing-typewriter text-[clamp(2.5rem,4.2vw,4.6rem)] text-[#201915]">
                  <span className="block">
                    Turn <span className="text-[#4363b5]">textbooks</span> pages
                  </span>
                  <span className="landing-typewriter-line anim-typewriter block">into <span className="text-[#4363b5]">live tutoring</span>.</span>
                </h2>
                <p className="mt-6 max-w-2xl text-base leading-7 text-[#5d4b3e] sm:text-lg">
                  Read NCERT books on the left, ask questions on the right, and get
                  answers grounded in the page you are actually viewing. No wandering
                  context. No vague summaries.
                </p>
              </div>

              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                <div className="rounded-[24px] bg-white/72 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8a6f5c]">
                    Page-Aware
                  </p>
                  <p className="mt-3 text-sm leading-6 text-[#3c3028]">
                    The assistant sees the current page text and rendered page image.
                  </p>
                </div>
                <div className="rounded-[24px] bg-white/72 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8a6f5c]">
                    Selection-Aware
                  </p>
                  <p className="mt-3 text-sm leading-6 text-[#3c3028]">
                    Highlight a sentence and ask follow-ups without retyping the passage.
                  </p>
                </div>
                <div className="rounded-[24px] bg-white/72 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8a6f5c]">
                    Clean Focus
                  </p>
                  <p className="mt-3 text-sm leading-6 text-[#3c3028]">
                    Built to keep reading and questioning in one calm workspace.
                  </p>
                </div>
              </div>

              <div className="mt-8 grid gap-4 rounded-[28px] border border-black/8 bg-white/55 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#8a6f5c]">
                    Ready To Read
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[#6f5b4c]">
                    Start with <span className="font-medium text-[#2a221d]">{selectedBook.label}</span> and switch subjects any time from the reader.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(true)}
                  className="rounded-full bg-[#1b1a18] px-6 py-3 text-sm font-medium text-[#f8f3eb] transition hover:bg-black"
                >
                  Open Reader
                </button>
              </div>
            </div>
          </section>
        </main>

        {isPickerOpen && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#1f1a17]/18 px-6 backdrop-blur-sm">
            <div className="w-full max-w-xl rounded-[32px] border border-black/8 bg-[#fffaf4] p-6 shadow-[0_40px_120px_rgba(34,24,18,0.18)] sm:p-7">
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#8a6f5c]">
                    Open Reader
                  </p>
                  <h3 className="mt-2 font-serif text-3xl text-[#201915]">
                    Choose your book
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(false)}
                  className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm text-[#5d4b3e] transition hover:bg-[#faf4ec]"
                >
                  Close
                </button>
              </div>

              <div className="space-y-5">
                <div className="rounded-[24px] border border-black/8 bg-[#fffdf9] p-4">
                  <label
                    htmlFor="class-select"
                    className="block text-[11px] font-semibold uppercase tracking-[0.24em] text-[#8a6f5c]"
                  >
                    Class
                  </label>
                  <div className="mt-3 rounded-[18px] border border-black/10 bg-white px-4 py-3">
                    <select
                      id="class-select"
                      value={selectedClass}
                      onChange={(event) => setSelectedClass(event.target.value)}
                      className="w-full bg-transparent font-serif text-2xl text-[#201915] outline-none"
                    >
                      {CLASSES.map((className) => (
                        <option key={className} value={className}>
                          {className}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-sm text-[#6f5b4c]">NCERT textbook set</p>
                  </div>
                </div>

                <div className="rounded-[24px] border border-black/8 bg-[#fffdf9] p-4">
                  <label
                    htmlFor="subject-select"
                    className="block text-[11px] font-semibold uppercase tracking-[0.24em] text-[#8a6f5c]"
                  >
                    Subject
                  </label>
                  <div className="mt-3 rounded-[18px] border border-black/10 bg-white px-4 py-3">
                    <select
                      id="subject-select"
                      value={bookPath}
                      onChange={(event) => handleBookChange(event.target.value)}
                      className="w-full bg-transparent font-serif text-2xl text-[#201915] outline-none"
                    >
                      {BOOKS.map((book) => (
                        <option key={book.id} value={book.path}>
                          {book.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-sm text-[#6f5b4c]">
                      Switch subjects before entering the reader.
                    </p>
                  </div>
                </div>

                <BookCard selectedBook={selectedBook} />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => openReader(bookPath)}
                    className="rounded-full bg-[#1b1a18] px-6 py-3 text-sm font-medium text-[#f8f3eb] transition hover:bg-black"
                  >
                    Open Reader
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#f3ede4] text-[#1f1a17]">
      <div className="flex w-[58%] flex-col border-r border-black/8 bg-[#ece2d3]">
        <BookSelector
          onSelect={handleBookChange}
          current={bookPath}
          onBack={() => setIsReaderOpen(false)}
        />
        <PDFViewer bookPath={bookPath} />
      </div>

      <div className="flex w-[42%] flex-col bg-[#f8f4ee]">
        <ContextBadge />
        <ChatPanel />
      </div>
    </div>
  );
}
