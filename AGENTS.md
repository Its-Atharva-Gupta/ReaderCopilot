# AGENTS.md — PDF Study Co-Pilot MVP

## Project Overview

A single-page Vite + React app. Student reads pre-loaded school PDFs on the left, chats with an AI on the right. The AI sees exactly what page they're on, what text they've selected, and what they've highlighted — and answers **only** from that context.

---

## Guiding Principle: KISS

No backend. No database. No auth. OpenRouter is called directly from the browser. When in doubt, use React state over a library.

---

## Tech Stack

| Concern | Choice |
|---|---|
| Framework | Vite + React 18 |
| Language | TypeScript |
| Styling | Tailwind CSS |
| PDF rendering | `react-pdf` |
| Global state | `zustand` |
| LLM API | OpenRouter (called directly from browser) |

---

## Scaffold & Install

```bash
npm create vite@latest . -- --template react-ts
npm install react-pdf zustand
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

Add to `tailwind.config.js`:
```js
content: ["./index.html", "./src/**/*.{ts,tsx}"]
```

Add to `src/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

---

## Environment Variables

Create `.env` at the project root:

```
VITE_OPENROUTER_API_KEY=your_key_here
```

Read in code as `import.meta.env.VITE_OPENROUTER_API_KEY`.

---

## File Structure

```
src/
  components/
    BookSelector.tsx
    PDFViewer.tsx
    ChatPanel.tsx
    ContextBadge.tsx
  config/
    books.ts
  store/
    useReaderStore.ts
  lib/
    openrouter.ts
  types/
    index.ts
  App.tsx
  main.tsx
  index.css
public/
  books/          ← PDF files go here
.env
```

---

## Types (`src/types/index.ts`)

```ts
export interface Book {
  id: string;
  label: string;
  path: string;
}

export interface ContextPacket {
  currentPage: number;
  totalPages: number;
  pageText: string;
  pageImageBase64: string;
  selectedText: string;
  highlights: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
```

---

## Books Config (`src/config/books.ts`)

```ts
import type { Book } from "../types";

export const BOOKS: Book[] = [
  { id: "science-9", label: "Science Class 9", path: "/books/science-9.pdf" },
  { id: "maths-9",   label: "Maths Class 9",   path: "/books/maths-9.pdf"   },
];
```

Place PDF files at `public/books/science-9.pdf` etc. If no real PDFs are available, add any freely available PDF for testing and update this config accordingly.

---

## Zustand Store (`src/store/useReaderStore.ts`)

```ts
import { create } from "zustand";
import type { ContextPacket, ChatMessage } from "../types";

interface ReaderState {
  currentPage: number;
  totalPages: number;
  pageText: string;
  pageImageBase64: string;
  selectedText: string;
  highlights: string[];
  messages: ChatMessage[];
  isLoading: boolean;

  setPageData: (page: number, total: number, text: string, image: string) => void;
  setSelectedText: (text: string) => void;
  addHighlight: (text: string) => void;
  clearHighlights: () => void;
  addMessage: (msg: ChatMessage) => void;
  setLoading: (v: boolean) => void;
  getContextPacket: () => ContextPacket;
}

export const useReaderStore = create<ReaderState>((set, get) => ({
  currentPage: 1,
  totalPages: 0,
  pageText: "",
  pageImageBase64: "",
  selectedText: "",
  highlights: [],
  messages: [],
  isLoading: false,

  setPageData: (page, total, text, image) =>
    set({ currentPage: page, totalPages: total, pageText: text, pageImageBase64: image }),

  setSelectedText: (text) => set({ selectedText: text }),

  addHighlight: (text) =>
    set((s) => ({ highlights: text.trim() ? [...s.highlights, text.trim()] : s.highlights })),

  clearHighlights: () => set({ highlights: [] }),

  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),

  setLoading: (v) => set({ isLoading: v }),

  getContextPacket: () => {
    const s = get();
    return {
      currentPage: s.currentPage,
      totalPages: s.totalPages,
      pageText: s.pageText,
      pageImageBase64: s.pageImageBase64,
      selectedText: s.selectedText,
      highlights: s.highlights,
    };
  },
}));
```

---

## OpenRouter Client (`src/lib/openrouter.ts`)

Called directly from the browser — no backend needed. OpenRouter supports CORS.

```ts
import type { ChatMessage, ContextPacket } from "../types";

const MODELS = [
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "google/gemma-2-9b-it:free",
];

function buildSystemPrompt(ctx: ContextPacket): string {
  const highlightBlock =
    ctx.highlights.length > 0
      ? `\nHighlighted passages:\n${ctx.highlights.map((h, i) => `${i + 1}. "${h}"`).join("\n")}`
      : "";

  const selectionBlock = ctx.selectedText
    ? `\nCurrently selected text: "${ctx.selectedText}"`
    : "";

  return `You are a study assistant. You have the current page of the student's textbook.

STRICT RULES:
1. Answer ONLY from the page content below. No outside knowledge.
2. If the answer isn't in the context, say: "I can't find that on this page."
3. Cite where in the page your answer comes from.
4. Keep answers concise and student-friendly.

