import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import type {
  TextContent,
  TextItem,
  TextMarkedContent,
} from "pdfjs-dist/types/src/display/api";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { useReaderStore } from "../store/useReaderStore";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface Props {
  bookPath: string;
}

export default function PDFViewer({ bookPath }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const totalPagesRef = useRef(0);
  const { currentPage, setPageData, setSelectedText } = useReaderStore();
  const [pageText, setPageText] = useState("");
  const [pageImageBase64, setPageImageBase64] = useState("");

  useEffect(() => {
    setPageText("");
    setPageImageBase64("");
  }, [bookPath, currentPage]);

  useEffect(() => {
    const handleMouseUp = () => {
      const selection = window.getSelection()?.toString() ?? "";
      setSelectedText(selection);
    };

    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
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
        file={bookPath}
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
