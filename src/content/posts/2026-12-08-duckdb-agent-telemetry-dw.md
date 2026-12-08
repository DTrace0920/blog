---
title: "用 DuckDB 给一个 QQ AI Agent 做四层遥测数仓"
description: "日志散在四个 jsonl 里，谁花了多少、哪个工具老失败、这个月超没超预算，全靠翻文件。用 ODS/DWD/DWS/ADS 把它整理成能查的东西。"
descriptionEn: "Building a four-layer telemetry warehouse (ODS/DWD/DWS/ADS) with DuckDB for a self-hosted QQ AI agent."
pubDate: 2026-12-08
tags: ["数据仓库", "DuckDB", "AI Agent"]
---

我给自己维护的一个 QQ AI Agent 加了「观测」这件事：它每天在私聊里说话、看视频、刷 B 站、调工具，
每一步都会留下日志。问题是日志分散在四个文件里，格式各不相同：

- `token-usage.jsonl`：每个模型调用一行，记 `cacheMiss / cacheHit / output`
- `tool-calls.jsonl`：工具调用与结果，成功失败都在
- `bilibili-browse.json`：按天的自主行为计数
- `qq-activity.log`：纯文本事件流

想知道「这个月花了多少钱」「哪个工具最容易失败」「上下文是不是快撑爆了」，得现写脚本。
于是我把它们整理成了一个四层小仓库——不是因为它「高级」，而是因为**同一个问题我不想知道答案三遍**。

## 先看数据量级

| 来源 | 体量 | 说明 |
|---|---|---|
| `token-usage.jsonl` | 4,708 行 / 1.28 MB | 一个月内 |
| `tool-calls.jsonl` | 2,044 行 / 1.05 MB | 含两天轮转文件 |
| `bilibili-browse.json` | 179 行 | 按日期聚合 |
| `qq-activity.log` | 738 行 | 文本事件 |

加起来不到 3 MB。这个量级用 Spark、Airflow 是**负优化**：起一个集群的钱和复杂度，远超它解决的问题。
DuckDB 单文件、零服务、一条 SQL 能扫全表，正好。

## 分层不是为了好看

| 层 | 表 | 干什么 |
|---|---|---|
| ODS | `ods_token_usage` / `ods_tool_calls` / … | 原样读入，不做业务判断 |
| DWD | `dwd_turn` / `dwd_tool_call` / `dwd_browse_day` | 一行一个业务事实，口径写死 |
| DWS | `dws_daily_usage` / `dws_tool_health` / `dws_session` | 按天/按会话聚合 |
| ADS | `ads_cost_overview` / `ads_agent_behavior` / `ads_memory_health` / `ads_browse_funnel` | 给人和报表看 |

分层的实际收益只有一条：**口径只写一次**。比如「一次回合的上下文是多少」这个定义，
如果在每个查询里各写一遍，迟早出现两个不一样的数字。

我把它定在 DWD：

```sql
-- 一个 turn 的上下文峰值 = 该 turn 内所有 step 的 (cacheHit + cacheMiss) 最大值
max(cache_hit + cache_miss) as ctx_end
```

## 三个口径，写下来就不会吵

**1. 钱的公式**

```sql
round(
  (sum(cache_miss) * 2.0      -- 未命中输入 ¥2 / M token
 + sum(cache_hit)  * 0.2      -- 命中缓存 ¥0.2 / M
 + sum(output)     * 3.0      -- 输出 ¥3 / M
  ) / 1000000.0, 6
) as spend_cny
```

单价写在 SQL 里当然是「硬编码」，但它只有一个地方，改起来是一次编辑而不是一次考古。

**2. 缓存命中率**

```sql
sum(cache_hit) / nullif(sum(cache_hit) + sum(cache_miss), 0) as cache_hit_rate
```

`NULLIF` 是必须的：周末可能零调用，直接除会炸。

**3. 失败率**

`sum(case when not ok then 1 else 0 end) / count(*)`，分母用 `nullif(count(*), 0)`。
另外还有一个容易混的点：**行数不等于调用数**。一个 turn 可能有几十个 step，所以「平均每回合花了多少」
必须按 `turn` 聚合后再平均，不能拿 step 行直接平均——否则长回合会按步数加权，把结果带偏。

## 实测出来的东西

跑完 `make all`，ADS 给出的 30 天样本：

| 指标 | 值 |
|---|---|
| 回合 / step | 280 / 1,464 |
| 总花费 | ¥58.12 |
| 缓存命中率 | 0.9702 |
| 单回合 p50 上下文 | 135,058 tokens |
| 单回合最大上下文 | 258,718 tokens |
| 工具调用失败率 | 6.2% |

按月拆开更有意思：

| 月份 | 回合 | 花费 | 每回合 | 命中率 | p50 上下文 |
|---|---|---|---|---|---|
| 2026-11 | 208 | ¥47.75 | ¥0.230 | 0.969 | 112k |
| 2026-12 | 72 | ¥10.37 | ¥0.144 | 0.977 | 220k |

12 月每回合更便宜，不是因为模型降价，而是**缓存命中率变高了**；但 p50 上下文翻了一倍——
这两个方向相反的趋势，只有拆开看才看得见。

## 踩过的五个坑

1. **时间戳不是 ISO 字符串**。`token-usage.jsonl` 里 `t` 是毫秒整数，`tool-calls.jsonl` 里 `time` 是 ISO-Z。
   做 `date_trunc('day', ...)` 之前必须统一，否则跨时区的日界会错一天。
2. **有脏行**。出现过 `cacheMiss: -1`（上游重试记账的残留），直接求和会变成负数花费。DWD 里先
   `greatest(x, 0)` 再聚合。
3. **除零**。B 站账本里某天 `browsed = 0`，`watched / browsed` 在 DuckDB 里不是报错而是 `inf`，
   然后被 CSV 写成 `inf`，下游读到直接崩。统一 `nullif(分母, 0)`。
4. **脱敏要在 ODS 之前做**。我的做法是先在 `ingest` 里把 `key` 换成 `sha256` 前 8 位、去掉正文和路径，
   只保留能算指标的字段。等进了仓库再想脱敏，很难删干净。
5. **行数口径**。`tool-calls.jsonl` 里 `call` 和 `result` 各一行，我当时按行数报「调用次数」，
   报了两倍。所有计数都改成 `where type = 'result'`。

## 复现

```bash
pip install -r requirements.txt   # duckdb, pandas
python scripts/run_sql.py         # 依次跑 ODS → DWD → DWS → ADS，导出 reports/*.csv
python tests/test_metrics.py      # 18 条断言：非空、口径一致、无敏感列
```

整个仓库 28 个文件、不到 300 KB，`make all` 在笔记本上两秒跑完。

## 局限

- 样本只有一个月，趋势结论只能算「观察」，不能算「规律」。
- 单价是硬编码的，模型调价要手动改。
- 没有调度：数据是新的时候手动跑一次，还谈不上「管道」。

它解决的是「我自己能不能查明白」的问题。下一步才是「能不能自动发现异常」——那是另一篇文章的事了。
