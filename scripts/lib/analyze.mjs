import { isChinaRegion, isUniversity, normalizeCompany, normalizeLocation } from './normalize.mjs';

// All day buckets use Beijing time, matching the target project's main audience.
const TZ_OFFSET = 8 * 3600e3;
const DAY = 86400e3;
const HOUR = 3600e3;
const MAINTAINER = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

export const dayKey = (iso) => new Date(Date.parse(iso) + TZ_OFFSET).toISOString().slice(0, 10);
const local = (iso) => new Date(Date.parse(iso) + TZ_OFFSET);
const isBot = (actor) => Boolean(actor) && (actor.__typename === 'Bot' || /\[bot\]$|-bot$|^bot-|^github-actions$/i.test(actor.login ?? ''));
const round = (n, d = 1) => (n == null || Number.isNaN(n) ? null : Math.round(n * 10 ** d) / 10 ** d);
const sum = (arr) => arr.reduce((a, b) => a + (b ?? 0), 0);
const avatar = (id) => `https://avatars.githubusercontent.com/u/${id}?s=96`;

function dayRange(start, end) {
  const out = [];
  for (let t = Date.parse(`${start}T00:00:00Z`), stop = Date.parse(`${end}T00:00:00Z`); t <= stop; t += DAY) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

function quantile(values, q) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (pos - lo);
}

const buckets = (values, defs) => defs.map(([label, test]) => ({ label, value: values.filter(test).length }));

