import { create } from "zustand";
import type { ChatMessage, ContextPacket } from "../types";

interface ReaderState {
  currentPage: number;
  totalPages: number;
  pageText: string;
  pageImageBase64: string;
  selectedText: string;
  highlights: string[];
  messages: ChatMessage[];
  isLoading: boolean;
  queuedPrompt: string;
  setPageData: (page: number, total: number, text: string, image: string) => void;
  setSelectedText: (text: string) => void;
  addHighlight: (text: string) => void;
  clearHighlights: () => void;
  addMessage: (msg: ChatMessage) => void;
  setLoading: (value: boolean) => void;
  queuePrompt: (prompt: string) => void;
  clearQueuedPrompt: () => void;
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
  queuedPrompt: "",

  setPageData: (page, total, text, image) =>
    set({
      currentPage: page,
      totalPages: total,
      pageText: text,
      pageImageBase64: image,
    }),

  setSelectedText: (text) => set({ selectedText: text }),

  addHighlight: (text) =>
    set((state) => ({
      highlights: text.trim()
        ? [...state.highlights, text.trim()]
        : state.highlights,
    })),

  clearHighlights: () => set({ highlights: [] }),

  addMessage: (msg) => set((state) => ({ messages: [...state.messages, msg] })),

  setLoading: (value) => set({ isLoading: value }),

  queuePrompt: (prompt) => set({ queuedPrompt: prompt }),

  clearQueuedPrompt: () => set({ queuedPrompt: "" }),

  getContextPacket: () => {
    const state = get();
    return {
      currentPage: state.currentPage,
      totalPages: state.totalPages,
      pageText: state.pageText,
      pageImageBase64: state.pageImageBase64,
      selectedText: state.selectedText,
      highlights: state.highlights,
    };
  },
}));
