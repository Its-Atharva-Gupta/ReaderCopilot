import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import type { TextContent, TextItem, TextMarkedContent } from "pdfjs-dist/types/src/display/api";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

import { useReaderStore } from "../store/useReaderStore";
import type { ReaderDocument } from "../types";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface Props {
  document: ReaderDocument;
}

function PdfWorkspace({ document: readerDocument }: { document: ReaderDocument }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const totalPagesRef = useRef(0);
  const { currentPage, setPageData, setSelectedText } = useReaderStore();
  const [pageText, setPageText] = useState("");
  const [pageImageBase64, setPageImageBase64] = useState("");

  useEffect(() => {
    setPageText("");
    setPageImageBase64("");
  }, [currentPage, readerDocument.id]);

  useEffect(() => {
    const handleMouseUp = () => {
      const selection = window.getSelection()?.toString() ?? "";
      setSelectedText(selection);
    };

    window.document.addEventListener("mouseup", handleMouseUp);
    return () => window.document.removeEventListener("mouseup", handleMouseUp);
  }, [setSelectedText]);

  useEffect(() => {
    if (!pageText && !pageImageBase64) {
      return;
    }

    setPageData(currentPage, totalPagesRef.current, pageText, pageImageBase64);
  }, [currentPage, pageImageBase64, pageText, setPageData]);

  const handleLoadSuccess = ({ numPages }: { numPages: number }) => {
    totalPagesRef.current = numPages;
    setPageData(currentPage, numPages, pageText, pageImageBase64);
  };

  const handleRenderSuccess = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const imageBase64 = canvas.toDataURL("image/jpeg", 0.7).split(",")[1] ?? "";
    setPageImageBase64(imageBase64);
  };

  const handleGetTextSuccess = (textContent: TextContent) => {
    const text = textContent.items
      .map((item: TextItem | TextMarkedContent) => ("str" in item ? item.str : ""))
      .join(" ");
    setPageText(text);
  };

  const prev = () => {
    useReaderStore.setState((state) => ({
      currentPage: Math.max(1, state.currentPage - 1),
    }));
  };

  const next = () => {
    useReaderStore.setState((state) => ({
      currentPage: Math.min(totalPagesRef.current, state.currentPage + 1),
    }));
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-5 overflow-auto bg-[linear-gradient(180deg,#ece2d3_0%,#e6dac9_100%)] p-5">
      <div className="flex items-center gap-4 rounded-full border border-black/8 bg-[#fff8ef]/90 px-4 py-2 text-sm text-[#33271f] shadow-sm">
        <button
          onClick={prev}
          className="rounded-full bg-[#efe2d0] px-3 py-1.5 transition hover:bg-[#e6d3bc] disabled:opacity-40"
          disabled={currentPage <= 1}
        >
          ← Prev
        </button>
        <span>
          Page {currentPage} / {totalPagesRef.current || "?"}
        </span>
        <button
          onClick={next}
          className="rounded-full bg-[#efe2d0] px-3 py-1.5 transition hover:bg-[#e6d3bc] disabled:opacity-40"
          disabled={currentPage >= totalPagesRef.current}
        >
          Next →
        </button>
      </div>

      <Document
        file={readerDocument.src}
        onLoadSuccess={handleLoadSuccess}
        className="rounded-[28px] border border-black/8 bg-[#f8f1e8] p-3 shadow-[0_30px_90px_rgba(67,47,30,0.12)]"
      >
        <Page
          pageNumber={currentPage}
          renderTextLayer
          renderAnnotationLayer={false}
          canvasRef={(node) => {
            canvasRef.current = node;
          }}
          onRenderSuccess={handleRenderSuccess}
          onGetTextSuccess={handleGetTextSuccess}
          width={Math.min(window.innerWidth * 0.55, 800)}
        />
      </Document>
    </div>
  );
}

function ImageWorkspace({ document: readerDocument }: { document: ReaderDocument }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const { setPageData, setSelectedText } = useReaderStore();

  useEffect(() => {
    useReaderStore.setState({ currentPage: 1, totalPages: 1 });
    setSelectedText("");
  }, [readerDocument.id, setSelectedText]);

  useEffect(() => {
    const imageElement = imageRef.current;
    const canvasElement = canvasRef.current;
    if (!imageElement || !canvasElement) {
      return;
    }

    const syncImageContext = () => {
      const context = canvasElement.getContext("2d");
      if (!context) {
        return;
      }

      canvasElement.width = imageElement.naturalWidth;
      canvasElement.height = imageElement.naturalHeight;
      context.drawImage(imageElement, 0, 0);

      const imageBase64 = canvasElement.toDataURL("image/jpeg", 0.85).split(",")[1] ?? "";
      setPageData(1, 1, "", imageBase64);
    };

    if (imageElement.complete) {
      syncImageContext();
      return;
    }

    imageElement.addEventListener("load", syncImageContext);
    return () => imageElement.removeEventListener("load", syncImageContext);
  }, [readerDocument.id, readerDocument.src, setPageData]);

  return (
    <div className="flex flex-1 flex-col items-center gap-5 overflow-auto bg-[linear-gradient(180deg,#ece2d3_0%,#e6dac9_100%)] p-5">
      <div className="rounded-full border border-black/8 bg-[#fff8ef]/90 px-4 py-2 text-sm text-[#33271f] shadow-sm">
        Single-page image upload
      </div>

      <div className="rounded-[28px] border border-black/8 bg-[#f8f1e8] p-3 shadow-[0_30px_90px_rgba(67,47,30,0.12)]">
        <img
          ref={imageRef}
          src={readerDocument.src}
          alt={readerDocument.label}
          className="max-h-[78vh] w-auto max-w-full rounded-[22px] object-contain"
        />
      </div>

      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
    </div>
  );
}

function TextWorkspace({ document: readerDocument }: { document: ReaderDocument }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { setPageData, setSelectedText } = useReaderStore();

  useEffect(() => {
    setPageData(1, 1, readerDocument.textContent ?? "", "");
    setSelectedText("");
  }, [readerDocument.id, readerDocument.textContent, setPageData, setSelectedText]);

  useEffect(() => {
    const handleMouseUp = () => {
      const selection = window.getSelection()?.toString() ?? "";
      const container = containerRef.current;
      if (!container || !selection.trim()) {
        setSelectedText(selection);
        return;
      }

      const activeNode = window.getSelection()?.anchorNode;
      if (activeNode && container.contains(activeNode)) {
        setSelectedText(selection);
        return;
      }

      setSelectedText("");
    };

    window.document.addEventListener("mouseup", handleMouseUp);
    return () => window.document.removeEventListener("mouseup", handleMouseUp);
  }, [setSelectedText]);

  return (
    <div className="flex flex-1 flex-col items-center gap-5 overflow-auto bg-[linear-gradient(180deg,#ece2d3_0%,#e6dac9_100%)] p-5">
      <div className="rounded-full border border-black/8 bg-[#fff8ef]/90 px-4 py-2 text-sm text-[#33271f] shadow-sm">
        Single-page text upload
      </div>

      <div
        ref={containerRef}
        className="w-full max-w-4xl rounded-[28px] border border-black/8 bg-[#f8f1e8] p-6 shadow-[0_30px_90px_rgba(67,47,30,0.12)]"
      >
        <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#2c241e]">
          {readerDocument.textContent}
        </pre>
      </div>
    </div>
  );
}

export default function PDFViewer({ document: readerDocument }: Props) {
  if (readerDocument.kind === "image") {
    return <ImageWorkspace document={readerDocument} />;
  }

  if (readerDocument.kind === "text") {
    return <TextWorkspace document={readerDocument} />;
  }

  return <PdfWorkspace document={readerDocument} />;
}
