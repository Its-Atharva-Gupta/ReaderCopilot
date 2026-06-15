import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import Leaderboard from "../components/Leaderboard";
import TopNav from "../components/TopNav";
import { api } from "../lib/api";
import type { LeaderboardData } from "../types";

export default function LeaderboardPage() {
  const [data, setData] = useState<LeaderboardData | null>(null);

  useEffect(() => {
    void api.getLeaderboard().then((response: LeaderboardData) => setData(response));
  }, []);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.16),_transparent_32%),_#030712] text-white">
      <TopNav />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-col gap-4 rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 shadow-2xl shadow-blue-950/20 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Leaderboard</h1>
            <p className="mt-2 text-sm text-gray-400">
              See the most active uploaders and the most liked note authors.
            </p>
          </div>
          <Link
            to="/feed"
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-gray-200"
          >
            Open notes feed
          </Link>
        </div>

        <div className="mt-8">
          {data ? <Leaderboard data={data} /> : <p className="text-sm text-gray-400">Loading leaderboard...</p>}
        </div>
      </main>
    </div>
  );
}
