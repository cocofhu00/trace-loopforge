#!/usr/bin/env node
// Lightweight poller (runs every 30 min): records the exact star/fork count and captures
// new stargazers from the repo Events API, since GitHub no longer exposes stargazer lists.
import { createClient } from './lib/github.mjs';
import { readJson, target, token, writeJson } from './lib/store.mjs';

const HOUR = 3600e3;
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const PROFILE = 'databaseId login createdAt company location followers { totalCount } following { totalCount } repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }';
const INFLUENCER_FOLLOWERS = 300;

async function lookupUsers(gh, logins) {
  const out = new Map();
  const valid = logins.filter((l) => LOGIN.test(l));
  for (let i = 0; i < valid.length; i += 40) {
    const chunk = valid.slice(i, i + 40);
    const query = `query { ${chunk.map((l, j) => `u${j}: user(login: "${l}") { ${PROFILE} }`).join('\n')} }`;
    const data = await gh.gql(query, {}, { partial: true });
    chunk.forEach((l, j) => data[`u${j}`] && out.set(l, data[`u${j}`]));
  }
  return out;
}

// Keep every point for the last 14 days, then at most one point per hour.
function compact(points, now) {
  const seen = new Set();
  return points.filter(([t]) => {
    const ms = Date.parse(t);
    if (now - ms < 14 * 24 * HOUR) return true;
    const hour = t.slice(0, 13);
    if (seen.has(hour)) return false;
    seen.add(hour);
    return true;
  });
}

async function main() {
  const gh = createClient(token());
  const now = new Date();
  const { repository: repo } = await gh.gql(
    'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { stargazerCount forkCount watchers { totalCount } } }',
    target,
  );

  const timeline = await readJson('timeline.json', { points: [] });
  timeline.points.push([now.toISOString(), repo.stargazerCount, repo.forkCount, repo.watchers.totalCount]);
  timeline.points = compact(timeline.points, now.getTime());

  const events = [];
  for (let page = 1; page <= 3; page++) {
    const res = await gh.rest('GET', `/repos/${target.owner}/${target.name}/events?per_page=100&page=${page}`);
    if (!res.ok || !Array.isArray(res.body)) break;
    events.push(...res.body);
    if (res.body.length < 100) break;
  }
  events.sort((a, b) => (BigInt(b.id) > BigInt(a.id) ? 1 : -1));

  const state = await readJson('collector.json', { trackingSince: now.toISOString(), lastEventId: null, lastEventAt: null, polls: 0, gaps: [] });
  const fresh = state.lastEventId ? events.filter((e) => BigInt(e.id) > BigInt(state.lastEventId)) : events;
  const oldest = events.at(-1);
  if (state.lastEventId && events.length >= 300 && oldest && BigInt(oldest.id) > BigInt(state.lastEventId)) {
    state.gaps.push({ from: state.lastEventAt, to: oldest.created_at });
    console.warn(`  ! 事件窗口溢出：${state.lastEventAt} → ${oldest.created_at} 之间的 Star 可能漏采`);
  }
  if (events[0]) {
    state.lastEventId = events[0].id;
    state.lastEventAt = events[0].created_at;
  }
  state.polls += 1;
  state.lastPollAt = now.toISOString();

  const store = await readJson('stargazers.json', { records: [] });
  const known = new Set(store.records.map((r) => r.id));
  const stars = fresh
    .filter((e) => e.type === 'WatchEvent' && e.payload?.action === 'started' && !known.has(e.actor.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const unique = [...new Map(stars.map((e) => [e.actor.id, e])).values()];
  const profiles = await lookupUsers(gh, unique.map((e) => e.actor.login));
  for (const e of unique) {
    const p = profiles.get(e.actor.login);
    store.records.push({
      id: e.actor.id,
      starredAt: e.created_at,
      createdAt: p?.createdAt ?? null,
      company: p?.company ?? null,
      location: p?.location ?? null,
      followers: p?.followers.totalCount ?? 0,
      following: p?.following.totalCount ?? 0,
      repos: p?.repositories.totalCount ?? 0,
      // Only notable accounts keep their login, so the public data branch is not a full stargazer list.
      login: p && p.followers.totalCount >= INFLUENCER_FOLLOWERS ? p.login : null,
    });
  }

  await writeJson('timeline.json', timeline);
  await writeJson('stargazers.json', store);
  await writeJson('collector.json', state, { pretty: true });
  console.log(`${now.toISOString()} stars=${repo.stargazerCount} forks=${repo.forkCount} 事件=${events.length} 新捕获 Star=${unique.length} 累计捕获=${store.records.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
