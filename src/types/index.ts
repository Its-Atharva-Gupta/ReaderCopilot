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
