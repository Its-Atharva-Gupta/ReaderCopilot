import TopNav from "../components/TopNav";
import NotesLibrary from "../components/NotesLibrary";

export default function FeedPage() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.16),_transparent_32%),_#030712] text-white">
      <TopNav />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <NotesLibrary
          title="Full Notes Feed"
          description="Browse the complete note library in a full-screen layout with class, subject, and chapter filters."
          emptyMessage="No notes found for these filters."
        />
      </main>
    </div>
  );
}
