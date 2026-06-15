import TopNav from "../components/TopNav";
import NotesLibrary from "../components/NotesLibrary";

export default function HandwrittenNotesPage() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.16),_transparent_32%),_#030712] text-white">
      <TopNav />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <NotesLibrary
          title="Teacher-Verified Handwritten Notes"
          description="Focus only on handwritten uploads that passed the teacher-verification signal, with the same filters available across the full screen."
          emptyMessage="No teacher-verified handwritten notes match the current filters yet."
          onlyVerified
        />
      </main>
    </div>
  );
}
