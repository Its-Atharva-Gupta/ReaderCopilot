# SiteGPT Reader

SiteGPT Reader is a single-page React application for reading school textbooks and asking page-grounded questions alongside the document. The interface keeps the PDF on the left and the AI chat on the right so the student can read, select passages, save highlights, and ask follow-up questions without losing context.

This project is intentionally simple. It uses no backend, no database, no authentication, and no persistent storage. The OpenRouter API is called directly from the browser, and the assistant is constrained to the currently visible page context.

## Overview

The app is designed as a lightweight study co-pilot for preloaded PDF books. A student opens a subject, navigates the PDF, selects text, optionally saves highlights, and then chats with an AI assistant that receives:

- the current page number
- total page count
- extracted text from the active page
- a JPEG snapshot of the rendered page
- the current text selection
- any saved highlights

The assistant is prompted to answer only from that context. If the relevant answer is not available on the page, it is instructed to say so rather than hallucinate.

## Current Product State

The repository currently includes:

- a styled landing screen that lets the user choose a Class 8 NCERT book
- a two-pane reader workspace with the PDF viewer and chat side by side
- six bundled Class 8 textbook PDFs under `public/books/class8-full/`
- a page-aware and selection-aware chat flow powered by OpenRouter
- highlight capture stored in client state for the current session

The current implementation goes beyond the original scaffold in `AGENTS.md` by providing a more polished interface and a curated textbook set for immediate use.

## Key Features

- Page-grounded AI answers
  The assistant receives the exact page text and page image for the page currently in view.

- Selection-aware follow-up
  Text selected in the PDF is reflected in the UI and included in the model context.

- Saved highlights
  Selected passages can be saved as highlights and sent along with future questions.

- Multi-book reading flow
  Students can switch among bundled Class 8 books from the landing screen or inside the reader.

- No backend required
  The app runs entirely in the browser with Vite, React, Zustand, Tailwind CSS, and `react-pdf`.

## Tech Stack

| Concern | Choice |
| --- | --- |
| Framework | Vite + React 18 |
| Language | TypeScript |
| Styling | Tailwind CSS |
| PDF rendering | `react-pdf` |
| State management | `zustand` |
| AI provider | OpenRouter |
| Runtime model flow | Browser-side `fetch` calls to OpenRouter |

## How It Works

### 1. Book selection

The app starts on a landing page. The user chooses a preloaded book from the bundled Class 8 set and opens the reader workspace.

### 2. PDF rendering

`react-pdf` renders the selected PDF page. The app also:

- tracks the active page number
- extracts page text from the PDF text layer
- captures the rendered canvas as a base64 JPEG

### 3. Context capture

Zustand stores the reading context in one place:

- `currentPage`
- `totalPages`
- `pageText`
- `pageImageBase64`
- `selectedText`
- `highlights`
- `messages`
- `isLoading`

### 4. Prompt assembly

When the student sends a chat message, the app builds a strict system prompt that includes:

- current page metadata
- current selection, if any
- saved highlights, if any
- extracted page text

The final user message may also include the page image as a multimodal input when available.

### 5. Model fallback

The app tries a small sequence of OpenRouter free models and returns the first successful reply:

- `google/gemma-4-26b-a4b-it:free`
- `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`
- `google/gemma-2-9b-it:free`

If all models fail, the app surfaces an error in chat.

## Architecture

### Frontend flow

- `src/App.tsx`
  Controls the landing experience, reader layout, selected class, selected book, and state resets when switching books.

- `src/components/BookSelector.tsx`
  Displays the active subject selector and a back button to return to the landing screen.

- `src/components/PDFViewer.tsx`
  Renders the PDF, handles page navigation, extracts text, captures the canvas image, and watches for text selection.

- `src/components/ContextBadge.tsx`
  Shows the active page, current text selection, and highlight count.

- `src/components/ChatPanel.tsx`
  Renders the conversation UI, sends messages, shows loading states, and exposes the save-highlight action.

- `src/store/useReaderStore.ts`
  Central Zustand store for reading context and chat session state.

- `src/lib/openrouter.ts`
  Builds the model prompt and sends requests directly to OpenRouter.

### Content source

Books are configured in `src/config/books.ts` and served from `public/books/class8-full/`.

### Styling

Tailwind handles layout and component styling. A small amount of global styling and animation lives in `src/index.css`, including the landing page typewriter effect and font choices.

## Repository Structure

