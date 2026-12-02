# trace-loopforge

[Tencent/LoopForge](https://github.com/Tencent/LoopForge) 的开源增长看板，在线地址：<https://cocofhu00.github.io/trace-loopforge/>

- **增长**：Star 总数（每 30 分钟精确采样）、Fork 完整历史、里程碑预测
- **用户画像**：新 Star 用户（事件流捕获）与全部 Fork 用户的公司、地区、账号年龄、粉丝分布、活跃时段、可信度
- **社区健康**：Issue / PR 首次响应、关闭与合并耗时、积压趋势、外部贡献占比
- **代码活动**：提交日历、每周提交与代码变更、贡献者榜、新贡献者
- **告警与周报**：Star 激增、疑似刷星、PR 积压自动开 issue；每周一 09:00（北京时间）发布周报 issue

## 工作方式

| 工作流 | 频率 | 内容 |
|---|---|---|
| `track.yml` | 每 30 分钟 | `collect.mjs` 记录 Star/Fork 数并从 Events API 捕获新 Star 用户；每约 3 小时 `fetch.mjs` 全量拉取 Fork、Issue、PR、Commit 并分析，随后检测告警、部署 Pages |
| `weekly.yml` | 每周一 01:00 UTC | `report.mjs --publish` 生成周报 issue |

代码在 `main` 分支，数据在 `data` 分支（每次运行提交一次，避免污染主分支历史）。

GitHub 已不再开放仓库的 stargazer 列表，因此 Star 历史只能从开始跟踪时起记录，Star 用户画像基于事件流捕获的样本（页面会显示捕获率）。Fork、Issue、PR、Commit 均可完整回溯。

## 配置

- **Pages**：Settings → Pages → Source 选 *GitHub Actions*。
- **Token（可选）**：默认使用 `GITHUB_TOKEN`（每次全量约消耗 40 点 GraphQL 配额，足够）。如需更高配额，添加只读 PAT 到 Secret `GH_PAT`。
- **跟踪其他仓库**：修改 `track.yml` 中的 `TARGET_OWNER` / `TARGET_REPO`。
- 公开仓库 60 天无活动时 GitHub 会暂停定时任务，若发现停更，到 Actions 页面重新启用即可。

## 本地开发

```bash
git worktree add data data                 # 把数据分支检出到 data/
export GH_TOKEN=$(gh auth token)
npm run collect && npm run fetch           # 拉取数据（全量约 2 分钟）
npm run analyze                            # 只改分析逻辑时，复用 .cache/raw.json 离线重算
npm run report                             # 预览周报 Markdown
npm run dev                                # http://localhost:4173
```

需要 Node.js 20+，无第三方依赖（ECharts 已内置于 `web/vendor/`）。
