import type { ChatMessage, ContextPacket } from "../types";

const MODEL = "nex-agi/nex-n2-pro:free";

function extractErrorMessage(body: unknown, status: number): string {
  if (typeof body === "string" && body.trim()) {
    return body;
  }

  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const topLevelMessage = typeof record.message === "string" ? record.message : "";
    const error = record.error;

    if (error && typeof error === "object") {
      const errorRecord = error as Record<string, unknown>;
      const errorMessage =
        typeof errorRecord.message === "string" ? errorRecord.message : "";
      const errorCode = typeof errorRecord.code === "string" ? errorRecord.code : "";
      const metadata =
        errorRecord.metadata && typeof errorRecord.metadata === "object"
          ? (errorRecord.metadata as Record<string, unknown>)
          : null;
      const rawMessage = metadata && typeof metadata.raw === "string" ? metadata.raw : "";

      if (rawMessage) {
        return rawMessage;
      }

      if (errorMessage && errorCode) {
        return `${errorMessage} (${errorCode})`;
      }

      if (errorMessage) {
        return errorMessage;
      }
    }

    if (topLevelMessage) {
      return topLevelMessage;
    }

    try {
      return JSON.stringify(body);
    } catch {
      return `OpenRouter request failed with status ${status}.`;
    }
  }

  return `OpenRouter request failed with status ${status}.`;
}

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
5. Give a short, crisp final answer.
6. Do not over-explain, do not show long reasoning, and do not think out loud.
7. Prefer 2-5 sentences or short bullet points unless the user explicitly asks for more detail.
8. Focus on the answer first, then a brief citation to the page content.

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

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": "http://localhost:5173",
      "X-Title": "PDF Study Co-Pilot",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "system", content: systemPrompt }, ...messagesForAPI],
      temperature: 0.5,
    }),
  });

  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new Error(extractErrorMessage(body, response.status));
  }

  const reply =
    body && typeof body === "object"
      ? (body as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message
          ?.content
      : undefined;
  if (typeof reply === "string" && reply.trim()) {
    return reply;
  }

  throw new Error(extractErrorMessage(body, response.status));
}
