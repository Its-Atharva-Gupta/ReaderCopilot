import type { LeaderboardData } from "../types";

export default function Leaderboard({ data }: { data: LeaderboardData }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
        <h2 className="text-lg font-semibold text-white">Most Teacher-Verified Contributors</h2>
        <div className="mt-4 space-y-3">
          {data.top_uploaders.map((entry, index) => (
            <div key={`${entry.display_name}-${index}`} className="flex items-center justify-between">
              <span className="text-sm text-gray-200">{entry.display_name}</span>
              <span className="text-sm text-gray-400">
                {entry.verified_count ?? 0} verified · {entry.note_count ?? 0} total
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-800 bg-gray-900 p-5">
        <h2 className="text-lg font-semibold text-white">Most Liked Authors</h2>
        <div className="mt-4 space-y-3">
          {data.top_liked.map((entry, index) => (
            <div key={`${entry.display_name}-${index}`} className="flex items-center justify-between">
              <span className="text-sm text-gray-200">{entry.display_name}</span>
              <span className="text-sm text-gray-400">{entry.total_likes ?? 0} likes</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
