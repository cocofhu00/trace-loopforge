#!/usr/bin/env node
// Weekly report for the last 7 full Beijing days.
// Usage: node scripts/report.mjs            print markdown
//        node scripts/report.mjs --publish  open an issue and record it in data/reports.json
import { createClient } from './lib/github.mjs';
import { openIssue, pagesUrl } from './lib/issues.mjs';
import { readJson, token, writeJson } from './lib/store.mjs';

const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const signed = (n) => (n == null ? '—' : `${n >= 0 ? '+' : ''}${fmt(n)}`);
const pct = (n) => (n == null ? '—' : `${Math.round(n * 100)}%`);
const hours = (h) => (h == null ? '—' : h < 48 ? `${h} 小时` : `${Math.round((h / 24) * 10) / 10} 天`);

function windowSum(arr, end, n) {
  const slice = arr.slice(Math.max(0, end - n + 1), end + 1);
  if (!slice.length || slice.some((v) => v == null)) return null;
  return slice.reduce((a, b) => a + b, 0);
}

function trend(cur, prev) {
  if (cur == null || prev == null) return '';
  if (prev === 0) return cur > 0 ? '（上周 0）' : '';
  const change = Math.round((cur / prev - 1) * 100);
  return `（环比 ${change >= 0 ? '↑' : '↓'}${Math.abs(change)}%）`;
}

function isoWeek(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d - firstThursday) / 86400e3 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function buildReport(summary, snapshots) {
  const s = summary.series;
  const end = s.days.length - 2;
  const from = s.days[Math.max(0, end - 6)];
  const to = s.days[end];
  // Scheduled runs (Monday) cover a full ISO week; manual runs on other days get a date-range label.
  const isFullWeek = new Date(`${to}T00:00:00Z`).getUTCDay() === 0;
  const week = isFullWeek ? isoWeek(to) : `${from.slice(5)} ~ ${to.slice(5)}`;
  const metric = (key) => [windowSum(s[key], end, 7), windowSum(s[key], end - 7, 7)];

  const snapAt = (date) => [...snapshots].reverse().find((r) => r.date <= date);
  const snapEnd = snapAt(to);
  const snapStart = snapAt(s.days[Math.max(0, end - 7)]);
  let [stars, starsPrev] = metric('stars');
  if (stars == null && snapEnd && snapStart && snapEnd !== snapStart) stars = snapEnd.stars - snapStart.stars;
  const [forks, forksPrev] = metric('forks');
  const [issuesOpened, issuesOpenedPrev] = metric('issuesOpened');
  const [issuesClosed, issuesClosedPrev] = metric('issuesClosed');
  const [prsOpened, prsOpenedPrev] = metric('prsOpened');
  const [prsMerged, prsMergedPrev] = metric('prsMerged');
  const [commits, commitsPrev] = metric('commits');
  const [captured] = metric('captured');
  const [lowSignal] = metric('lowSignal');

  const newContributors = summary.code.newContributors.filter((c) => c.firstAt.slice(0, 10) >= from && c.firstAt.slice(0, 10) <= to);
  const weekAlerts = summary.alerts.filter((a) => a.date >= from && a.date <= to);
  const k = summary.kpis;
  const site = pagesUrl();
  const trackingDay = summary.tracking.since.slice(0, 10);

  const lines = [
    isFullWeek ? `## LoopForge 周报 ${week}（${from} ~ ${to}）` : `## LoopForge 周报（${from} ~ ${to}）`,
    '',
    `> 当前 **${fmt(k.stars.value)}** Star · **${fmt(k.forks.value)}** Fork · **${fmt(k.contributors.value)}** 位贡献者 · 未关闭 Issue **${fmt(k.openIssues.value)}** / PR **${fmt(k.openPrs.value)}**`,
    '',
    '### 增长',
    '',
    '| 指标 | 本周 | 上周 |',
    '|---|---:|---:|',
    `| 新增 Star | ${stars == null ? `跟踪中（自 ${trackingDay} 起记录）` : `${signed(stars)} ${trend(stars, starsPrev)}`} | ${signed(starsPrev)} |`,
    `| 新增 Fork | ${signed(forks)} ${trend(forks, forksPrev)} | ${signed(forksPrev)} |`,
    `| 新建 Issue | ${fmt(issuesOpened)} ${trend(issuesOpened, issuesOpenedPrev)} | ${fmt(issuesOpenedPrev)} |`,
    `| 关闭 Issue | ${fmt(issuesClosed)} ${trend(issuesClosed, issuesClosedPrev)} | ${fmt(issuesClosedPrev)} |`,
    `| 新建 PR | ${fmt(prsOpened)} ${trend(prsOpened, prsOpenedPrev)} | ${fmt(prsOpenedPrev)} |`,
    `| 合并 PR | ${fmt(prsMerged)} ${trend(prsMerged, prsMergedPrev)} | ${fmt(prsMergedPrev)} |`,
    `| Commit（${summary.repo.defaultBranch}） | ${fmt(commits)} ${trend(commits, commitsPrev)} | ${fmt(commitsPrev)} |`,
    '',
    '### 社区健康',
    '',
    `- Issue 首次响应中位数 **${hours(summary.issues.firstResponseMedianH)}**，P90 ${hours(summary.issues.firstResponseP90H)}；仍有 ${fmt(summary.issues.openNoResponse)} 个未关闭 Issue 无人回复`,
    `- PR 合并率 **${pct(summary.prs.mergeRate)}**，合并耗时中位数 ${hours(summary.prs.mergeMedianH)}，外部贡献 PR 占比 ${pct(summary.prs.externalShare)}`,
    `- Star 用户可信度 **${summary.audiences.stargazers.trustScore ?? '—'}**${captured ? `（本周捕获 ${fmt(captured)} 个新 Star，其中低活跃账号 ${fmt(lowSignal)} 个）` : ''}`,
    '',
  ];
  if (newContributors.length) {
    lines.push('### 新贡献者', '', newContributors.map((c) => (c.login ? `@${c.login}` : c.name)).join('、'), '');
  }
  if (weekAlerts.length) {
    lines.push('### 本周告警', '', ...weekAlerts.map((a) => `- **${a.title}** — ${a.detail}`), '');
  }
  if (site) lines.push(`完整看板：${site}`, '');
  lines.push('<sub>由 trace-loopforge 自动生成 · 时间均为北京时间</sub>');

  return { week, from, to, title: `LoopForge 周报 ${week}：${stars == null ? '' : `Star ${signed(stars)}，`}Fork ${signed(forks)}，PR 合并 ${fmt(prsMerged)}，Commit ${fmt(commits)}`, body: lines.join('\n'), stats: { stars, forks, prsMerged, commits } };
}

async function main() {
  const summary = await readJson('summary.json', null);
  if (!summary) throw new Error('缺少 data/summary.json，请先运行 fetch.mjs');
  const report = buildReport(summary, await readJson('snapshots.json', []));
  if (!process.argv.includes('--publish')) {
    console.log(`# ${report.title}\n\n${report.body}`);
    return;
  }
  const reports = await readJson('reports.json', []);
  if (reports.some((r) => r.from === report.from && r.to === report.to)) {
    console.log(`${report.from} ~ ${report.to} 周报已发布过，跳过`);
    return;
  }
  const url = await openIssue(createClient(token()), { title: report.title, body: report.body, label: 'weekly-report' });
  reports.unshift({ week: report.week, from: report.from, to: report.to, title: report.title, url, stats: report.stats });
  await writeJson('reports.json', reports, { pretty: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
