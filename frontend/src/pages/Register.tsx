import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../lib/api";
import { auth } from "../lib/firebase";
import { useAuthStore } from "../store/useAuthStore";

export default function Register() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { setRegistered } = useAuthStore();

  const handleSubmit = async () => {
    if (!code.trim()) {
      setError("Invite code is required.");
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      setError("You need to sign in again before joining.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const id_token = await user.getIdToken();
      const response = await api.register(id_token, code.toUpperCase());
      if (response.error) {
        setError(response.error);
        return;
      }

      setRegistered(true);
      navigate("/");
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Unable to complete registration right now.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950">
      <div className="w-80 space-y-4 rounded-xl bg-gray-900 p-8">
        <h2 className="text-lg font-bold text-white">Enter Invite Code</h2>
        <p className="text-sm text-gray-400">
          This platform is for your school only. Enter the invite code you received.
        </p>
        <input
          className="w-full rounded border border-gray-600 bg-gray-800 px-3 py-2 text-white"
          placeholder="INVITE CODE"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
        />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          onClick={() => void handleSubmit()}
          disabled={submitting}
          className="w-full rounded bg-blue-600 py-2 text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {submitting ? "Joining..." : "Join"}
        </button>
      </div>
    </div>
  );
}
