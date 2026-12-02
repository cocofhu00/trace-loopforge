const GRAPHQL = 'https://api.github.com/graphql';
const REST = 'https://api.github.com';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createClient(token) {
  if (!token) throw new Error('缺少 GH_TOKEN 或 GITHUB_TOKEN 环境变量');
  const headers = {
    authorization: `bearer ${token}`,
    'content-type': 'application/json',
    'user-agent': 'trace-loopforge',
  };
  let rateLimit = null;

  // partial: accept NOT_FOUND errors (e.g. deleted users in a batched lookup) and return the data that resolved.
  async function gql(query, variables = {}, { partial = false } = {}) {
    for (let attempt = 1; ; attempt++) {
      let status = 0;
      let body = null;
      let retryAfter = 0;
      try {
        const res = await fetch(GRAPHQL, { method: 'POST', headers, body: JSON.stringify({ query, variables }) });
        status = res.status;
        retryAfter = Number(res.headers.get('retry-after')) || 0;
        body = await res.json().catch(() => null);
      } catch (err) {
        body = { errors: [{ message: String(err) }] };
      }
      const onlyNotFound = body?.errors?.every((e) => e.type === 'NOT_FOUND');
      if (status === 200 && body?.data && (!body.errors || (partial && onlyNotFound))) {
        if (body.data.rateLimit) rateLimit = body.data.rateLimit;
        return body.data;
      }
      const message = body?.errors?.map((e) => e.message).join('; ') || body?.message || `HTTP ${status}`;
      const retryable = status === 0 || status >= 500 || status === 403 || status === 429
        || /timeout|timed out|something went wrong|rate limit|abuse/i.test(message);
      if (!retryable || attempt >= 5) throw new Error(`GraphQL 请求失败（HTTP ${status}）：${message}`);
      const wait = retryAfter ? retryAfter * 1000 : 2 ** attempt * 1000;
      console.warn(`  ! ${message}，${wait / 1000}s 后重试（${attempt}/5）`);
      await sleep(wait);
    }
  }

  async function paginate(label, query, variables, pick, pageSize = 100) {
    const items = [];
    let after = null;
    let first = pageSize;
    for (;;) {
      let data;
      try {
        data = await gql(query, { ...variables, first, after });
      } catch (err) {
        // Heavy nested pages can time out on GitHub's side; smaller pages usually succeed.
        if (first > 20) {
          first = Math.floor(first / 2);
          console.warn(`  ! ${label} 分页失败，缩小到 ${first}/页重试`);
          continue;
        }
        throw err;
      }
      const conn = pick(data);
      items.push(...(conn.edges ?? conn.nodes));
      process.stdout.write(`\r  ${label}: ${items.length}${conn.totalCount ? ` / ${conn.totalCount}` : ''}   `);
      if (!conn.pageInfo.hasNextPage) break;
      after = conn.pageInfo.endCursor;
    }
    process.stdout.write('\n');
    return items;
  }

  async function rest(method, path, payload) {
    const res = await fetch(`${REST}${path}`, {
      method,
      headers: { ...headers, accept: 'application/vnd.github+json' },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, body };
  }

  return { gql, paginate, rest, get rateLimit() { return rateLimit; } };
}
