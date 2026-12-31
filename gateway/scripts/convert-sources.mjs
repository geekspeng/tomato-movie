#!/usr/bin/env node
/**
 * convert-sources.mjs — 把现成的源列表配置转换成 GATEWAY_SOURCES。
 *
 * 支持的输入（URL 或本地 JSON 文件，格式自动识别，深度遍历）：
 *   - TVBox 配置：{ sites: [{ key, name, type, api }] }，type 0/1 且 api 为 URL 的条目
 *   - LibreTV：  { API_SITES: { key: { api, name } } }
 *   - MoonTV 等：任意包含 { api: "https://.../provide/vod..." } 字段的对象
 *
 * 用法：
 *   node gateway/scripts/convert-sources.mjs <configUrlOrFile> [options]
 * 选项：
 *   --timeout=12000      单个源探测超时（毫秒）
 *   --concurrency=6      探测并发数
 *   --include-failed     GATEWAY_SOURCES 输出里也包含探测失败的源（默认只输出可用源）
 *   --json               以 JSON 输出机器可读结果
 *
 * 输出：探测报告 + 可直接粘贴到 gateway/example.env 的 GATEWAY_SOURCES=... 行。
 * 零依赖，Node >= 18。
 */
import { readFileSync } from "node:fs";

// ---------- args ----------

const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith("--"));
const options = {
  timeout: numArg("--timeout", 12000),
  concurrency: numArg("--concurrency", 6),
  includeFailed: args.includes("--include-failed"),
  json: args.includes("--json"),
};

function numArg(name, fallback) {
  const found = args.find((a) => a.startsWith(`${name}=`));
  if (!found) return fallback;
  const value = Number(found.slice(name.length + 1));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

if (!input) {
  console.error("用法: node gateway/scripts/convert-sources.mjs <配置URL或本地JSON文件> [--timeout=12000] [--concurrency=6] [--include-failed] [--json]");
  process.exit(1);
}

// ---------- load & parse ----------

async function loadInput() {
  if (/^https?:\/\//i.test(input)) {
    const res = await fetch(input, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; tomato-gateway)" },
      signal: AbortSignal.timeout(options.timeout),
    });
    if (!res.ok) throw new Error(`下载配置失败: HTTP ${res.status}`);
    return await res.text();
  }
  return readFileSync(input, "utf8");
}

function parseJson(raw) {
  const text = raw.replace(/^\uFEFF/, "").trim();
  return JSON.parse(text);
}

// ---------- extraction ----------

// 匹配苹果CMS provide 端点（覆盖 api.php/provide/vod、provide/vod.php 等变体）
const PROVIDE_RE = /^https?:\/\/[^\s]*?(api\.php\/provide|provide\/vod)/i;

function extractCandidates(data) {
  const found = [];
  walk(data, 0, "");
  return found;

  function walk(node, depth, parentKey) {
    if (!node || typeof node !== "object" || depth > 8) return;
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item, depth + 1, ""));
      return;
    }
    const api = typeof node.api === "string" ? node.api.trim() : "";
    if (api && PROVIDE_RE.test(api)) {
      found.push({
        // LibreTV/MoonTV 风格把 key 放在父对象的属性名上，parentKey 兜底
        id: String(node.key ?? node.id ?? node.site ?? parentKey ?? "").trim(),
        name: String(node.name ?? node.key ?? node.id ?? parentKey ?? "").trim(),
        api,
      });
    }
    Object.entries(node).forEach(([key, value]) => walk(value, depth + 1, key));
  }
}

/**
 * 归一化成网关需要的 baseUrl：
 *   .../api.php/provide/vod/at/xml  -> .../api.php/provide/vod/   (XML 变体转 JSON)
 *   .../provide/vod?ac=list         -> .../provide/vod/           (去掉 query)
 *   .../provide/vod/from/ffm3u8/    -> .../provide/vod/
 */
