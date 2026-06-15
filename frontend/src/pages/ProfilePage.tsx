import { sendPasswordResetEmail, updateProfile as updateFirebaseProfile } from "firebase/auth";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import TopNav from "../components/TopNav";
import { api } from "../lib/api";
import { auth } from "../lib/firebase";
import { useAuthStore } from "../store/useAuthStore";
import type { MeResponse, Note, ProfileStats } from "../types";

function StatCard({
  label,
  value,
  caption,
}: {
  label: string;
  value: string | number;
  caption: string;
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <p className="text-xs uppercase tracking-[0.24em] text-blue-200">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-white">{value}</p>
      <p className="mt-2 text-sm text-gray-400">{caption}</p>
    </div>
  );
}

export default function ProfilePage() {
  const { user, setUser } = useAuthStore();
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [profilePictureUrl, setProfilePictureUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadProfile = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getProfile();
      setProfile(data.profile);
      setStats(data.stats);
      setNotes(data.notes);
      setDisplayName(data.profile.display_name);
      setUsername(data.profile.username);
      setProfilePictureUrl(data.profile.profile_picture_url);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await api.updateProfile({
        display_name: displayName,
        username,
        profile_picture_url: profilePictureUrl,
      });
      setProfile(response.profile);
      setDisplayName(response.profile.display_name);
      setUsername(response.profile.username);
      setProfilePictureUrl(response.profile.profile_picture_url);

      if (auth.currentUser) {
        await updateFirebaseProfile(auth.currentUser, {
          displayName: response.profile.display_name,
          photoURL: response.profile.profile_picture_url || null,
        });
        const token = await auth.currentUser.getIdToken();
        setUser(auth.currentUser, token);
      }

      setMessage("Profile updated.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadPicture = async (file: File | null) => {
    if (!file) {
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const uploadedUrl = await api.uploadProfilePicture(file);
      setProfilePictureUrl(uploadedUrl);
      setProfile((current) => (current ? { ...current, profile_picture_url: uploadedUrl } : current));

      if (auth.currentUser) {
        await updateFirebaseProfile(auth.currentUser, {
          photoURL: uploadedUrl,
        });
        const token = await auth.currentUser.getIdToken();
        setUser(auth.currentUser, token);
      }

      setMessage("Profile picture uploaded. Save to keep everything in sync.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload profile picture.");
    } finally {
      setUploading(false);
    }
  };

  const handleResetPassword = async () => {
    const email = profile?.email || user?.email;
    if (!email) {
      setError("No email address is available for this account.");
      return;
    }

    setError("");
    setMessage("");

    try {
      await sendPasswordResetEmail(auth, email);
      setMessage(`Password reset email sent to ${email}.`);
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Unable to send a password reset email for this account.",
      );
    }
  };

  const handleDeleteNote = async (noteId: number) => {
    const targetNote = notes.find((note) => note.id === noteId);
    if (!targetNote || !window.confirm(`Delete "${targetNote.title}"? This cannot be undone.`)) {
      return;
    }

    setError("");
    setMessage("");

    try {
      await api.deleteNote(noteId);
      await loadProfile();
      setMessage("Note deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete that note.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 text-white">
        <TopNav />
        <div className="mx-auto max-w-6xl px-6 py-10">Loading profile...</div>
      </div>
    );
  }

  if (!profile || !stats) {
    return (
      <div className="min-h-screen bg-gray-950 text-white">
        <TopNav />
        <div className="mx-auto max-w-6xl px-6 py-10 text-red-300">
          {error || "Profile unavailable."}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.18),_transparent_30%),_#030712] text-white">
      <TopNav />

      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="grid gap-8 rounded-[2rem] border border-white/10 bg-white/[0.04] p-8 shadow-2xl shadow-slate-950/30 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="rounded-[2rem] border border-white/10 bg-slate-950/60 p-6">
            <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Profile</p>
            <div className="mt-5 flex flex-col items-center text-center">
              {profilePictureUrl ? (
                <img
                  src={profilePictureUrl}
                  alt={displayName}
                  className="h-32 w-32 rounded-[2rem] object-cover ring-4 ring-white/10"
                />
              ) : (
                <div className="flex h-32 w-32 items-center justify-center rounded-[2rem] bg-blue-500/15 text-4xl font-semibold text-blue-100 ring-4 ring-white/10">
                  {(displayName || profile.email).slice(0, 1).toUpperCase()}
                </div>
              )}
              <p className="mt-5 text-2xl font-semibold text-white">{displayName}</p>
              <p className="mt-1 text-sm text-gray-400">@{username}</p>
              <p className="mt-2 text-sm text-gray-400">{profile.email}</p>
              <p className="mt-4 rounded-full border border-white/10 px-3 py-2 text-xs uppercase tracking-[0.2em] text-gray-300">
                Joined {new Date(profile.created_at).toLocaleDateString()}
              </p>
            </div>

            <label className="mt-6 block rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-4 text-sm text-gray-300 transition hover:border-blue-400/40">
              <span className="block font-medium text-white">
                {uploading ? "Uploading picture..." : "Upload profile picture"}
              </span>
              <span className="mt-2 block text-xs text-gray-400">
                Choose a square photo for the cleanest result.
              </span>
              <input
                type="file"
                accept="image/*"
                className="mt-4 w-full text-xs text-gray-300 file:mr-3 file:rounded-full file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-white"
                onChange={(event) => void handleUploadPicture(event.target.files?.[0] ?? null)}
              />
            </label>

            <button
              type="button"
              onClick={() => void handleResetPassword()}
              className="mt-6 w-full rounded-2xl border border-white/10 px-4 py-3 text-sm text-gray-200 transition hover:border-blue-400 hover:text-white"
            >
              Send Password Reset Email
            </button>
          </div>

          <div className="space-y-8">
            <div className="rounded-[2rem] border border-white/10 bg-slate-950/50 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Account Settings</p>
                  <h1 className="mt-3 text-3xl font-semibold">Personalize your profile</h1>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="rounded-full bg-blue-600 px-5 py-3 text-sm text-white disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm text-gray-300">Display name</span>
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none focus:border-blue-400"
                    placeholder="How your name appears across StudyNest"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm text-gray-300">Username</span>
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none focus:border-blue-400"
                    placeholder="student_handle"
                  />
                </label>
              </div>

              {(message || error) && (
                <div
                  className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
                    error ? "bg-red-500/10 text-red-200" : "bg-emerald-500/10 text-emerald-200"
                  }`}
                >
                  {error || message}
                </div>
              )}
            </div>

            <section>
              <div className="mb-4">
                <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Your Numbers</p>
                <h2 className="mt-2 text-2xl font-semibold">Current contribution stats</h2>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <StatCard label="Notes" value={stats.notes_uploaded} caption="Uploads currently on your profile." />
                <StatCard label="Likes" value={stats.likes_received} caption="Total likes received across your notes." />
                <StatCard label="Net Score" value={stats.net_score} caption="Likes minus dislikes on your uploads." />
                <StatCard label="Verified" value={stats.teacher_verified_notes} caption="Teacher-verified notes you’ve uploaded." />
                <StatCard label="Viewers" value={stats.unique_viewers} caption="Unique students who have opened your notes." />
                <StatCard label="Copilot" value={stats.copilot_queries} caption="ReaderCopilot queries you’ve made." />
              </div>
            </section>

            <section className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
              <div className="rounded-[2rem] border border-white/10 bg-slate-950/50 p-6">
                <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Best Performing Note</p>
                {stats.most_liked_note ? (
                  <div className="mt-4">
                    <Link
                      to={`/notes/${stats.most_liked_note.id}`}
                      className="text-2xl font-semibold text-white transition hover:text-blue-300"
                    >
                      {stats.most_liked_note.title}
                    </Link>
                    <div className="mt-3 flex flex-wrap gap-3 text-sm text-gray-400">
                      <span>{stats.most_liked_note.like_count} likes</span>
                      <span>{stats.most_liked_note.dislike_count} dislikes</span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-gray-400">Upload notes to start building your profile stats.</p>
                )}
              </div>

              <div className="rounded-[2rem] border border-white/10 bg-slate-950/50 p-6">
                <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Recent Copilot Activity</p>
                <div className="mt-4 space-y-3">
                  {stats.recent_copilot_activity.length > 0 ? (
                    stats.recent_copilot_activity.map((activity) => (
                      <div key={`${activity.queried_at}-${activity.chapter_title}`} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                        <p className="text-sm font-medium text-white">
                          {activity.chapter_title || "General reading question"}
                        </p>
                        <p className="mt-1 text-sm text-gray-400">
                          {activity.subject_name || "Unknown subject"} ·{" "}
                          {new Date(activity.queried_at).toLocaleString()}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-gray-400">No ReaderCopilot activity logged yet.</p>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-[2rem] border border-white/10 bg-slate-950/50 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Your Notes</p>
                  <h2 className="mt-2 text-2xl font-semibold">Manage your uploads</h2>
                </div>
                <Link to="/upload" className="rounded-full bg-blue-600 px-4 py-2 text-sm text-white">
                  Upload Another Note
                </Link>
              </div>

              <div className="mt-6 space-y-4">
                {notes.length > 0 ? (
                  notes.map((note) => (
                    <div
                      key={note.id}
                      className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:flex-row md:items-start md:justify-between"
                    >
                      <div className="min-w-0">
                        <Link to={`/notes/${note.id}`} className="text-xl font-semibold text-white transition hover:text-blue-300">
                          {note.title}
                        </Link>
                        <p className="mt-2 text-sm text-gray-400">
                          Class {note.class_level} · {note.subject_name} · {note.chapter_title}
                        </p>
                        <p className="mt-3 text-sm text-gray-300">
                          {note.description || "No description provided."}
                        </p>
                        <div className="mt-4 flex flex-wrap gap-3 text-xs text-gray-400">
                          <span>{note.like_count} likes</span>
                          <span>{note.dislike_count} dislikes</span>
                          <span>{new Date(note.created_at).toLocaleDateString()}</span>
                          {note.is_teacher_verified && (
                            <span className="rounded-full bg-emerald-900/40 px-2 py-1 text-emerald-300">
                              Teacher verified
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 gap-3">
                        <Link
                          to={`/notes/${note.id}`}
                          className="rounded-full border border-white/10 px-4 py-2 text-sm text-gray-200 transition hover:border-blue-400 hover:text-white"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(note.id)}
                          className="rounded-full border border-red-400/30 px-4 py-2 text-sm text-red-200 transition hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-3xl border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm text-gray-400">
                    You haven’t uploaded any notes yet.
                  </div>
                )}
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  );
}
