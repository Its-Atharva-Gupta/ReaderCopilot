import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";

import BookSelector from "../components/BookSelector";
import ChatPanel from "../components/ChatPanel";
import ContextBadge from "../components/ContextBadge";
import PDFViewer from "../components/PDFViewer";
import { BOOKS } from "../config/books";
import { useReaderStore } from "../store/useReaderStore";
import type { ReaderDocument } from "../types";

const LIBRARY_DOCUMENTS: ReaderDocument[] = BOOKS.map((book) => ({
  id: book.id,
  label: book.label,
  kind: "pdf",
  source: "library",
  src: book.path,
}));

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

function sanitizeLabel(fileName: string) {
  const withoutExtension = fileName.replace(/\.[^.]+$/, "");
  return withoutExtension.trim() || "Uploaded document";
}

function isTextUpload(file: File) {
  return file.type.startsWith("text/") || /\.(md|markdown|txt|csv|json)$/i.test(file.name);
}

async function createUploadedDocument(file: File): Promise<ReaderDocument> {
  const id = `upload-${crypto.randomUUID()}`;
  const label = sanitizeLabel(file.name);

  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    return {
      id,
      label,
      kind: "pdf",
      source: "upload",
      src: URL.createObjectURL(file),
    };
  }

  if (file.type.startsWith("image/")) {
    return {
      id,
      label,
      kind: "image",
      source: "upload",
      src: URL.createObjectURL(file),
    };
  }

  if (isTextUpload(file)) {
    return {
      id,
      label,
      kind: "text",
      source: "upload",
      src: "",
      textContent: await file.text(),
    };
  }

  throw new Error("Unsupported file type. Upload a PDF, image, or text file.");
}

export default function BooksReaderPage() {
  const navigate = useNavigate();
  const { bookId } = useParams();
  const [uploadedDocuments, setUploadedDocuments] = useState<ReaderDocument[]>([]);
  const [currentDocumentId, setCurrentDocumentId] = useState(bookId || LIBRARY_DOCUMENTS[0].id);
  const [uploadError, setUploadError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedDocumentsRef = useRef<ReaderDocument[]>([]);

  const allDocuments = [...LIBRARY_DOCUMENTS, ...uploadedDocuments];
  const currentDocument =
    allDocuments.find((document) => document.id === currentDocumentId) ?? LIBRARY_DOCUMENTS[0];

  useEffect(() => {
    uploadedDocumentsRef.current = uploadedDocuments;
  }, [uploadedDocuments]);

  useEffect(() => {
    return () => {
      uploadedDocumentsRef.current.forEach((document) => {
        if (document.source === "upload" && document.src) {
          URL.revokeObjectURL(document.src);
        }
      });
    };
  }, []);

  useEffect(() => {
    const requestedDocument =
      (bookId && LIBRARY_DOCUMENTS.find((document) => document.id === bookId)) || LIBRARY_DOCUMENTS[0];
    setCurrentDocumentId(requestedDocument.id);
    resetReaderState();
    setUploadError("");
  }, [bookId]);

  const handleDocumentChange = (documentId: string) => {
    setCurrentDocumentId(documentId);
    setUploadError("");
    resetReaderState();

    const libraryMatch = LIBRARY_DOCUMENTS.find((document) => document.id === documentId);
    if (libraryMatch) {
      navigate(`/books/${documentId}`);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    try {
      const uploadedDocument = await createUploadedDocument(file);
      setUploadedDocuments((documents) => [uploadedDocument, ...documents]);
      setCurrentDocumentId(uploadedDocument.id);
      setUploadError("");
      resetReaderState();
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Unable to open that file.");
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#f3ede4] text-[#1f1a17]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md,.markdown,.csv,.json,text/plain,text/markdown,application/pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex w-[58%] flex-col border-r border-black/8 bg-[#ece2d3]">
        <BookSelector
          documents={allDocuments}
          currentId={currentDocumentId}
          onSelect={handleDocumentChange}
          onUpload={handleUploadClick}
          onBack={() => navigate("/")}
        />
        <PDFViewer document={currentDocument} />
      </div>

      <div className="flex w-[42%] flex-col bg-[#f8f4ee]">
        <ContextBadge />
        <ChatPanel />
        {uploadError && (
          <div className="border-t border-black/8 bg-[#fff1ea] px-4 py-3 text-sm text-[#8f4028]">
            {uploadError}
          </div>
        )}
      </div>
    </div>
  );
}