function topCounts(entries, limit) {
  const map = new Map();
  for (const { key, label } of entries) {
    const cur = map.get(key) ?? { value: 0, labels: new Map() };
    cur.value += 1;
    cur.labels.set(label, (cur.labels.get(label) ?? 0) + 1);
    map.set(key, cur);
  }
  return [...map.values()]
    .map(({ value, labels }) => ({ label: [...labels].sort((a, b) => b[1] - a[1])[0][0], value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

function hourOfWeek(isoList) {
  const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const iso of isoList) {
    const d = local(iso);
    grid[(d.getUTCDay() + 6) % 7][d.getUTCHours()] += 1;
  }
  return grid;
}

function cumulative(daily) {
  let acc = 0;
  return daily.map((v) => (acc += v));
}

function firstResponseHours(item, extra = []) {
  const author = item.author?.login;
  const created = Date.parse(item.createdAt);
  let first = Infinity;
  for (const c of [...(item.comments?.nodes ?? []), ...extra]) {
    if (!c?.author || c.author.login === author || isBot(c.author)) continue;
    first = Math.min(first, Date.parse(c.submittedAt ?? c.createdAt));
  }
  return Number.isFinite(first) ? Math.max(0, (first - created) / HOUR) : null;
}

function ageBuckets(items, now) {
  const age = items.map((i) => (now - Date.parse(i.createdAt)) / DAY);
  return buckets(age, [
    ['< 7 天', (d) => d < 7],
    ['7–30 天', (d) => d >= 7 && d < 30],
    ['30–90 天', (d) => d >= 30 && d < 90],
    ['> 90 天', (d) => d >= 90],
  ]);
}

const isLowSignal = (p) => (p.ageDays < 30 && p.followers <= 1 && p.repos <= 1) || (p.followers === 0 && p.following === 0 && p.repos === 0);

// people: [{ at, createdAt, company, location, followers, following, repos, login, avatarUrl }]
function audience(people) {
  const rows = people.filter((p) => p.createdAt).map((p) => {
    const ageDays = (Date.parse(p.at) - Date.parse(p.createdAt)) / DAY;
    const row = { ...p, ageDays, company: normalizeCompany(p.company), region: normalizeLocation(p.location) };
    row.lowSignal = isLowSignal(row);
    return row;
  });
  const withCompany = rows.filter((r) => r.company);
  const withRegion = rows.filter((r) => r.region);
  const years = new Map();
  for (const r of rows) years.set(r.createdAt.slice(0, 4), (years.get(r.createdAt.slice(0, 4)) ?? 0) + 1);
  const lowSignal = rows.filter((r) => r.lowSignal).length;
  return {
    total: rows.length,
    companyFilled: withCompany.length,
    regionFilled: withRegion.length,
    tencentCount: withCompany.filter((r) => r.company.key === 'Tencent').length,
    universityCount: withCompany.filter((r) => isUniversity(r.company.label)).length,
    chinaCount: withRegion.filter((r) => isChinaRegion(r.region)).length,
    companies: topCounts(withCompany.map((r) => r.company), 15),
    regions: topCounts(withRegion.map((r) => ({ key: r.region, label: r.region })), 12),
    accountAge: buckets(rows.map((r) => r.ageDays), [
      ['< 30 天', (d) => d < 30], ['1–12 月', (d) => d >= 30 && d < 365], ['1–3 年', (d) => d >= 365 && d < 1095],
      ['3–5 年', (d) => d >= 1095 && d < 1825], ['5–10 年', (d) => d >= 1825 && d < 3650], ['10 年+', (d) => d >= 3650],
    ]),
    followers: buckets(rows.map((r) => r.followers), [
      ['0', (n) => n === 0], ['1–9', (n) => n >= 1 && n < 10], ['10–99', (n) => n >= 10 && n < 100],
      ['100–999', (n) => n >= 100 && n < 1000], ['1000+', (n) => n >= 1000],
    ]),
    repos: buckets(rows.map((r) => r.repos), [
      ['0', (n) => n === 0], ['1–5', (n) => n >= 1 && n <= 5], ['6–20', (n) => n > 5 && n <= 20],
      ['21–50', (n) => n > 20 && n <= 50], ['50+', (n) => n > 50],
    ]),
    signupYears: [...years].sort((a, b) => a[0].localeCompare(b[0])).map(([label, value]) => ({ label, value })),
    lowSignal,
    trustScore: rows.length ? Math.round(100 * (1 - lowSignal / rows.length)) : null,
    medianFollowers: quantile(rows.map((r) => r.followers), 0.5),
    medianAccountYears: round(quantile(rows.map((r) => r.ageDays / 365), 0.5)),
    hourOfWeek: hourOfWeek(rows.map((r) => r.at)),
    influencers: rows.filter((r) => r.login).sort((a, b) => b.followers - a.followers).slice(0, 12)
      .map(({ login, avatarUrl, followers, company, at }) => ({ login, avatarUrl, followers, company: company?.label ?? null, at })),
    rows,
  };
}

function starTimeline(points, days, index) {
  // Last observed total per Beijing day, forward-filled once tracking starts.
  const totals = new Array(days.length).fill(null);
  for (const [t, stars] of points) {
    const i = index.get(dayKey(t));
    if (i !== undefined) totals[i] = stars;
  }
  const first = totals.findIndex((v) => v != null);
  if (first >= 0) for (let i = first + 1; i < totals.length; i++) totals[i] ??= totals[i - 1];
  const daily = totals.map((v, i) => (i > first && first >= 0 ? v - totals[i - 1] : null));
  return { totals, daily, firstIndex: first };
}

function valueAt(points, ms) {
  let found = null;
  for (const p of points) {
    if (Date.parse(p[0]) <= ms) found = p;
    else break;
  }
  return found;
}

function detectAlerts({ days, starsDaily, captured, lowSignal, openPrs }) {
  const alerts = [];
  for (let i = 0; i < days.length; i++) {
    const win = starsDaily.slice(Math.max(0, i - 28), i).filter((v) => v != null);
    if (starsDaily[i] != null && win.length >= 7) {
      const mean = sum(win) / win.length;
      const std = Math.sqrt(sum(win.map((v) => (v - mean) ** 2)) / win.length);
      const threshold = Math.max(mean + 3 * std, mean * 2.5, 30);
      if (starsDaily[i] > threshold) {
        alerts.push({
          id: `star-spike-${days[i]}`, date: days[i], level: 'info', type: 'star-spike',
          title: `Star 激增：${days[i]} 单日 +${starsDaily[i]}`,
          detail: `此前 ${win.length} 天日均 ${round(mean)}，当日为均值的 ${round(starsDaily[i] / Math.max(mean, 1))} 倍，可能有媒体或社区传播。`,
        });
      }
    }
    const ratio = captured[i] ? lowSignal[i] / captured[i] : 0;
    if (captured[i] >= 15 && ratio >= 0.35) {
      alerts.push({
        id: `low-signal-${days[i]}`, date: days[i], level: 'warning', type: 'low-signal',
        title: `疑似异常 Star：${days[i]} 低活跃账号占 ${Math.round(ratio * 100)}%`,
        detail: `当日捕获的 ${captured[i]} 个新 Star 中有 ${lowSignal[i]} 个来自注册不足 30 天或零活动的账号。`,
      });
    }
  }
  const last = openPrs.length - 1;
  if (last >= 7) {
    const before = openPrs[last - 7];
    const now = openPrs[last];
    if (now - before >= 20 && now >= before * 1.25) {
      alerts.push({
        id: `pr-backlog-${days[last]}`, date: days[last], level: 'warning', type: 'pr-backlog',
        title: `PR 积压增长：7 天内 ${before} → ${now}`,
        detail: `未关闭 PR 一周增长 ${Math.round((now / Math.max(before, 1) - 1) * 100)}%，建议安排集中评审。`,
      });
    }
  }
  return alerts.sort((a, b) => b.date.localeCompare(a.date) || a.type.localeCompare(b.type));
}

export function analyze({ raw, timeline, stargazerStore, collector }) {
  const nowIso = raw.fetchedAt;
  const now = Date.parse(nowIso);
  const repo = raw.repository;
  const days = dayRange(dayKey(repo.createdAt), dayKey(nowIso));
  const index = new Map(days.map((d, i) => [d, i]));
  const zeros = () => new Array(days.length).fill(0);
  const bump = (arr, iso, n = 1) => {
    const i = iso ? index.get(dayKey(iso)) : undefined;
    if (i !== undefined) arr[i] += n;
  };

  // ---- Stars (exact totals from polling) ----
  const points = [...timeline.points, [nowIso, repo.stargazerCount, repo.forkCount, repo.watchers.totalCount]]
    .sort((a, b) => a[0].localeCompare(b[0]));
  const stars = starTimeline(points, days, index);
  const trackingSince = collector?.trackingSince ?? points[0][0];
  const firstPoint = points[0];
  const trackedHours = (now - Date.parse(firstPoint[0])) / HOUR;
  const fullDays = stars.daily.slice(0, -1).filter((v) => v != null);
  const recent = fullDays.slice(-14);
  const capturedTimes = (stargazerStore?.records ?? []).map((r) => Date.parse(r.starredAt)).sort((a, b) => a - b);
  const eventSpanH = capturedTimes.length ? (now - capturedTimes[0]) / HOUR : 0;
  let rate = null;
  let rateBasis = null;
  if (recent.length) {
    rate = sum(recent) / recent.length;
    rateBasis = `近 ${recent.length} 个完整日`;
  } else if (trackedHours >= 6) {
    rate = ((repo.stargazerCount - firstPoint[1]) / trackedHours) * 24;
    rateBasis = `近 ${Math.round(trackedHours)} 小时`;
  } else if (eventSpanH >= 1) {
    rate = (capturedTimes.length / eventSpanH) * 24;
    rateBasis = `事件流近 ${round(eventSpanH)} 小时估算`;
  }
  const starDelta = (hours) => {
    const p = valueAt(points, now - hours * HOUR);
    return p && now - Date.parse(p[0]) >= hours * HOUR * 0.9 ? repo.stargazerCount - p[1] : null;
  };
  const starCount = repo.stargazerCount;
  const step = starCount < 1000 ? 100 : starCount < 10000 ? 1000 : starCount < 50000 ? 5000 : 10000;
  const nextMilestone = Math.floor(starCount / step) * step + step;
  const etaDays = rate > 0 ? Math.ceil((nextMilestone - starCount) / rate) : null;
  const peakIdx = stars.daily.reduce((best, v, i) => (v != null && (best < 0 || v > stars.daily[best]) ? i : best), -1);

  // ---- Captured stargazers ----
  const captured = (stargazerStore?.records ?? []).map((r) => ({
    at: r.starredAt, createdAt: r.createdAt, company: r.company, location: r.location,
    followers: r.followers, following: r.following, repos: r.repos, login: r.login, avatarUrl: avatar(r.id),
  }));
  const starAudience = audience(captured);
  const capturedDaily = zeros();
  const lowSignalDaily = zeros();
  for (const r of starAudience.rows) {
    bump(capturedDaily, r.at);
    if (r.lowSignal) bump(lowSignalDaily, r.at);
  }
  const trackingStart = Date.parse(trackingSince);
  const baseline = valueAt(points, trackingStart) ?? firstPoint;
  const starsSinceTracking = starCount - baseline[1];

  // ---- Forks (full history) ----
  const forksDaily = zeros();
  const activeForks = [];
  const forkers = [];
  for (const f of raw.forks) {
    bump(forksDaily, f.createdAt);
    if (f.pushedAt && Date.parse(f.pushedAt) > Date.parse(f.createdAt) + 60e3) activeForks.push(f);
    const o = f.owner;
    if (o?.__typename === 'User' && o.createdAt) {
      forkers.push({
        at: f.createdAt, createdAt: o.createdAt, company: o.company, location: o.location,
        followers: o.followers.totalCount, following: o.following.totalCount, repos: o.repositories.totalCount,
        login: o.followers.totalCount >= 300 ? o.login : null, avatarUrl: avatar(o.databaseId),
      });
    }
  }
  const forkAudience = audience(forkers);

  // ---- Issues ----
  const issues = raw.issues;
  const issuesOpened = zeros();
  const issuesClosed = zeros();
  const issueResponse = [];
  const issueClose = [];
  for (const it of issues) {
    bump(issuesOpened, it.createdAt);
    if (it.state !== 'OPEN' && it.closedAt) {
      bump(issuesClosed, it.closedAt);
      issueClose.push((Date.parse(it.closedAt) - Date.parse(it.createdAt)) / HOUR);
    }
    const h = isBot(it.author) ? null : firstResponseHours(it);
    if (h != null) issueResponse.push(h);
  }
  const openIssues = issues.filter((i) => i.state === 'OPEN');
  const labelMap = new Map();
  for (const it of issues) for (const l of it.labels.nodes) {
    const cur = labelMap.get(l.name) ?? { label: l.name, color: `#${l.color}`, value: 0 };
    cur.value += 1;
    labelMap.set(l.name, cur);
  }
  const closeReasons = new Map();
  for (const it of issues) if (it.state === 'CLOSED') {
    const r = it.stateReason ?? 'COMPLETED';
    closeReasons.set(r, (closeReasons.get(r) ?? 0) + 1);
  }

  // ---- Pull requests ----
  const prs = raw.pullRequests;
  const humanPrs = prs.filter((p) => !isBot(p.author));
  const prsOpened = zeros();
  const prsMerged = zeros();
  const prsClosed = zeros();
  const mergeHours = [];
  const prResponse = [];
  const prAuthors = new Map();
  for (const p of prs) {
    bump(prsOpened, p.createdAt);
    if (p.mergedAt) {
      bump(prsMerged, p.mergedAt);
      mergeHours.push((Date.parse(p.mergedAt) - Date.parse(p.createdAt)) / HOUR);
    } else if (p.state === 'CLOSED' && p.closedAt) {
      bump(prsClosed, p.closedAt);
    }
    if (isBot(p.author)) continue;
    const h = firstResponseHours(p, p.reviews?.nodes ?? []);
    if (h != null) prResponse.push(h);
    const login = p.author?.login;
    if (login) {
      const cur = prAuthors.get(login) ?? { login, avatarUrl: p.author.avatarUrl, prs: 0, merged: 0, external: !MAINTAINER.has(p.authorAssociation) };
      cur.prs += 1;
      if (p.mergedAt) cur.merged += 1;
      prAuthors.set(login, cur);
    }
  }
  const openPrList = prs.filter((p) => p.state === 'OPEN');
  const mergedCount = prs.filter((p) => p.mergedAt).length;
  const closedUnmerged = prs.filter((p) => p.state === 'CLOSED' && !p.mergedAt).length;
  const externalPrs = humanPrs.filter((p) => !MAINTAINER.has(p.authorAssociation));
  const issuesClosedCum = cumulative(issuesClosed);
  const openIssuesSeries = cumulative(issuesOpened).map((v, i) => v - issuesClosedCum[i]);
  const openPrsSeries = (() => {
    const o = cumulative(prsOpened);
    const m = cumulative(prsMerged);
    const c = cumulative(prsClosed);
    return o.map((v, i) => v - m[i] - c[i]);
  })();

  // ---- Commits ----
  const commits = raw.commits;
  const commitsDaily = zeros();
  const additionsDaily = zeros();
  const deletionsDaily = zeros();
  const calendarStart = Date.parse(`${dayKey(nowIso)}T00:00:00Z`) - 364 * DAY;
  const calendar = new Map();
  const contributors = new Map();
  for (const c of commits) {
    bump(commitsDaily, c.committedDate);
    bump(additionsDaily, c.committedDate, c.additions);
    bump(deletionsDaily, c.committedDate, c.deletions);
    const d = dayKey(c.committedDate);
    if (Date.parse(`${d}T00:00:00Z`) >= calendarStart) calendar.set(d, (calendar.get(d) ?? 0) + 1);
    const user = c.author?.user;
    const login = user?.login;
    if (isBot({ login: login ?? c.author?.name })) continue;
    const key = login ?? `name:${c.author?.name ?? 'unknown'}`;
    const cur = contributors.get(key) ?? {
      login: login ?? null, name: c.author?.name ?? null, avatarUrl: user?.avatarUrl ?? null,
      commits: 0, additions: 0, deletions: 0, firstAt: c.committedDate, lastAt: c.committedDate,
    };
    cur.commits += 1;
    cur.additions += c.additions;
    cur.deletions += c.deletions;
    if (c.committedDate < cur.firstAt) cur.firstAt = c.committedDate;
    if (c.committedDate > cur.lastAt) cur.lastAt = c.committedDate;
    contributors.set(key, cur);
  }
  const contributorList = [...contributors.values()].sort((a, b) => b.commits - a.commits);
  const contributorKeys = new Set(contributorList.map((c) => c.login ?? c.name));
  for (const p of humanPrs) if (p.mergedAt && p.author?.login) contributorKeys.add(p.author.login);

  // ---- KPIs ----
  const forksCum = cumulative(forksDaily);
  const commitsCum = cumulative(commitsDaily);
  const commitsBefore = Math.max(0, commits.length - commitsCum.at(-1));
  const commitsTotal = commitsCum.map((v) => v + commitsBefore);
  const delta = (series, n) => (series.length > n ? series.at(-1) - series[series.length - 1 - n] : null);
  const kpi = (value, series) => ({ value, d1: delta(series, 1), d7: delta(series, 7), d30: delta(series, 30), spark: series.slice(-30) });
  const { rows: _s, ...starAudiencePublic } = starAudience;
  const { rows: _f, ...forkAudiencePublic } = forkAudience;

  return {
    generatedAt: nowIso,
    timezone: 'Asia/Shanghai',
    repo: {
      nameWithOwner: repo.nameWithOwner, description: repo.description, url: repo.url, homepageUrl: repo.homepageUrl,
      createdAt: repo.createdAt, pushedAt: repo.pushedAt, ownerAvatar: repo.owner.avatarUrl,
      language: repo.primaryLanguage, license: repo.licenseInfo?.spdxId ?? null,
      topics: repo.repositoryTopics.nodes.map((n) => n.topic.name),
      defaultBranch: repo.defaultBranchRef?.name, releases: repo.releases.totalCount, latestRelease: repo.latestRelease,
    },
    kpis: {
      stars: { value: starCount, d1: starDelta(24), d7: starDelta(24 * 7), d30: starDelta(24 * 30), spark: points.slice(-60).map((p) => p[1]) },
      forks: kpi(repo.forkCount, forksCum),
      openIssues: kpi(repo.openIssues.totalCount, openIssuesSeries),
      openPrs: kpi(repo.openPrs.totalCount, openPrsSeries),
      commits: kpi(repo.defaultBranchRef?.target?.history?.totalCount ?? commits.length, commitsTotal),
      watchers: { value: repo.watchers.totalCount },
      contributors: { value: contributorKeys.size },
    },
    highlights: {
      lifetimeAvg: round(starCount / Math.max(1, (now - Date.parse(repo.createdAt)) / DAY)),
      rate: round(rate),
      rateBasis,
      peakDay: peakIdx >= 0 ? { date: days[peakIdx], value: stars.daily[peakIdx] } : null,
      nextMilestone, etaDays,
      etaDate: etaDays != null ? new Date(now + etaDays * DAY + TZ_OFFSET).toISOString().slice(0, 10) : null,
      ageDays: Math.floor((now - Date.parse(repo.createdAt)) / DAY),
    },
    tracking: {
      since: trackingSince,
      hours: round(trackedHours),
      polls: collector?.polls ?? 0,
      lastPollAt: collector?.lastPollAt ?? null,
      captured: captured.length,
      starsSinceTracking,
      captureRate: starsSinceTracking > 0 ? round(Math.min(1, captured.filter((c) => Date.parse(c.at) >= trackingStart).length / starsSinceTracking), 3) : null,
      gaps: collector?.gaps ?? [],
    },
    starLine: points.map(([t, s]) => [t, s]),
    series: {
      days,
      stars: stars.daily, starsTotal: stars.totals,
      captured: capturedDaily, lowSignal: lowSignalDaily,
      forks: forksDaily, forksCum,
      issuesOpened, issuesClosed, openIssues: openIssuesSeries,
      prsOpened, prsMerged, prsClosed, openPrs: openPrsSeries,
      commits: commitsDaily, additions: additionsDaily, deletions: deletionsDaily,
    },
    audiences: { stargazers: starAudiencePublic, forkers: forkAudiencePublic },
    forks: {
      total: repo.forkCount,
      active: activeForks.length,
      activeRatio: raw.forks.length ? round(activeForks.length / raw.forks.length, 3) : 0,
      top: [...raw.forks].filter((f) => f.stargazerCount > 0).sort((a, b) => b.stargazerCount - a.stargazerCount).slice(0, 8)
        .map((f) => ({ name: f.nameWithOwner, stars: f.stargazerCount, pushedAt: f.pushedAt })),
      recent: [...activeForks].sort((a, b) => b.pushedAt.localeCompare(a.pushedAt)).slice(0, 8)
        .map((f) => ({ name: f.nameWithOwner, stars: f.stargazerCount, pushedAt: f.pushedAt })),
    },
    issues: {
      total: issues.length,
      open: openIssues.length,
      closed: issues.length - openIssues.length,
      firstResponseMedianH: round(quantile(issueResponse, 0.5)),
      firstResponseP90H: round(quantile(issueResponse, 0.9)),
      respondedRatio: issues.length ? round(issueResponse.length / issues.length, 3) : null,
      closeMedianH: round(quantile(issueClose, 0.5)),
      openNoResponse: openIssues.filter((i) => firstResponseHours(i) == null).length,
      openAge: ageBuckets(openIssues, now),
      labels: [...labelMap.values()].sort((a, b) => b.value - a.value).slice(0, 12),
      closeReasons: [...closeReasons].map(([label, value]) => ({ label, value })),
    },
    prs: {
      total: prs.length,
      open: openPrList.length,
      merged: mergedCount,
      closedUnmerged,
      mergeRate: mergedCount + closedUnmerged ? round(mergedCount / (mergedCount + closedUnmerged), 3) : null,
      mergeMedianH: round(quantile(mergeHours, 0.5)),
      firstResponseMedianH: round(quantile(prResponse, 0.5)),
      firstResponseP90H: round(quantile(prResponse, 0.9)),
      externalShare: humanPrs.length ? round(externalPrs.length / humanPrs.length, 3) : null,
      externalMerged: externalPrs.filter((p) => p.mergedAt).length,
      botPrs: prs.length - humanPrs.length,
      openAge: ageBuckets(openPrList, now),
      size: buckets(prs.map((p) => p.additions + p.deletions), [
        ['XS <10', (n) => n < 10], ['S <50', (n) => n >= 10 && n < 50], ['M <250', (n) => n >= 50 && n < 250],
        ['L <1k', (n) => n >= 250 && n < 1000], ['XL 1k+', (n) => n >= 1000],
      ]),
      topAuthors: [...prAuthors.values()].sort((a, b) => b.prs - a.prs).slice(0, 10),
    },
    code: {
      totalCommits: commits.length,
      contributors: contributorList.length,
      top: contributorList.slice(0, 15),
      newContributors: contributorList.filter((c) => now - Date.parse(c.firstAt) <= 30 * DAY)
        .map(({ login, name, avatarUrl, firstAt, commits: n }) => ({ login, name, avatarUrl, firstAt, commits: n })),
      calendar: [...calendar].sort((a, b) => a[0].localeCompare(b[0])),
      calendarRange: [new Date(calendarStart).toISOString().slice(0, 10), dayKey(nowIso)],
      hourOfWeek: hourOfWeek(commits.map((c) => c.committedDate)),
      additions: sum(commits.map((c) => c.additions)),
      deletions: sum(commits.map((c) => c.deletions)),
    },
    alerts: detectAlerts({ days, starsDaily: stars.daily, captured: capturedDaily, lowSignal: lowSignalDaily, openPrs: openPrsSeries }),
  };
}
