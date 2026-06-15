import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { api } from "./lib/api";
import LeaderboardPage from "./pages/LeaderboardPage";
import BooksReaderPage from "./pages/BooksReaderPage";
import Dashboard from "./pages/Dashboard";
import FeedPage from "./pages/FeedPage";
import ForumPage from "./pages/ForumPage";
import HandwrittenNotesPage from "./pages/HandwrittenNotesPage";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NoteDetail from "./pages/NoteDetail";
import ProfilePage from "./pages/ProfilePage";
import Register from "./pages/Register";
import Upload from "./pages/Upload";
import { useAuthStore } from "./store/useAuthStore";

function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isRegistered, loading, registrationLoading } = useAuthStore();
  if (loading || registrationLoading) {
    return <div className="min-h-screen bg-gray-950" />;
  }
  if (!user) {
    return <Navigate to="/login" />;
  }
  if (!isRegistered) {
    return <Navigate to="/register" />;
  }
  return <>{children}</>;
}

function AuthBootstrap() {
  const { user, idToken, setIsStaff, setRegistered, setRegistrationLoading } = useAuthStore();

  useEffect(() => {
    if (!user || !idToken) {
      setRegistered(false);
      setIsStaff(false);
      setRegistrationLoading(false);
      return;
    }

    setRegistrationLoading(true);
    void api
      .me()
      .then((me) => {
        setRegistered(true);
        setIsStaff(me.is_staff_member);
      })
      .catch(() => {
        setRegistered(false);
        setIsStaff(false);
      })
      .finally(() => setRegistrationLoading(false));
  }, [idToken, setIsStaff, setRegistered, setRegistrationLoading, user]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthBootstrap />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />
        <Route
          path="/books"
          element={
            <ProtectedRoute>
              <BooksReaderPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/books/:bookId"
          element={
            <ProtectedRoute>
              <BooksReaderPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/feed"
          element={
            <ProtectedRoute>
              <FeedPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/handwritten-notes"
          element={
            <ProtectedRoute>
              <HandwrittenNotesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/forum"
          element={
            <ProtectedRoute>
              <ForumPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notes/:id"
          element={
            <ProtectedRoute>
              <NoteDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/upload"
          element={
            <ProtectedRoute>
              <Upload />
            </ProtectedRoute>
          }
        />
        <Route
          path="/leaderboard"
          element={
            <ProtectedRoute>
              <LeaderboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