```text
.
├── public/
│   └── books/
│       └── class8-full/
├── src/
│   ├── components/
│   │   ├── BookSelector.tsx
│   │   ├── ChatPanel.tsx
│   │   ├── ContextBadge.tsx
│   │   └── PDFViewer.tsx
│   ├── config/
│   │   └── books.ts
│   ├── lib/
│   │   └── openrouter.ts
│   ├── store/
│   │   └── useReaderStore.ts
│   ├── types/
│   │   └── index.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── AGENTS.md
├── package.json
├── tailwind.config.js
└── vite.config.ts
```

## Local Development

### Prerequisites

- Node.js 18 or newer recommended
- npm
- an OpenRouter API key

### Installation

```bash
npm install
```

### Environment variables

Create a `.env` file in the project root:

```env
VITE_OPENROUTER_API_KEY=your_openrouter_api_key_here
```

The app reads the key using `import.meta.env.VITE_OPENROUTER_API_KEY`.

### Start the development server

```bash
npm run dev
```

By default, Vite serves the app at:

```text
http://localhost:5173
```

### Production build

```bash
npm run build
```

### Preview the production build

```bash
npm run preview
```

## Usage

1. Launch the app.
2. Click `Open Reader` from the landing page.
3. Choose a subject from the bundled Class 8 books.
4. Navigate the PDF with `Prev` and `Next`.
5. Select text directly inside the PDF page.
6. Save important passages as highlights if needed.
7. Ask a question in the chat panel.
8. Review the answer, which should stay grounded in the current page context.

## Included Books

The repository currently points to these books in `src/config/books.ts`:

- Class 8 English - Poorvi
- Class 8 Hindi - Malhar
- Class 8 Science - Curiosity
- Class 8 Social Science - Exploring Society Part 1
- Class 8 Maths - Ganita Prakash Part 1
- Class 8 Maths - Ganita Prakash Part 2

If you want to change or expand the library, add PDFs under `public/books/` and update `src/config/books.ts`.

## Prompting and Grounding Strategy

The assistant is given a system instruction with strict rules:

- answer only from the current page context
- avoid outside knowledge
- say "I can't find that on this page." when the answer is missing
- cite where the answer came from on the page
- keep responses concise and student-friendly

This project uses a pragmatic grounding strategy rather than retrieval or embeddings. The model receives page text and page imagery directly from the active page, which is enough for a focused MVP study workflow.

## State Management

The app uses a single Zustand store for session-level client state. This keeps the implementation small and easy to reason about.

State is reset when:

- the user switches books
- the user re-enters the reader from the landing screen

State is not persisted across refreshes or sessions.

## Design Notes

The UI aims for a calm reading atmosphere rather than a generic dashboard. The current implementation includes:

- warm paper-like backgrounds
- serif display typography for titles
- a monospace animated hero headline
- rounded card surfaces and soft shadows

This creates a distinct reader-first visual identity while keeping the product simple.

## Security and Privacy Considerations

This project is intentionally backend-free, which keeps setup simple but introduces important tradeoffs:

- the OpenRouter API key is exposed to the browser environment
- users with access to the running app can inspect client-side network requests
- the application has no server-side protection or usage controls

For a personal prototype or internal demo, this may be acceptable. For public deployment, you should strongly consider moving model requests behind a backend proxy.

## Limitations

- No backend, auth, or user accounts
- No persistent storage for chats or highlights
- No PDF upload flow
- No streaming model responses
- No retrieval, embeddings, or cross-document search
- Answers are intentionally constrained to the current page, not the whole book
- Model quality and availability depend on OpenRouter free-tier behavior
- PDF width is currently derived from `window.innerWidth` during render and is not fully responsive to container resizes

## Verification Checklist

Use the following checklist when validating the app locally:

- `npm run dev` starts successfully
- the landing page opens and allows subject selection
- the reader opens with the selected PDF
- `Prev` and `Next` change the page
- selecting text updates the context badge
- saving a highlight increases the highlight count
- chat messages send successfully
- AI responses stay grounded in the visible page context
- switching books resets page state, highlights, and chat history

## Future Improvements

If this project evolves beyond MVP scope, sensible next steps could include:

- secure server-side proxying for model requests
- per-page citation formatting improvements
- better mobile adaptation for the split-pane layout
- searchable table of contents or chapter navigation
- session persistence for highlights and conversation history
- book-level or chapter-level context modes in addition to page-only mode
- loading and error states for PDF failures

## License

No license file is currently included in this repository. Add one before public distribution if needed.
