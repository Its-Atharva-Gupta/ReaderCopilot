import type { ChatMessage, ContextPacket } from "../types";

const MODELS = [
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "google/gemma-2-9b-it:free",
];

function buildSystemPrompt(ctx: ContextPacket): string {
  const highlightBlock =
    ctx.highlights.length > 0
      ? `\nHighlighted passages:\n${ctx.highlights
          .map((highlight, index) => `${index + 1}. "${highlight}"`)
          .join("\n")}`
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

type ApiMessage =
  | { role: "system" | "assistant" | "user"; content: string }
  | {
      role: "user";
      content: Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
    };

export async function sendMessage(
  messages: ChatMessage[],
  context: ContextPacket,
): Promise<string> {
  const systemPrompt = buildSystemPrompt(context);
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("Missing VITE_OPENROUTER_API_KEY in .env.");
  }

  const lastUserMessage = messages[messages.length - 1];

  const messagesForAPI: ApiMessage[] = [
    ...messages
      .slice(0, -1)
      .map((message) => ({ role: message.role, content: message.content as string })),
    {
      role: "user",
      content: [
        ...(context.pageImageBase64
          ? [
              {
                type: "image_url" as const,
                image_url: {
                  url: `data:image/jpeg;base64,${context.pageImageBase64}`,
                },
              },
            ]
          : []),
        { type: "text", text: lastUserMessage.content },
      ],
    },
  ];

  for (const model of MODELS) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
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

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const reply = data.choices?.[0]?.message?.content;
      if (typeof reply === "string" && reply.trim()) {
        return reply;
      }
    } catch {
      continue;
    }
  }

  throw new Error("All models failed. Check your VITE_OPENROUTER_API_KEY.");
}
