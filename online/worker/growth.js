const dayMs = 86400000;
function point(card, clips) {
  const selected = clips.some((x) => x.featured)
    ? clips.filter((x) => x.featured)
    : clips;
  return {
    stamp: card.stamp,
    followers: card.followers,
    likes: card.likes,
    total: card.total,
    link: card.link || "",
    views: Object.fromEntries(
      selected
        .filter((p) => Number.isFinite(p.views))
        .map((p) => [p.id, p.views]),
    ),
  };
}
export function movement(now, base) {
  if (!base) return null;
  const diff = (k) =>
    Number.isFinite(now[k]) && Number.isFinite(base[k])
      ? now[k] - base[k]
      : null;
  const pairs = Object.entries(now.views).filter(([id]) =>
    Number.isFinite(base.views[id]),
  );
  return {
    since: base.stamp,
    followers: diff("followers"),
    likes: diff("likes"),
    added: diff("total"),
    matched: pairs.length,
    views: pairs.length
      ? pairs.reduce((s, [id, n]) => s + n - base.views[id], 0)
      : null,
  };
}
export function measure(card, entry, prior, old, warnings = []) {
  const base = prior && point(prior, old.clips);
  const now = point(card, entry.clips);
  if (warnings.some((x) => x.includes("沿用上次粉丝"))) now.followers = null;
  if (warnings.some((x) => x.includes("沿用上次获赞"))) now.likes = null;
  if (base && old.daily?.at(-1)?.stamp === base.stamp) {
    base.followers = old.daily.at(-1).followers;
    base.likes = old.daily.at(-1).likes;
  }
  const daily = new Map();
  for (const x of [...(old?.daily || []), base, now].filter((x) => x?.stamp))
    daily.set(x.stamp.slice(0, 10), x);
  const series = [...daily.values()].slice(-45);
  entry.daily = series;
  const prev = movement(now, base);
  const windows = {};
  for (const days of [1, 7, 30]) {
    const target = Date.parse(now.stamp) - days * dayMs;
    const best = series
      .slice(0, -1)
      .sort(
        (a, b) =>
          Math.abs(Date.parse(a.stamp) - target) -
          Math.abs(Date.parse(b.stamp) - target),
      )[0];
    windows[days] =
      best &&
      Math.abs(Date.parse(best.stamp) - target) <=
        (days === 1 ? 0.25 : 1) * dayMs
        ? movement(now, best)
        : null;
  }
  const alerts = [];
  if (base) {
    if (card.link && card.link !== base.link)
      alerts.push(base.link ? "主页外链变化" : "新增主页外链");
    if (
      prev.followers >= Math.max(100, base.followers * 0.05) &&
      base.followers != null
    )
      alerts.push("粉丝快速增长");
    const hot = Object.entries(now.views).filter(
      ([id, v]) =>
        v >= Math.max(100000, (prior.mid || 0) * 3) &&
        (base.views[id] == null
          ? !old.clips.some((x) => x.id === id)
          : v - base.views[id] >= 50000),
    );
    if (hot.length) alerts.push(hot.length + " 条作品起量");
  }
  const missing = [];
  for (const [key, title] of Object.entries({
    followers: "粉丝",
    likes: "获赞",
    following: "关注",
    published: "作品总数",
  }))
    if (card[key] == null) missing.push(title);
  if (!entry.avatar) missing.push("头像");
  const covers = entry.clips.filter((x) => x.pic).length;
  const details = entry.clips.filter((x) => x.detail).length;
  return {
    windows,
    prev,
    alerts,
    missing,
    covers,
    details,
    warnings,
    days: series.length,
    trend: series.map((x) => [x.stamp, x.followers]),
  };
}
