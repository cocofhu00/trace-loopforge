const LABELS = {
  alert: { color: 'f97316', description: 'LoopForge 跟踪异常告警' },
  'weekly-report': { color: '8b5cf6', description: 'LoopForge 每周数据报告' },
};

// Opens an issue in the tracker repo itself (GITHUB_REPOSITORY), creating the label on first use.
export async function openIssue(gh, { title, body, label }) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) {
    console.log(`[dry-run] 未设置 GITHUB_REPOSITORY，不创建 issue：${title}`);
    return null;
  }
  if (LABELS[label]) {
    const res = await gh.rest('POST', `/repos/${repo}/labels`, { name: label, ...LABELS[label] });
    if (!res.ok && res.status !== 422) console.warn(`  ! 创建标签 ${label} 失败：HTTP ${res.status}`);
  }
  const res = await gh.rest('POST', `/repos/${repo}/issues`, { title, body, labels: [label] });
  if (!res.ok) throw new Error(`创建 issue 失败：HTTP ${res.status} ${res.body?.message ?? ''}`);
  console.log(`已创建 issue：${res.body.html_url}`);
  return res.body.html_url;
}

export const pagesUrl = () => {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) return null;
  const [owner, name] = repo.split('/');
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
};
