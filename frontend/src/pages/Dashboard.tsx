import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import TopNav from "../components/TopNav";
import { api } from "../lib/api";
import type { DashboardMonthlyPoint, DashboardStats } from "../types";

const monthOptions = [6, 12, 24] as const;
const pieColors = ["#22c55e", "#6b7280"];

function StatCard({
  label,
  value,
  subtitle,
}: {
  label: string;
  value: string | number;
  subtitle: string;
}) {
  return (
    <div className="rounded-xl bg-gray-800 p-4">
      <p className="text-xs uppercase tracking-wide text-gray-400">{label}</p>
      <p className="mt-3 text-3xl font-bold text-white">{value}</p>
      <p className="mt-2 text-sm text-gray-400">{subtitle}</p>
    </div>
  );
}

function Panel({
  id,
  title,
  subtitle,
  children,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-white/10 bg-gray-900/70 p-6"
    >
      <div className="mb-5">
        <h2 className="text-2xl font-semibold text-white">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-gray-400">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function TableShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="overflow-x-auto rounded-xl border border-white/10">{children}</div>;
}

function mergeSeries(
  series: Array<{ key: string; data: Array<{ month?: string; week?: string; value: number }> }>,
  labelKey: "month" | "week",
) {
  const map = new Map<string, Record<string, string | number>>();

  series.forEach(({ key, data }) => {
    data.forEach((point) => {
      const label = point[labelKey];
      if (!label) {
        return;
      }
      if (!map.has(label)) {
        map.set(label, { [labelKey]: label });
      }
      map.get(label)![key] = point.value;
    });
  });

  return Array.from(map.values()).map((row) => {
    series.forEach(({ key }) => {
      if (!(key in row)) {
        row[key] = 0;
      }
    });
    return row;
  });
}

export default function Dashboard() {
  const [months, setMonths] = useState<(typeof monthOptions)[number]>(6);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    void api
      .getDashboardStats(months)
      .then((data) => setStats(data))
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : "Unable to load dashboard."),
      )
      .finally(() => setLoading(false));
  }, [months]);

  const weeklyActivityData = useMemo(() => {
    if (!stats) {
      return [];
    }
    return mergeSeries(
      [
        { key: "views", data: stats.weekly_activity.views },
        { key: "notes", data: stats.weekly_activity.notes },
        { key: "comments", data: stats.weekly_activity.comments },
        { key: "copilot", data: stats.weekly_activity.copilot },
      ],
      "week",
    );
  }, [stats]);

  const uploaderVsLurker = useMemo(() => {
    if (!stats) {
      return [];
    }
    const uploaders = Math.max(stats.overview.total_users - stats.community.lurker_count, 0);
    return [
      { name: "Uploaders", value: uploaders },
      { name: "Lurkers", value: stats.community.lurker_count },
    ];
  }, [stats]);

  const dashboardSections = [
    { id: "overview", label: "Overview", caption: "Core platform totals" },
    { id: "growth", label: "Monthly Growth", caption: "Trend lines over time" },
    { id: "weekly-activity", label: "Weekly Activity", caption: "Exam-season spikes" },
    { id: "content", label: "Content", caption: "Coverage and verification" },
    { id: "engagement", label: "Engagement", caption: "Views, likes, comments" },
    { id: "community", label: "Community", caption: "Invites and uploader mix" },
    { id: "copilot", label: "ReaderCopilot", caption: "Help-seeking behavior" },
    { id: "retention", label: "Retention", caption: "Who comes back" },
    { id: "leaderboard", label: "Leaderboard", caption: "Top contributors" },
  ] as const;

  if (loading) {
    return <div className="min-h-screen bg-gray-950 text-white"><TopNav /><div className="mx-auto max-w-7xl px-6 py-10">Loading dashboard…</div></div>;
  }

  if (error || !stats) {
    return <div className="min-h-screen bg-gray-950 text-white"><TopNav /><div className="mx-auto max-w-7xl px-6 py-10 text-red-300">{error || "Dashboard unavailable."}</div></div>;
  }

  const monthlyCharts: Array<{
    title: string;
    data: DashboardMonthlyPoint[];
    yAxisLabel: string;
  }> = [
    { title: "Notes Uploaded", data: stats.monthly_growth.notes, yAxisLabel: "Notes" },
    { title: "New Users", data: stats.monthly_growth.users, yAxisLabel: "Users" },
    { title: "Likes Given", data: stats.monthly_growth.likes, yAxisLabel: "Likes" },
    { title: "Comments Posted", data: stats.monthly_growth.comments, yAxisLabel: "Comments" },
    { title: "Note Views", data: stats.monthly_growth.views, yAxisLabel: "Views" },
    { title: "Copilot Queries", data: stats.monthly_growth.copilot, yAxisLabel: "Queries" },
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <TopNav />
      <main className="mx-auto max-w-[90rem] px-6 py-10">
        <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-gray-900/70 p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-blue-300">Analytics Hub</p>
            <h1 className="mt-2 text-4xl font-semibold">StudyNest Dashboard</h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-400">
              Platform health, coverage, engagement, and copilot activity in one place.
            </p>
          </div>
          <div className="flex gap-2">
            {monthOptions.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setMonths(option)}
                className={`rounded-full px-4 py-2 text-sm ${
                  months === option
                    ? "bg-blue-600 text-white"
                    : "border border-white/10 text-gray-300"
                }`}
              >
                {option}M
              </button>
            ))}
          </div>
        </section>

        <div className="mt-8 grid gap-8 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="xl:sticky xl:top-24 xl:self-start">
            <div className="rounded-2xl border border-white/10 bg-gray-900/80 p-4 shadow-[0_24px_80px_rgba(15,23,42,0.35)] backdrop-blur">
              <div className="border-b border-white/10 pb-4">
                <p className="text-xs uppercase tracking-[0.28em] text-blue-300">Navigate</p>
                <h2 className="mt-2 text-xl font-semibold text-white">Dashboard Sections</h2>
                <p className="mt-2 text-sm text-gray-400">
                  Jump around the dense analytics instead of scrolling blindly.
                </p>
              </div>

              <nav className="mt-4 hidden xl:block">
                <div className="space-y-2">
                  {dashboardSections.map((section, index) => (
                    <a
                      key={section.id}
                      href={`#${section.id}`}
                      className="group flex rounded-xl border border-transparent px-3 py-3 transition hover:border-blue-400/30 hover:bg-blue-500/10"
                    >
                      <div className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-gray-950/80 text-sm font-semibold text-blue-200 transition group-hover:border-blue-400/40 group-hover:text-white">
                        {index + 1}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">{section.label}</p>
                        <p className="mt-1 text-xs text-gray-400">{section.caption}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </nav>

              <nav className="mt-4 xl:hidden">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {dashboardSections.map((section) => (
                    <a
                      key={section.id}
                      href={`#${section.id}`}
                      className="whitespace-nowrap rounded-full border border-white/10 bg-gray-950/80 px-3 py-2 text-sm text-gray-200 transition hover:border-blue-400/40 hover:text-white"
                    >
                      {section.label}
                    </a>
                  ))}
                </div>
              </nav>
            </div>
          </aside>

          <div className="space-y-8">
        <Panel id="overview" title="Overview Cards">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Total Notes" value={stats.overview.total_notes} subtitle={`+${stats.overview.new_notes_this_period} this period`} />
            <StatCard label="Total Users" value={stats.overview.total_users} subtitle={`+${stats.overview.new_users_this_period} this period`} />
            <StatCard label="Total Likes" value={stats.overview.total_likes} subtitle={`${stats.overview.like_ratio_pct}% positive`} />
            <StatCard label="Total Views" value={stats.overview.total_views} subtitle="across all notes" />
            <StatCard label="Copilot Queries" value={stats.overview.total_copilot_queries} subtitle="reader assistance requests" />
            <StatCard label="Teacher Verified" value={`${stats.overview.teacher_verified_pct}%`} subtitle="of all notes" />
            <StatCard label="Total Comments" value={stats.overview.total_comments} subtitle="discussion across notes" />
            <StatCard label="Total Dislikes" value={stats.overview.total_dislikes} subtitle="all negative votes" />
            <StatCard label="Like Ratio" value={`${stats.overview.like_ratio_pct}%`} subtitle="positive votes" />
            <StatCard label="New This Period" value={stats.overview.new_notes_this_period} subtitle="notes uploaded" />
          </div>
        </Panel>

        <Panel id="growth" title="Monthly Growth">
          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            {monthlyCharts.map((chart) => (
              <div key={chart.title} className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
                <h3 className="mb-4 text-lg font-medium">{chart.title}</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={chart.data}>
                    <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                    <XAxis dataKey="month" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" label={{ value: chart.yAxisLabel, angle: -90, position: "insideLeft", fill: "#94a3b8" }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          id="weekly-activity"
          title="Weekly Activity — Exam Season Detector"
          subtitle="Spikes indicate exam preparation periods"
        >
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={weeklyActivityData}>
              <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
              <XAxis dataKey="week" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="views" stroke="#3b82f6" strokeWidth={2} />
              <Line type="monotone" dataKey="notes" stroke="#22c55e" strokeWidth={2} />
              <Line type="monotone" dataKey="comments" stroke="#f59e0b" strokeWidth={2} />
              <Line type="monotone" dataKey="copilot" stroke="#a855f7" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel id="content" title="Content Breakdown">
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
              <h3 className="mb-4 text-lg font-medium">Notes by Class Level</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats.content.by_class}>
                  <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                  <XAxis dataKey="class_level" stroke="#94a3b8" />
                  <YAxis stroke="#94a3b8" />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
              <h3 className="mb-4 text-lg font-medium">Verified Chapter Completion by Subject</h3>
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={stats.content.by_subject} layout="vertical">
                  <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                  <XAxis type="number" stroke="#94a3b8" />
                  <YAxis type="category" dataKey="subject" width={110} stroke="#94a3b8" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total_chapters" fill="#3b82f6" name="Total chapters" />
                  <Bar
                    dataKey="verified_chapters"
                    fill="#22c55e"
                    name="Chapters with verified notes"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <div>
              <h3 className="mb-4 text-lg font-medium">Chapter Coverage</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr>
                      <th className="px-4 py-3">Class</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Chapter</th>
                      <th className="px-4 py-3">Notes Count</th>
                      <th className="px-4 py-3">Verified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.content.chapter_coverage.map((row) => (
                      <tr key={`${row.class_level}-${row.subject_name}-${row.number}`} className="border-t border-white/10">
                        <td className="px-4 py-3">{row.class_level}</td>
                        <td className="px-4 py-3">{row.subject_name}</td>
                        <td className="px-4 py-3">Chapter {row.number}: {row.title}</td>
                        <td className={`px-4 py-3 font-semibold ${row.note_count === 0 ? "text-red-400" : row.note_count <= 2 ? "text-yellow-400" : "text-green-400"}`}>
                          {row.note_count}
                        </td>
                        <td className={`px-4 py-3 font-semibold ${row.has_verified_note ? "text-emerald-300" : "text-gray-500"}`}>
                          {row.has_verified_note ? `${row.verified_note_count} verified` : "Not done"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
              <p className="mt-3 text-sm text-gray-400">
                Library Gaps: {stats.content.uncovered_chapters.length} chapters have no notes yet
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
              <h3 className="mb-4 text-lg font-medium">Subject Completion Snapshot</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Verified chapters</th>
                      <th className="px-4 py-3">Completion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.content.by_subject.map((row) => (
                      <tr key={`${row.class_level}-${row.subject}`} className="border-t border-white/10">
                        <td className="px-4 py-3">
                          Class {row.class_level} · {row.subject}
                        </td>
                        <td className="px-4 py-3">
                          {row.verified_chapters}/{row.total_chapters}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-300">
                          {row.verified_chapter_completion_pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>
          </div>
        </Panel>

        <Panel id="engagement" title="Engagement">
          <div className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
            <h3 className="mb-4 text-lg font-medium">Monthly Active Users</h3>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={stats.engagement.mau_per_month}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                <XAxis dataKey="month" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <StatCard label="Avg Likes per Note" value={stats.engagement.avg_likes_per_note} subtitle="all-time average" />
            <StatCard label="Avg Views per Note" value={stats.engagement.avg_views_per_note} subtitle="all-time average" />
            <StatCard label="View→Like Conversion" value={`${stats.engagement.view_to_like_conversion}%`} subtitle="likes per viewed note" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <div>
              <h3 className="mb-4 text-lg font-medium">Most Viewed Notes</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr><th className="px-4 py-3">Title</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Views</th><th className="px-4 py-3">Likes</th></tr>
                  </thead>
                  <tbody>
                    {stats.engagement.most_viewed_notes.map((row) => (
                      <tr key={row.id} className="border-t border-white/10">
                        <td className="px-4 py-3">{row.title}</td>
                        <td className="px-4 py-3">{row.subject}</td>
                        <td className="px-4 py-3">{row.view_count}</td>
                        <td className="px-4 py-3">{row.like_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>

            <div>
              <h3 className="mb-4 text-lg font-medium">Most Liked Notes</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr><th className="px-4 py-3">Title</th><th className="px-4 py-3">Uploader</th><th className="px-4 py-3">Likes</th><th className="px-4 py-3">Dislikes</th><th className="px-4 py-3">✓</th></tr>
                  </thead>
                  <tbody>
                    {stats.engagement.most_liked_notes.map((row) => (
                      <tr key={row.id} className="border-t border-white/10">
                        <td className="px-4 py-3">{row.title}</td>
                        <td className="px-4 py-3">{row.uploader_name}</td>
                        <td className="px-4 py-3">{row.like_count}</td>
                        <td className="px-4 py-3">{row.dislike_count}</td>
                        <td className="px-4 py-3">{row.is_teacher_verified ? "✓" : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_0.7fr]">
            <div>
              <h3 className="mb-4 text-lg font-medium">Most Commented Chapters</h3>
              <p className="mb-3 text-sm text-gray-400">High comment count = students struggling here</p>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr><th className="px-4 py-3">Chapter</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Comments</th></tr>
                  </thead>
                  <tbody>
                    {stats.engagement.most_commented_chapters.map((row) => (
                      <tr key={`${row.subject_name}-${row.number}`} className="border-t border-white/10">
                        <td className="px-4 py-3">Chapter {row.number}: {row.title}</td>
                        <td className="px-4 py-3">{row.subject_name}</td>
                        <td className="px-4 py-3">{row.class_level}</td>
                        <td className="px-4 py-3">{row.comment_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>
            <div className="grid gap-4">
              <StatCard label="Comment Reply Rate" value={`${stats.engagement.comment_reply_rate_pct}%`} subtitle="top-level comments with replies" />
              <StatCard label="Avg Comment Length" value={stats.engagement.avg_comment_length} subtitle="characters per comment" />
            </div>
          </div>
        </Panel>

        <Panel id="community" title="Community Health">
          <div className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
            <h3 className="mb-4 text-lg font-medium">Signups per Month</h3>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={stats.community.signups_per_month}>
                <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                <XAxis dataKey="month" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Invite Usage" value={`${stats.community.used_invites} / ${stats.community.total_invites}`} subtitle={`${stats.community.invite_usage_pct}% used`} />
            <StatCard label="Lurker Rate" value={`${stats.community.lurker_pct}%`} subtitle="users never uploaded" />
            <StatCard label="Lurkers" value={stats.community.lurker_count} subtitle="accounts with zero uploads" />
            <StatCard label="Uploader Retention" value={`${stats.community.uploader_retention_pct}%`} subtitle="uploaded in both halves" />
          </div>

          <div className="mt-6 rounded-xl border border-white/10 bg-gray-950/50 p-4">
            <h3 className="mb-4 text-lg font-medium">Uploader vs Lurker</h3>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={uploaderVsLurker} dataKey="value" nameKey="name" outerRadius={90} label>
                  {uploaderVsLurker.map((_, index) => (
                    <Cell key={index} fill={pieColors[index % pieColors.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel id="copilot" title="ReaderCopilot">
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Total Queries" value={stats.copilot.total_queries} subtitle="all recorded copilot sends" />
            <StatCard label="Avg Queries per User" value={stats.copilot.avg_queries_per_user} subtitle="across all users" />
            <StatCard label="Adoption Rate" value={`${stats.copilot.copilot_adoption_pct}%`} subtitle="users who ever used it" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-gray-950/50 p-4">
              <h3 className="mb-4 text-lg font-medium">Where students need the most help</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stats.copilot.most_queried_subjects} layout="vertical">
                  <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                  <XAxis type="number" stroke="#94a3b8" />
                  <YAxis type="category" dataKey="subject_name" width={110} stroke="#94a3b8" />
                  <Tooltip />
                  <Bar dataKey="query_count" fill="#a855f7" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div>
              <h3 className="mb-4 text-lg font-medium">Most Queried Chapters</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr><th className="px-4 py-3">Chapter</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Queries</th></tr>
                  </thead>
                  <tbody>
                    {stats.copilot.most_queried_chapters.map((row, index) => (
                      <tr key={`${row.subject_name}-${row.chapter_number}-${index}`} className="border-t border-white/10">
                        <td className="px-4 py-3">Chapter {row.chapter_number}: {row.chapter_title}</td>
                        <td className="px-4 py-3">{row.subject_name}</td>
                        <td className="px-4 py-3">{row.class_level}</td>
                        <td className="px-4 py-3">{row.query_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>
          </div>
        </Panel>

        <Panel id="retention" title="Monthly Retention — Did they come back?">
          <ResponsiveContainer width="100%" height={320}>
            <ComposedChart data={stats.retention}>
              <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
              <XAxis dataKey="month" stroke="#94a3b8" />
              <YAxis yAxisId="left" stroke="#94a3b8" />
              <YAxis yAxisId="right" orientation="right" stroke="#fb923c" />
              <Tooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="cohort_size" fill="#6b7280" />
              <Bar yAxisId="left" dataKey="retained" fill="#3b82f6" />
              <Line yAxisId="right" type="monotone" dataKey="retention_pct" stroke="#fb923c" strokeWidth={2} />
            </ComposedChart>
          </ResponsiveContainer>
        </Panel>

        <Panel id="leaderboard" title="All-Time Leaderboard">
          <div className="grid gap-6 xl:grid-cols-2">
            <div>
              <h3 className="mb-4 text-lg font-medium">Top Uploaders</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr><th className="px-4 py-3">Rank</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Verified Notes</th><th className="px-4 py-3">Total Notes</th><th className="px-4 py-3">Likes</th></tr>
                  </thead>
                  <tbody>
                    {stats.leaderboard.top_uploaders.map((row, index) => (
                      <tr key={`${row.display_name}-${index}`} className="border-t border-white/10">
                        <td className="px-4 py-3">{index + 1}</td>
                        <td className="px-4 py-3">{row.display_name}</td>
                        <td className="px-4 py-3">{row.verified_count}</td>
                        <td className="px-4 py-3">{row.note_count}</td>
                        <td className="px-4 py-3">{row.total_likes ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>
            <div>
              <h3 className="mb-4 text-lg font-medium">Top by Likes</h3>
              <TableShell>
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-950/80 text-left text-gray-400">
                    <tr><th className="px-4 py-3">Rank</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Total Likes</th><th className="px-4 py-3">Notes</th></tr>
                  </thead>
                  <tbody>
                    {stats.leaderboard.top_by_likes.map((row, index) => (
                      <tr key={`${row.display_name}-${index}`} className="border-t border-white/10">
                        <td className="px-4 py-3">{index + 1}</td>
                        <td className="px-4 py-3">{row.display_name}</td>
                        <td className="px-4 py-3">{row.total_likes}</td>
                        <td className="px-4 py-3">{row.note_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            </div>
          </div>
        </Panel>
          </div>
        </div>
      </main>
    </div>
  );
}
