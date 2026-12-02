#!/usr/bin/env node
// Opens one issue per new alert in summary.json. The first run only records existing alerts.
import { createClient } from './lib/github.mjs';
import { openIssue, pagesUrl } from './lib/issues.mjs';
import { readJson, token, writeJson } from './lib/store.mjs';

const RECENT_DAYS = 3;

async function main() {
  const summary = await readJson('summary.json', null);
  if (!summary) throw new Error('缺少 data/summary.json，请先运行 fetch.mjs');
  const sent = await readJson('alerts-sent.json', null);
  if (!sent) {
    await writeJson('alerts-sent.json', { ids: summary.alerts.map((a) => a.id), issues: [] }, { pretty: true });
    console.log(`初始化告警记录：${summary.alerts.length} 条历史告警标记为已处理`);
    return;
  }

  const cutoff = Date.now() - RECENT_DAYS * 86400e3;
  const fresh = summary.alerts.filter((a) => !sent.ids.includes(a.id) && Date.parse(`${a.date}T23:59:59+08:00`) >= cutoff);
  if (!fresh.length) {
    console.log('没有新告警');
    return;
  }

  const gh = createClient(token());
  const site = pagesUrl();
  for (const a of fresh) {
    const body = [
      `**${a.title}**`,
      '',
      a.detail,
      '',
      `- 类型：\`${a.type}\``,
      `- 日期：${a.date}（北京时间）`,
      `- 当前 Star：${summary.kpis.stars.value}，未关闭 PR：${summary.kpis.openPrs.value}`,
      site ? `- 看板：${site}#alerts` : null,
      '',
      '<sub>由 trace-loopforge 自动生成</sub>',
    ].filter((l) => l != null).join('\n');
    const url = await openIssue(gh, { title: `[告警] ${a.title}`, body, label: 'alert' });
    sent.ids.push(a.id);
    if (url) sent.issues.push({ id: a.id, date: a.date, title: a.title, url });
  }
  await writeJson('alerts-sent.json', sent, { pretty: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
