import { signOut } from "firebase/auth";
import { Link } from "react-router-dom";

import { auth } from "../lib/firebase";
import { useAuthStore } from "../store/useAuthStore";

const navItems = [
  { label: "Books", to: "/books" },
  { label: "Handwritten Notes", to: "/handwritten-notes" },
  { label: "Feed", to: "/feed" },
  { label: "Forum", to: "/forum" },
  { label: "Leaderboard", to: "/leaderboard" },
  { label: "Profile", to: "/profile" },
];

export default function TopNav() {
  const user = useAuthStore((state) => state.user);

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-gray-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4 text-white">
        <div>
          <Link to="/" className="text-3xl font-bold tracking-tight">
            StudyNest
          </Link>
          <p className="mt-1 text-sm text-gray-400">
            Books, handwritten notes, peer discussion, and rankings in one workspace.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
          {navItems.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="rounded-full border border-white/10 px-3 py-2 transition hover:border-blue-500 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/profile"
            className="flex items-center gap-3 rounded-full border border-white/10 px-3 py-2 text-sm text-gray-300 transition hover:border-blue-500 hover:text-white"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || user.email || "Student"}
                className="h-8 w-8 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/20 text-xs font-semibold text-blue-100">
                {(user?.displayName || user?.email || "S").slice(0, 1).toUpperCase()}
              </span>
            )}
            <span>{user?.displayName || user?.email || "Student"}</span>
          </Link>
          <Link to="/upload" className="rounded-full bg-blue-600 px-4 py-2 text-sm text-white">
            Upload Notes
          </Link>
          <Link
            to="/leaderboard"
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-gray-200"
          >
            Full Leaderboard
          </Link>
          <Link
            to="/dashboard"
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-gray-200"
          >
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-gray-300 transition hover:text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    </header>
  );
}