--- CONTEXT ---
Page: ${ctx.currentPage} of ${ctx.totalPages}
${selectionBlock}
${highlightBlock}

Page text:
${ctx.pageText || "(Image-only page — use the visual content.)"}
--- END CONTEXT ---`;
}

export async function sendMessage(
  messages: ChatMessage[],
  context: ContextPacket
): Promise<string> {
  const systemPrompt = buildSystemPrompt(context);
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;

  const lastUserMessage = messages[messages.length - 1];

  const messagesForAPI = [
    ...messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
    {
      role: "user",
      content: [
        ...(context.pageImageBase64
          ? [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${context.pageImageBase64}` } }]
          : []),
        { type: "text", text: lastUserMessage.content },
      ],
    },
  ];

  for (const model of MODELS) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": "http://localhost:5173",
          "X-Title": "PDF Study Co-Pilot",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "system", content: systemPrompt }, ...messagesForAPI],
          max_tokens: 800,
          temperature: 0.2,
        }),
      });

      if (!res.ok) continue;

      const data = await res.json();
      const reply = data.choices?.[0]?.message?.content;
      if (reply) return reply;
    } catch {
      continue;
    }
  }

  throw new Error("All models failed. Check your VITE_OPENROUTER_API_KEY.");
}
```

---

## PDF Viewer (`src/components/PDFViewer.tsx`)

```tsx
import { useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { useReaderStore } from "../store/useReaderStore";

pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

interface Props {
  bookPath: string;
}

export default function PDFViewer({ bookPath }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { currentPage, setPageData, setSelectedText } = useReaderStore();
  const totalPagesRef = useRef(0);

  // Track text selection
  useEffect(() => {
    const handleMouseUp = () => {
      const sel = window.getSelection()?.toString() ?? "";
      setSelectedText(sel);
    };
    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, [setSelectedText]);

  const handleLoadSuccess = ({ numPages }: { numPages: number }) => {
    totalPagesRef.current = numPages;
  };

  const handleRenderSuccess = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const imageBase64 = canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
    // pageText is set separately via onGetTextSuccess; pass empty string here
    // and update via setPageData once both are ready
    useReaderStore.setState((s) => ({
      pageImageBase64: imageBase64,
      totalPages: totalPagesRef.current,
    }));
  };

  const handleGetTextSuccess = ({ items }: { items: any[] }) => {
    const text = items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    useReaderStore.setState({ pageText: text });
  };

  const prev = () =>
    useReaderStore.setState((s) => ({ currentPage: Math.max(1, s.currentPage - 1) }));
  const next = () =>
    useReaderStore.setState((s) => ({
      currentPage: Math.min(totalPagesRef.current, s.currentPage + 1),
    }));

  return (
    <div className="flex flex-col items-center flex-1 overflow-auto bg-gray-900 p-4 gap-4">
      {/* Page navigation */}
      <div className="flex items-center gap-4 text-white text-sm">
        <button
          onClick={prev}
          className="px-3 py-1 bg-gray-700 rounded hover:bg-gray-600 disabled:opacity-40"
          disabled={currentPage <= 1}
        >
          ← Prev
        </button>
        <span>Page {currentPage} / {totalPagesRef.current || "?"}</span>
        <button
          onClick={next}
          className="px-3 py-1 bg-gray-700 rounded hover:bg-gray-600"
        >
          Next →
        </button>
      </div>

      {/* PDF render */}
      <Document
        file={bookPath}
        onLoadSuccess={handleLoadSuccess}
        className="shadow-xl"
      >
        <Page
          pageNumber={currentPage}
          renderTextLayer={true}
          renderAnnotationLayer={false}
          canvasRef={canvasRef}
          onRenderSuccess={handleRenderSuccess}
          onGetTextSuccess={handleGetTextSuccess}
          width={Math.min(window.innerWidth * 0.55, 800)}
        />
      </Document>
    </div>
  );
}
```

---

## Context Badge (`src/components/ContextBadge.tsx`)

```tsx
import { useReaderStore } from "../store/useReaderStore";

export default function ContextBadge() {
  const { currentPage, totalPages, selectedText, highlights, clearHighlights } =
    useReaderStore();

  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-gray-800 border-b border-gray-700 text-xs text-gray-300">
      <span className="bg-gray-700 px-2 py-0.5 rounded">
        Page {currentPage}/{totalPages}
      </span>

      {selectedText && (
        <span className="bg-blue-900 px-2 py-0.5 rounded max-w-xs truncate">
          Selected: "{selectedText.slice(0, 40)}{selectedText.length > 40 ? "…" : ""}"
        </span>
      )}

      {highlights.length > 0 && (
        <span className="bg-yellow-800 px-2 py-0.5 rounded flex items-center gap-1">
          {highlights.length} highlight{highlights.length > 1 ? "s" : ""}
          <button onClick={clearHighlights} className="ml-1 text-yellow-300 hover:text-white">×</button>
        </span>
      )}
    </div>
  );
}
```

---

## Chat Panel (`src/components/ChatPanel.tsx`)

```tsx
import { useState, useRef, useEffect } from "react";
import { useReaderStore } from "../store/useReaderStore";
import { sendMessage } from "../lib/openrouter";

