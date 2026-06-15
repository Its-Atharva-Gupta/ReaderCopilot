import { signInWithPopup } from "firebase/auth";
import { useNavigate } from "react-router-dom";

import { auth, googleProvider } from "../lib/firebase";

export default function Login() {
  const navigate = useNavigate();

  const handleGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      navigate("/register");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to sign in.";
      alert(message);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07111f] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.12),_transparent_22%),radial-gradient(circle_at_75%_20%,_rgba(14,165,233,0.16),_transparent_18%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.16),_transparent_24%)]" />
      <div className="absolute inset-y-0 left-[-10%] w-[42rem] rounded-full bg-[radial-gradient(circle,_rgba(251,191,36,0.12),_transparent_58%)] blur-3xl" />
      <div className="absolute right-[-8rem] top-20 h-64 w-64 rounded-[3rem] border border-white/10 bg-white/5 backdrop-blur-xl" />
      <div className="absolute bottom-16 right-[18%] h-40 w-40 rounded-full border border-cyan-200/10 bg-cyan-300/10 blur-2xl" />

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col justify-center px-6 py-10 lg:px-10">
        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="max-w-3xl">
            <p className="inline-flex rounded-full border border-amber-200/20 bg-amber-100/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-amber-200">
              Invite-only campus workspace
            </p>
            <h1 className="mt-6 max-w-4xl text-5xl font-semibold leading-[1.02] text-white md:text-6xl">
              The place where class notes stop getting lost in chat and start feeling alive.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
              StudyNest brings together handwritten notes, textbooks, peer discussion,
              verified explanations, and an AI study copilot built around what students
              are actually reading.
            </p>

            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-200">Verified Notes</p>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  Find teacher-checked pages faster instead of guessing which uploads to trust.
                </p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-200">Reader Copilot</p>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  Ask questions directly against notes and books with page-aware context.
                </p>
              </div>
              <div className="rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
                <p className="text-xs uppercase tracking-[0.24em] text-cyan-200">School Graph</p>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  Organize material by class, subject, and chapter so everyone stays aligned.
                </p>
              </div>
            </div>
          </section>

          <section className="mx-auto w-full max-w-md">
            <div className="rounded-[2rem] border border-white/10 bg-slate-950/70 p-7 shadow-[0_30px_90px_rgba(1,6,17,0.55)] backdrop-blur-2xl">
              <div className="rounded-[1.5rem] border border-white/10 bg-[linear-gradient(145deg,rgba(15,23,42,0.92),rgba(30,41,59,0.78))] p-7">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-cyan-200">
                      StudyNest
                    </p>
                    <h2 className="mt-3 text-4xl font-semibold text-white">Open your study space</h2>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-right">
                    <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Mode</p>
                    <p className="mt-1 text-sm text-white">School Only</p>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-7 text-slate-300">
                  Sign in with your Google account, then use your school invite code to enter the platform.
                </p>

                <button
                  onClick={() => void handleGoogle()}
                  className="mt-8 flex w-full items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#f59e0b,#2563eb)] px-6 py-4 text-base font-medium text-white shadow-lg shadow-blue-950/40 transition hover:scale-[1.01] hover:shadow-xl hover:shadow-blue-950/50"
                >
                  Sign in with Google
                </button>

                <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-slate-300">
                  <p className="font-medium text-white">What happens next?</p>
                  <p className="mt-2 leading-6">
                    After sign-in, you’ll enter your invite code once and unlock notes,
                    textbooks, dashboards, and discussion for your school workspace.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
