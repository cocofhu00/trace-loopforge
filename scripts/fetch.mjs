#!/usr/bin/env node
// Full refresh: forks, issues, PRs and commits (all reconstructable from the API) plus the
// collector's star timeline and captured stargazers, analysed into data/summary.json.
// Usage: node scripts/fetch.mjs [--offline] [--if-stale=<minutes>]
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { analyze, dayKey } from './lib/analyze.mjs';
import { createClient } from './lib/github.mjs';
import { readJson, root, target, token, writeJson } from './lib/store.mjs';

const cacheFile = new URL('.cache/raw.json', root);

const RATE = 'rateLimit { remaining cost resetAt }';
const PAGE = 'pageInfo { hasNextPage endCursor }';
const ACTOR = 'author { __typename login avatarUrl }';
const COMMENTS = `comments(first: 10) { nodes { createdAt ${ACTOR} } }`;

const META = `query($owner: String!, $name: String!) { ${RATE}
  repository(owner: $owner, name: $name) {
    nameWithOwner description url homepageUrl createdAt pushedAt stargazerCount forkCount
    owner { login avatarUrl }
    primaryLanguage { name color }
    licenseInfo { spdxId }
    repositoryTopics(first: 20) { nodes { topic { name } } }
    watchers { totalCount }
    releases { totalCount }
    latestRelease { tagName publishedAt url }
    openIssues: issues(states: OPEN) { totalCount }
    openPrs: pullRequests(states: OPEN) { totalCount }
    defaultBranchRef { name target { ... on Commit { history { totalCount } } } }
  } }`;

const FORKS = `query($owner: String!, $name: String!, $first: Int!, $after: String) { ${RATE}
  repository(owner: $owner, name: $name) {
    forks(first: $first, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) { totalCount ${PAGE}
      nodes { nameWithOwner createdAt pushedAt stargazerCount
        owner { __typename login ... on User {
          databaseId createdAt company location followers { totalCount } following { totalCount }
          repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
        } }
      }
    } } }`;

const ISSUES = `query($owner: String!, $name: String!, $first: Int!, $after: String) { ${RATE}
  repository(owner: $owner, name: $name) {
    issues(first: $first, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) { totalCount ${PAGE}
      nodes { createdAt closedAt state stateReason authorAssociation ${ACTOR}
        labels(first: 10) { nodes { name color } }
        ${COMMENTS}
      }
    } } }`;

const PULLS = `query($owner: String!, $name: String!, $first: Int!, $after: String) { ${RATE}
  repository(owner: $owner, name: $name) {
    pullRequests(first: $first, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) { totalCount ${PAGE}
      nodes { createdAt closedAt mergedAt state authorAssociation additions deletions ${ACTOR}
        ${COMMENTS}
        reviews(first: 10) { nodes { submittedAt createdAt ${ACTOR} } }
      }
    } } }`;

const COMMITS = `query($owner: String!, $name: String!, $first: Int!, $after: String) { ${RATE}
  repository(owner: $owner, name: $name) { defaultBranchRef { target { ... on Commit {
    history(first: $first, after: $after) { totalCount ${PAGE}
      nodes { committedDate additions deletions author { name user { login avatarUrl } } }
    } } } } } }`;

async function fetchRaw() {
  const gh = createClient(token());
  console.log(`抓取 ${target.owner}/${target.name} ...`);
  const { repository } = await gh.gql(META, target);
  if (!repository) throw new Error(`仓库 ${target.owner}/${target.name} 不存在或无权访问`);
  const raw = {
    fetchedAt: new Date().toISOString(),
    repository,
    forks: await gh.paginate('forks', FORKS, target, (d) => d.repository.forks, 50),
    issues: await gh.paginate('issues', ISSUES, target, (d) => d.repository.issues),
    pullRequests: await gh.paginate('pull requests', PULLS, target, (d) => d.repository.pullRequests, 50),
    commits: await gh.paginate('commits', COMMITS, target, (d) => d.repository.defaultBranchRef.target.history, 50),
  };
  if (gh.rateLimit) console.log(`GraphQL 配额剩余 ${gh.rateLimit.remaining}，重置于 ${gh.rateLimit.resetAt}`);
  return raw;
}

async function setOutput(line) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${line}\n`);
}

async function main() {
  const offline = process.argv.includes('--offline');
  const staleArg = process.argv.find((a) => a.startsWith('--if-stale='));
  if (staleArg) {
    const minutes = Number(staleArg.split('=')[1]);
    const prev = await readJson('summary.json', null);
    const age = prev ? (Date.now() - Date.parse(prev.generatedAt)) / 60e3 : Infinity;
    if (age < minutes) {
      console.log(`summary.json 生成于 ${Math.round(age)} 分钟前，跳过全量刷新`);
      await setOutput('refreshed=false');
      return;
    }
  }

  let raw;
  if (offline) {
    raw = JSON.parse(await readFile(cacheFile, 'utf8').catch(() => 'null'));
    if (!raw) throw new Error('离线模式需要先在线运行一次以生成 .cache/raw.json');
  } else {
    raw = await fetchRaw();
    await mkdir(new URL('.cache/', root), { recursive: true });
    await writeFile(cacheFile, JSON.stringify(raw));
  }

  const summary = analyze({
    raw,
    timeline: await readJson('timeline.json', { points: [] }),
    stargazerStore: await readJson('stargazers.json', { records: [] }),
    collector: await readJson('collector.json', null),
  });
  await writeJson('summary.json', summary);

  // Point-in-time values (watchers, contributors, open counts) — one row per day for long-term trends.
  const snapshots = await readJson('snapshots.json', []);
  const k = summary.kpis;
  const row = {
    date: dayKey(summary.generatedAt),
    stars: k.stars.value, forks: k.forks.value, watchers: k.watchers.value,
    openIssues: k.openIssues.value, openPrs: k.openPrs.value,
    commits: k.commits.value, contributors: k.contributors.value,
  };
  const next = snapshots.filter((s) => s.date !== row.date).concat(row).sort((a, b) => a.date.localeCompare(b.date));
  await writeJson('snapshots.json', next, { pretty: true });
  await setOutput('refreshed=true');

  console.log(`完成：${k.stars.value} stars · ${k.forks.value} forks · ${k.openIssues.value} open issues · ${k.openPrs.value} open PRs · ${k.commits.value} commits`);
  console.log(`告警 ${summary.alerts.length} 条 · 已捕获新 Star ${summary.tracking.captured} · Fork 用户画像 ${summary.audiences.forkers.total}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