function normalizeEndpoint(api) {
  const match = api.match(/^https?:\/\/[^?\s#]+/i);
  if (!match) return null;
  let url = match[0];
  const vodIndex = url.toLowerCase().lastIndexOf("provide/vod");
  const provideIndex = url.toLowerCase().lastIndexOf("api.php/provide");
  if (vodIndex !== -1) url = url.slice(0, vodIndex + "provide/vod".length);
  else if (provideIndex !== -1) url = url.slice(0, provideIndex + "api.php/provide".length);
  else return null;
  return `${url}/`;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

function buildEntries(candidates) {
  const entries = [];
  const seenUrls = new Set();
  const seenIds = new Set();

  for (const candidate of candidates) {
    const base = normalizeEndpoint(candidate.api);
    if (!base || seenUrls.has(base.toLowerCase())) continue;
    seenUrls.add(base.toLowerCase());

    // id：优先 key/id 字段，否则取主机名；保证小写字母数字且唯一
    let id = (candidate.id || hostOf(base).split(".")[0] || "source").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24) || "source";
    while (seenIds.has(id)) id = `${id.slice(0, 22)}-${entries.length}`;
    seenIds.add(id);

    // name：去掉会破坏 GATEWAY_SOURCES 格式的分隔符
    const name = (candidate.name || id).replace(/[|,]/g, " ").trim() || id;

    entries.push({ id, name, base });
  }
  return entries;
}

// ---------- probing ----------

async function probe(entry) {
  const url = `${entry.base}?ac=list&pg=1`;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; tomato-gateway)" },
      signal: AbortSignal.timeout(options.timeout),
    });
    if (!res.ok) return { ...entry, ok: false, reason: `HTTP ${res.status}` };
    const text = (await res.text()).replace(/^\uFEFF/, "").trim();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { ...entry, ok: false, reason: "响应不是 JSON（可能已失效或被反爬）" };
    }
    const list = Array.isArray(data?.list) ? data.list : Array.isArray(data?.data) ? data.data : null;
    if (!list) return { ...entry, ok: false, reason: "无 list 字段（不是 provide/vod 格式）" };
    if (list.length === 0) return { ...entry, ok: false, reason: "返回空列表" };
    const sample = list[0]?.vod_name ?? "";
    return { ...entry, ok: true, count: list.length, sample };
  } catch (err) {
    const reason =
      err?.name === "TimeoutError" || err?.name === "AbortError" ? "超时" : `网络错误: ${err?.message ?? err}`;
    return { ...entry, ok: false, reason };
  }
}

async function probeAll(entries) {
  const results = [];
  let cursor = 0;
  async function worker() {
    while (cursor < entries.length) {
      const entry = entries[cursor++];
      process.stdout.write(`探测 ${entry.id.padEnd(16)} ${entry.base}\n`);
      results.push(await probe(entry));
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency, entries.length) }, worker));
  const order = new Map(entries.map((entry, index) => [entry.id, index]));
  return results.sort((a, b) => order.get(a.id) - order.get(b.id));
}

// ---------- main ----------

let raw;
try {
  raw = await loadInput();
} catch (err) {
  console.error(`读取输入失败: ${err?.message ?? err}`);
  process.exit(1);
}

let data;
try {
  data = parseJson(raw);
} catch (err) {
  console.error(`输入不是合法 JSON: ${err?.message ?? err}`);
  process.exit(1);
}

const entries = buildEntries(extractCandidates(data));
if (entries.length === 0) {
  console.error("没有在配置中找到苹果CMS provide 端点（找形如 https://.../api.php/provide/vod 的 api 字段）");
  process.exit(1);
}
console.log(`提取到 ${entries.length} 个候选源，开始探测（并发 ${options.concurrency}，超时 ${options.timeout}ms）...\n`);

const results = await probeAll(entries);
const okList = results.filter((r) => r.ok);
const failedList = results.filter((r) => !r.ok);
const outputList = options.includeFailed ? results : okList;

const sourcesValue = outputList.map((r) => `${r.id}|${r.name}|${r.base}`).join(",");

if (options.json) {
  console.log(
    JSON.stringify(
      {
        ok: okList.map(({ id, name, base, count }) => ({ id, name, base, count })),
        failed: failedList.map(({ id, base, reason }) => ({ id, base, reason })),
        gatewaySources: sourcesValue,
      },
      null,
      2,
    ),
  );
} else {
  console.log("\n===== 探测报告 =====");
  for (const r of results) {
    console.log(r.ok ? `✅ ${r.id.padEnd(16)} ${r.name}  (${r.count} 条/页, 例: ${r.sample})` : `❌ ${r.id.padEnd(16)} ${r.base}  — ${r.reason}`);
  }
  console.log(`\n统计: 可用 ${okList.length} / 失败 ${failedList.length} / 候选 ${results.length}`);
  console.log("\n===== 写入 gateway/example.env（或部署环境变量）=====");
  console.log(`GATEWAY_SOURCES=${sourcesValue}`);
  if (!options.includeFailed && failedList.length > 0) {
    console.log("\n（失败的源未包含，加 --include-failed 可全部包含）");
  }
}
