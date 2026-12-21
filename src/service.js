const token = document.querySelector('meta[name="atlas-service"]')?.content;
export const hosted = token === "sites";
export const privateSite = hosted
  ? location.origin
  : document.querySelector('meta[name="atlas-site"]')?.content;
async function cloud(path, data) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    cache: "no-store",
    headers: { "x-atlas-view": "1", "content-type": "application/json" },
    body: JSON.stringify(data || {}),
    signal: AbortSignal.timeout(path === "collect" ? 80000 : 45000),
  });
  if (response.status === 403 || response.status === 401)
    throw Error("此工作区仅限所有者登录。");
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "读取失败");
  return payload;
}
export const live = !!token;
export const localURL = "http://127.0.0.1:46197/";
export function mediaPath(handle, id, action = "picture") {
  return (
    "/media/" +
    encodeURIComponent(handle.toLowerCase().replace(/^@/, "")) +
    "/" +
    encodeURIComponent(id) +
    "/" +
    action
  );
}
export async function readMedia(handle, id, uid) {
  if (hosted) {
    if (!uid) throw Error("无已核验账号");
    const media = await cloud("play", { uid, clip: id });
    return {
      ...media,
      photo: !!media.photos?.length,
      frames: media.photos?.length || 0,
    };
  }
  const response = await fetch(mediaPath(handle, id, "data"), {
    headers: { "x-atlas": token },
    signal: AbortSignal.timeout(21000),
  });
  if (!response.ok) throw Error("详情不可用");
  return response.json();
}
export async function request(path, data) {
  if (hosted)
    return cloud(path === "collect" ? "collect" : "studio/" + path, data);
  const response = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    cache: "no-store",
    headers: { "x-atlas": token, "content-type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(path === "sync" ? 105000 : 16000),
  });
  if (response.status === 403) throw Error("本机服务已重启，请刷新页面。");
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "本机服务暂不可用");
  return payload;
}
