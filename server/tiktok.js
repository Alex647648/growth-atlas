import {
  resolveAccount,
  parseEmbed,
  itemRow,
  download,
  n,
  clean,
  check,
  bioUrl,
} from "../collector/lib/tiktok.js";
export {
  parseInput,
  resolveAccount,
  parseEmbed,
  itemRow,
  products,
} from "../collector/lib/tiktok.js";
export async function collect(link, progress = () => {}, known = [], onView) {
  progress("解析 TikTok 链接");
  const { handle: h, item } = await resolveAccount(link);
  const canonical = "https://www.tiktok.com/@" + h;
  progress("读取公开主页与作品选样");
  const getJson = async (url) => {
    let response = JSON.parse(await download(url));
    if (response.code !== 0) throw Error("索引不可用");
    return response.data;
  };
  const [official, index] = await Promise.allSettled([
    download("https://www.tiktok.com/embed/@" + h).then((html) =>
      parseEmbed(html, h),
    ),
    getJson(
      "https://www.tikwm.com/api/user/info/?unique_id=" + encodeURIComponent(h),
    ),
  ]);
  const embed = official.value,
    info = index.value;
  if (official.reason?.message === "账号不可公开采集") throw official.reason;
  let user = embed?.user || info?.user;
  check(user, h);
  if (info?.user) check(info.user, h);
  if (embed && info && String(user.id) !== String(info.user.id))
    throw Error("来源账号 ID 不一致，已停止采集");
  const profile = info?.user,
    posts = embed?.posts || [],
    warnings = [];
  if (onView) {
    const { materialize } = await import("./profile.js");
    await onView(materialize(embed, info));
  }
  const pool = new Map(posts.map((p) => [p.id, p]));
  if (item && !pool.has(item)) pool.set(item, { id: item });
  if (!embed) warnings.push("TikTok 未返回公开选样，已尝试按旧档案原帖复查。");
  if (!profile) warnings.push("第三方账号索引不可用，简介外链可能缺失。");
  if (!posts.length)
    for (const p of known.find(
      (a) =>
        a.platform.toLowerCase() === "tiktok" && a.handle.toLowerCase() === h,
    )?.posts || []) {
      let id = p.url.match(/\/(?:video|photo)\/(\d{10,25})/)?.[1];
      if (p.group === "近期" && id && pool.size < 10) pool.set(id, { id });
    }
  const samples = [];
  let errors = 0,
    i = 0;
  for (const p of pool.values()) {
    progress("核验作品与商品卡 " + ++i + " / " + pool.size);
    let d;
    if (errors < 2) {
      await new Promise((r) => setTimeout(r, 1050));
      try {
        d = await getJson(
          "https://www.tikwm.com/api/?url=" +
            encodeURIComponent(canonical + "/video/" + p.id),
        );
        errors = 0;
      } catch {
        errors++;
      }
    }
    const row = itemRow(p, d, user);
    if (row.detail || row.views != null) samples.push(row);
  }
  if (!samples.length && onView) return { profileOnly: true };
  if (!samples.length)
    throw Error(
      "本次未取得可核实作品，未覆盖旧档案。请稍后重试或核查账号公开状态。",
    );
  if (samples.some((p) => !p.detail))
    warnings.push(
      "部分作品仅有主页约数和文案，缺失的互动、时长及商品卡保持未知。",
    );
  return {
    handle: h,
    uid: String(user.id),
    name: clean(user.nickname, 140) || h,
    bio: clean(user.signature),
    link: bioUrl(profile?.bioLink?.link),
    followers: n(user.followerCount) ?? n(info?.stats?.followerCount),
    likes: n(user.heartCount) ?? n(info?.stats?.heartCount),
    published: n(info?.stats?.videoCount),
    url: canonical,
    samples,
    warnings,
    origin: embed ? "TikTok 创作者嵌入页" : "原帖复查",
    stamp: new Date().toISOString(),
  };
}
