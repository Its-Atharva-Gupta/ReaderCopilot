import { useEffect, useRef } from "react";

import { useReaderStore } from "../store/useReaderStore";

interface Props {
  imageUrls: string[];
  noteTitle: string;
}

export default function NoteImageViewer({ imageUrls, noteTitle }: Props) {
  const { currentPage, setPageData, setSelectedText } = useReaderStore();
  const initializedRef = useRef(false);

  const loadImage = (idx: number) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }
      ctx.drawImage(img, 0, 0);
      const base64 = canvas.toDataURL("image/jpeg", 0.7).split(",")[1] ?? "";
      setPageData(idx + 1, imageUrls.length, "", base64);
    };
    img.src = imageUrls[idx];
  };

  useEffect(() => {
    initializedRef.current = false;
    useReaderStore.setState({
      currentPage: 1,
      totalPages: imageUrls.length,
      pageText: "",
      pageImageBase64: "",
      selectedText: "",
      highlights: [],
      messages: [],
      isLoading: false,
    });
  }, [imageUrls.length, noteTitle]);

  useEffect(() => {
    if (imageUrls.length > 0 && !initializedRef.current) {
      initializedRef.current = true;
      loadImage(0);
    }
  }, [imageUrls]);

  return (
    <div
      className="flex flex-1 flex-col items-center gap-5 overflow-auto bg-[linear-gradient(180deg,#ece2d3_0%,#e6dac9_100%)] p-5"
      onMouseUp={() => setSelectedText(window.getSelection()?.toString() ?? "")}
    >
      <div className="flex flex-wrap items-center gap-3 rounded-full border border-black/8 bg-[#fff8ef]/90 px-4 py-2 text-sm text-[#33271f] shadow-sm">
        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8a6f5c]">
          Pages
        </span>
        {imageUrls.map((_, i) => (
          <button
            key={i}
            onClick={() => loadImage(i)}
            className={`rounded-full px-3 py-1.5 text-sm transition ${
              currentPage === i + 1
                ? "bg-[#1f1a17] text-[#fbf6ef]"
                : "bg-[#efe2d0] text-[#5d4b3e] hover:bg-[#e6d3bc]"
            }`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {imageUrls[currentPage - 1] && (
        <div className="rounded-[28px] border border-black/8 bg-[#f8f1e8] p-3 shadow-[0_30px_90px_rgba(67,47,30,0.12)]">
          <img
            src={imageUrls[currentPage - 1]}
            alt={`${noteTitle} - page ${currentPage}`}
            className="max-h-[78vh] max-w-full rounded-[22px] object-contain"
            onLoad={() => loadImage(currentPage - 1)}
          />
        </div>
      )}
    </div>
  );
}
