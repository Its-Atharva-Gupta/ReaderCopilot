import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { sendMessage } from "../lib/openrouter";
import { useReaderStore } from "../store/useReaderStore";

interface ChatPanelProps {
  currentSubjectId?: number;
  currentChapterId?: number;
}

export default function ChatPanel({ currentSubjectId, currentChapterId }: ChatPanelProps) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const shouldStickToBottomRef = useRef(true);
  const {
    messages,
    isLoading,
    selectedText,
    queuedPrompt,
    addMessage,
    setLoading,
    addHighlight,
    setSelectedText,
    clearQueuedPrompt,
    getContextPacket,
  } = useReaderStore();

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !shouldStickToBottomRef.current) {
      return;
    }

    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldStickToBottomRef.current = distanceFromBottom < 80;
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isLoading) {
      return;
    }

    setInput("");
    shouldStickToBottomRef.current = true;

    const userMsg = { role: "user" as const, content: text };
    addMessage(userMsg);
    setLoading(true);

    try {
      void api.recordCopilotQuery(currentSubjectId, currentChapterId);
      const reply = await sendMessage([...messages, userMsg], getContextPacket());
      addMessage({ role: "assistant", content: reply });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Something went wrong.";
      addMessage({ role: "assistant", content: `Error: ${message}` });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!queuedPrompt || isLoading) {
      return;
    }

    clearQueuedPrompt();
    void handleSend(queuedPrompt);
  }, [clearQueuedPrompt, isLoading, queuedPrompt]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[linear-gradient(180deg,#f8f4ee_0%,#f3ece3_100%)] p-5"
      >
        {messages.length === 0 && (
          <div className="mt-10 rounded-[28px] border border-black/8 bg-white/80 p-6 text-center shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#8a6f5c]">
              Study Prompt
            </p>
            <p className="mt-4 font-serif text-2xl text-[#211913]">
              Ask anything about the page in view.
            </p>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#6b584a]">
              The assistant answers from the current page text, your selection, and
              saved highlights.
            </p>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-[24px] px-4 py-3 text-sm leading-6 shadow-sm ${
                message.role === "user"
                  ? "bg-[#1e1c1a] text-[#fbf6ef]"
                  : "border border-black/6 bg-white/88 text-[#2d241e]"
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="animate-pulse rounded-[24px] border border-black/6 bg-white/88 px-4 py-3 text-sm text-[#6b584a] shadow-sm">
              Thinking…
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {selectedText && (
        <div className="border-t border-black/8 bg-[#fffaf4] px-4 py-3">
          <button
            onClick={() => {
              addHighlight(selectedText);
              setSelectedText("");
            }}
            className="rounded-full bg-[#f5e2a9] px-4 py-2 text-xs font-medium text-[#5d460d] transition hover:bg-[#edd486]"
          >
            + Save highlight: "{selectedText.slice(0, 50)}
            {selectedText.length > 50 ? "…" : ""}"
          </button>
        </div>
      )}

      <div className="flex gap-3 border-t border-black/8 bg-[#fffaf4] p-4">
        <input
          className="flex-1 rounded-full border border-black/10 bg-white px-4 py-3 text-sm text-[#201915] outline-none transition focus:border-[#9d7e68] focus:ring-2 focus:ring-[#eadbcf]"
          placeholder="Ask about this page…"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              void handleSend();
            }
          }}
        />
        <button
          onClick={() => {
            void handleSend();
          }}
          disabled={isLoading || !input.trim()}
          className="rounded-full bg-[#1c1b19] px-5 py-3 text-sm text-[#fbf6ef] transition hover:bg-black disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  );
}