export default function ChatPanel() {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const { messages, isLoading, selectedText, addMessage, setLoading, addHighlight, setSelectedText, getContextPacket } =
    useReaderStore();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isLoading) return;
    setInput("");

    const userMsg = { role: "user" as const, content: text };
    addMessage(userMsg);
    setLoading(true);

    try {
      const reply = await sendMessage([...messages, userMsg], getContextPacket());
      addMessage({ role: "assistant", content: reply });
    } catch (e: any) {
      addMessage({ role: "assistant", content: `Error: ${e.message}` });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-gray-500 text-sm text-center mt-8">
            Ask anything about the current page.
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] px-3 py-2 rounded-lg text-sm whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-700 text-gray-100"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-700 text-gray-400 px-3 py-2 rounded-lg text-sm animate-pulse">
              Thinking…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Highlight button */}
      {selectedText && (
        <div className="px-3 py-1 border-t border-gray-700">
          <button
            onClick={() => { addHighlight(selectedText); setSelectedText(""); }}
            className="text-xs text-yellow-400 hover:text-yellow-300"
          >
            + Save highlight: "{selectedText.slice(0, 50)}…"
          </button>
        </div>
      )}

      {/* Input */}
      <div className="flex gap-2 p-3 border-t border-gray-700">
        <input
          className="flex-1 bg-gray-800 text-white text-sm px-3 py-2 rounded outline-none border border-gray-600 focus:border-blue-500"
          placeholder="Ask about this page…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
        />
        <button
          onClick={handleSend}
          disabled={isLoading || !input.trim()}
          className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-500 disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  );
}
```

---

## Book Selector (`src/components/BookSelector.tsx`)

```tsx
import { BOOKS } from "../config/books";

interface Props {
  onSelect: (path: string) => void;
  current: string;
}

export default function BookSelector({ onSelect, current }: Props) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 border-b border-gray-700">
      <span className="text-xs text-gray-400">Book:</span>
      <select
        value={current}
        onChange={(e) => onSelect(e.target.value)}
        className="bg-gray-700 text-white text-sm px-2 py-1 rounded outline-none"
      >
        {BOOKS.map((b) => (
          <option key={b.id} value={b.path}>{b.label}</option>
        ))}
      </select>
    </div>
  );
}
```

---

## App Root (`src/App.tsx`)

```tsx
import { useState } from "react";
import { BOOKS } from "./config/books";
import BookSelector from "./components/BookSelector";
import PDFViewer from "./components/PDFViewer";
import ContextBadge from "./components/ContextBadge";
import ChatPanel from "./components/ChatPanel";
import { useReaderStore } from "./store/useReaderStore";

export default function App() {
  const [bookPath, setBookPath] = useState(BOOKS[0].path);

  const handleBookChange = (path: string) => {
    setBookPath(path);
    // Reset reader state when switching books
    useReaderStore.setState({
      currentPage: 1,
      totalPages: 0,
      pageText: "",
      pageImageBase64: "",
      selectedText: "",
      highlights: [],
      messages: [],
    });
  };

  return (
    <div className="flex h-screen bg-gray-950 text-white overflow-hidden">
      {/* Left: PDF viewer */}
      <div className="flex flex-col w-3/5 border-r border-gray-800">
        <BookSelector onSelect={handleBookChange} current={bookPath} />
        <PDFViewer bookPath={bookPath} />
      </div>

      {/* Right: Chat */}
      <div className="flex flex-col w-2/5">
        <ContextBadge />
        <ChatPanel />
      </div>
    </div>
  );
}
```

---

## Build Order

Build in this exact order:

1. `src/types/index.ts`
2. `src/config/books.ts`
3. `src/store/useReaderStore.ts`
4. `src/lib/openrouter.ts`
5. `src/components/BookSelector.tsx`
6. `src/components/ContextBadge.tsx`
7. `src/components/PDFViewer.tsx`
8. `src/components/ChatPanel.tsx`
9. `src/App.tsx`
10. Add a test PDF to `public/books/` and update `src/config/books.ts`

---

## What NOT to Build

- ❌ Auth / login
- ❌ PDF upload / drag-and-drop
- ❌ Freehand drawing
- ❌ Vector DB / embeddings / RAG
- ❌ Any backend / API routes
- ❌ Persistent storage
- ❌ Streaming responses

---

## Verification Checklist

- [ ] `npm run dev` starts without errors on `localhost:5173`
- [ ] PDF renders and pages turn with Prev/Next
- [ ] Selecting text updates the ContextBadge
- [ ] "Save highlight" button appears and adds to highlight count
- [ ] Chat sends and receives a reply grounded in page content
- [ ] Switching books resets to page 1 with empty chat