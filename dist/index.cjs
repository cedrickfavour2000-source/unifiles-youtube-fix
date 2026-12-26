var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.js
var index_exports = {};
__export(index_exports, {
  browse: () => browse,
  details: () => details,
  parsePage: () => parsePage,
  parsePlayback: () => parsePlayback,
  related: () => related,
  resolve: () => resolve
});
module.exports = __toCommonJS(index_exports);
var fail = (code, message) => {
  throw Object.assign(new Error(message), { code });
};
var videoId = (id) => {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) fail("invalid_path", "YouTube video ID");
};
function text(value) {
  const result = value?.content ?? value?.simpleText ?? value?.runs?.map((r) => r.text ?? "").join("");
  return result || null;
}
function field(value, key) {
  if (!value || typeof value !== "object") return null;
  if (Object.hasOwn(value, key)) return value[key];
  for (const child of Object.values(value)) {
    const found = field(child, key);
    if (found != null) return found;
  }
  return null;
}
function thumbnail(value) {
  const list = value?.thumbnails ?? value?.sources ?? value?.image?.sources ?? value?.thumbnailViewModel?.image?.sources ?? value?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ?? value?.primaryThumbnail?.thumbnailViewModel?.image?.sources;
  const url = (list ?? field(value, "thumbnails") ?? field(value, "sources"))?.at(-1)?.url;
  return typeof url === "string" && url.startsWith("https://") ? url : null;
}
function duration(value) {
  if (typeof value !== "string" || !/^\d+(?::\d+)+$/.test(value)) return null;
  const ms = value.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1e3;
  return Number.isSafeInteger(ms) ? ms : null;
}
function expiresAt(url) {
  const seconds = Number(/[?&]expire=(\d+)/.exec(url)?.[1]);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds * 1e3 : null;
}
var artworkAspect = (video, artwork) => video || artwork?.includes("/hq720.") ? "wide" : "square";
function captions(data) {
  const tracks = data.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const seen = /* @__PURE__ */ new Set();
  const files = [];
  for (const track of tracks) {
    const title = text(track.name) ?? track.languageCode;
    if (typeof track.baseUrl !== "string" || !title || seen.has(title) || files.length >= 64) continue;
    seen.add(title);
    files.push({ title, language: track.languageCode ?? null, url: `${track.baseUrl}&fmt=vtt` });
  }
  return files;
}
function renderer(value, source, index) {
  const modern = value.contentType?.startsWith("LOCKUP_CONTENT_TYPE_");
  const meta = value.metadata?.lockupMetadataViewModel;
  const title = text(modern ? meta?.title : value.title);
  if (!title) return null;
  const video = modern ? value.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" ? value.contentId : null : value.videoId;
  const playlist = modern ? /_(PLAYLIST|STATION)$/.test(value.contentType) ? value.contentId : null : value.playlistId;
  const id = video ?? (playlist ? `VL${playlist}` : value.channelId);
  if (!id) return null;
  const subtitle = modern ? text(meta?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text) : text(value.ownerText ?? value.shortBylineText ?? value.longBylineText);
  const channel = subtitle?.replace(/ - Topic$/, "") ?? null;
  const artwork = thumbnail((modern ? value.contentImage : value.thumbnail) ?? value);
  return {
    id: `${id}:${index}`,
    reference: { sourceInstanceId: source, itemId: id },
    title,
    kind: video ? "video" : playlist ? "collection" : "artist",
    playbackModes: video ? ["video", "audio"] : [],
    subtitle: channel,
    artist: video ? channel : null,
    artwork,
    artworkAspect: artworkAspect(video, artwork),
    playable: !!video,
    resumePositionMs: 0,
    durationMs: duration(text(value.lengthText)) ?? duration(text(value.thumbnailOverlays?.find((o) => o.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer?.text ?? field(value, "thumbnailOverlayTimeStatusRenderer")?.text)) ?? duration(value.thumbnailOverlays?.find((o) => o.thumbnailOverlayBadgeViewModel)?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.text ?? field(value, "thumbnailBadgeViewModel")?.text)
  };
}
var rowKeys = ["videoRenderer", "gridVideoRenderer", "compactVideoRenderer", "playlistVideoRenderer", "playlistPanelVideoRenderer", "playlistRenderer", "gridPlaylistRenderer", "channelRenderer", "gridChannelRenderer", "lockupViewModel"];
function collect(value, source, items) {
  if (!value || typeof value !== "object" || items.length >= 500) return;
  for (const key of rowKeys) {
    if (!value[key]) continue;
    const item = renderer(value[key], source, items.length);
    if (item) items.push(item);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (!["menu", "trackingParams", "frameworkUpdates", "header"].includes(key)) collect(child, source, items);
  }
}
function collectShelves(value, source, items, sections, offset) {
  if (!value || typeof value !== "object" || items.length >= 500 || sections.length >= 40) return;
  const shelf = value.richShelfRenderer ?? value.shelfRenderer;
  if (shelf) {
    const start = items.length;
    collect(shelf.contents ?? shelf.content, source, items);
    if (items.length > start) sections.push({ title: text(shelf.title) ?? "Explore", itemIds: items.slice(start).map((item, i) => `${item.reference.itemId}:${offset + start + i}`) });
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (!["menu", "trackingParams", "frameworkUpdates", "header"].includes(key)) collectShelves(child, source, items, sections, offset);
  }
}
function continuationToken(data) {
  const direct = data?.nextContinuationData?.continuation ?? data?.continuationCommand?.token;
  if (typeof direct === "string" && direct) return direct;
  for (const end of data?.onResponseEnd ?? []) {
    const contents = end?.continuationContents;
    if (!contents || typeof contents !== "object") continue;
    for (const value of Object.values(contents)) {
      if (typeof value?.continuation === "string" && value.continuation) return value.continuation;
    }
  }
  const item = data?.contents?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
  if (typeof item === "string" && item) return item;
  return field(data, "nextContinuationData")?.continuation ?? field(data, "continuationCommand")?.token;
}
function parsePage({ data, sourceInstanceId, parent = null, query = null, cursor = null, offset = 0 }) {
  if (data.error) fail("connection_failed", `YouTube catalog error ${data.error.code}`);
  const items = [];
  const sections = [];
  if (parent === null && query === null) collectShelves(data, sourceInstanceId, items, sections, offset);
  if (!sections.length) collect(data, sourceInstanceId, items);
  items.forEach((item, i) => {
    item.id = `${item.reference.itemId}:${offset + i}`;
  });
  const token = continuationToken(data);
  return { items, sections, nextCursor: token ? JSON.stringify({ parent, query, token, offset: offset + items.length }) : null };
}
var browseCache = /* @__PURE__ */ new Map();
var BROWSE_TTL_MS = 3e4;
function browseCacheKey(sourceInstanceId, parent, query, cursor) {
  return `${hostKey()}|${sourceInstanceId ?? ""}|${parent ?? ""}|${query ?? ""}|${cursor ?? ""}`;
}
function browseCacheHit(key) {
  const hit = browseCache.get(key);
  if (!hit) return null;
  if (hit.expires > Date.now()) return JSON.parse(hit.json);
  browseCache.delete(key);
  return null;
}
function browseCacheStore(key, page) {
  if (browseCache.size >= 32) {
    const now = Date.now();
    for (const [k, v] of browseCache) if (v.expires > now) browseCache.delete(k);
    while (browseCache.size >= 32) browseCache.delete(browseCache.keys().next().value);
  }
  browseCache.set(key, { expires: Date.now() + BROWSE_TTL_MS, json: JSON.stringify(page) });
}
async function browse({ sourceInstanceId, parent = null, query = null, cursor = null }) {
  if (!query?.trim()) query = null;
  const endpoint = query !== null ? "search" : parent?.startsWith("related:") ? "next" : "browse";
  let body, offset = 0;
  if (cursor !== null) {
    if (cursor.length > 32768) fail("invalid_path", "YouTube cursor too large");
    let parsed;
    try {
      parsed = JSON.parse(cursor);
    } catch {
      fail("invalid_path", "Invalid YouTube cursor");
    }
    if (!parsed || parsed.parent !== parent || parsed.query !== query) fail("invalid_path", "YouTube cursor belongs to another query");
    offset = parsed.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1e6 || typeof parsed.token !== "string") fail("invalid_path", "YouTube pagination limit");
    body = { continuation: parsed.token };
  } else if (query !== null) {
    if (query.length > 1e3) fail("invalid_path", "Search query too long");
    body = { query };
  } else if (parent?.startsWith("related:")) {
    const id = parent.slice(8);
    videoId(id);
    body = { videoId: id, playlistId: `RD${id}` };
  } else {
    const id = parent ?? "UC-9-kyTW8ZkZNDHQJ6FgpwQ";
    if (id.length > 512 || !/^[A-Za-z0-9_-]*$/.test(id)) fail("invalid_path", "YouTube collection ID");
    body = { browseId: id };
  }
  body.context = { client: { clientName: "WEB", clientVersion: "2.20261028.01.00", hl: "en", gl: "US" } };
  const cacheKey = browseCacheKey(sourceInstanceId, parent, query, cursor);
  const cached = browseCacheHit(cacheKey);
  if (cached) return cached;
  const data = await host.http.json({
    url: `https://www.youtube.com/youtubei/v1/${endpoint}`,
    method: "POST",
    headers: { "Content-Type": "application/json", "Origin": "https://www.youtube.com" },
    body: JSON.stringify(body)
  });
  const page = parsePage({ data, sourceInstanceId, parent, query, cursor, offset });
  browseCacheStore(cacheKey, page);
  return page;
}
function videoFormats(data, options = {}) {
  if (options.videoCodecs?.length && !options.videoCodecs.includes("h264") || options.audioCodecs?.length && !options.audioCodecs.includes("aac") || options.containers?.length && !options.containers.includes("mp4")) return [];
  return (data.streamingData?.formats ?? []).filter((f) => typeof f.url === "string" && typeof f.audioQuality === "string" && f.mimeType?.startsWith("video/mp4") && f.mimeType.includes("avc1.") && f.mimeType.includes("mp4a.") && (!options.maxBitrateKbps || (f.bitrate ?? 0) <= options.maxBitrateKbps * 1e3)).sort((a, b) => (b.height ?? 0) - (a.height ?? 0) || (b.bitrate ?? 0) - (a.bitrate ?? 0));
}
function parsePlayback({ data, options = {} }) {
  const status = data.playabilityStatus?.status;
  if (status === "LOGIN_REQUIRED") fail("authentication_failed", "YouTube requires sign-in for this item or network");
  if (status !== "OK") fail("unsupported", "This YouTube item is unavailable for playback");
  if (options.mode && !["audio", "video"].includes(options.mode)) fail("invalid_path", "Unknown playback mode");
  if (options.mode === "video") {
    const formats = videoFormats(data, options);
    const format2 = options.mediaIndex ? formats.find((f) => f.itag === options.mediaIndex) : formats[0];
    if (!format2) fail("unsupported", "YouTube did not provide a compatible video stream with audio at this quality");
    const seconds2 = Number(data.videoDetails?.lengthSeconds);
    return {
      url: format2.url,
      mimeType: "video/mp4",
      durationMs: Number.isFinite(seconds2) && seconds2 >= 0 ? seconds2 * 1e3 : null,
      canDownload: false,
      expiresAt: expiresAt(format2.url),
      subtitles: captions(data)
    };
  }
  const audio = (data.streamingData?.adaptiveFormats ?? []).filter((f) => f.mimeType?.startsWith("audio/mp4") && typeof f.url === "string" && f.audioTrack?.audioIsDefault !== false);
  let format = audio.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
  if (!format) format = (data.streamingData?.formats ?? []).filter((f) => typeof f.url === "string" && typeof f.audioQuality === "string" && f.mimeType?.startsWith("video/mp4") && f.mimeType.includes("mp4a.")).sort((a, b) => (a.bitrate ?? Number.MAX_SAFE_INTEGER) - (b.bitrate ?? Number.MAX_SAFE_INTEGER))[0];
  if (!format) fail("unsupported", "YouTube did not provide a supported direct audio stream");
  const seconds = data.videoDetails?.lengthSeconds;
  const ms = typeof seconds === "string" && /^\d+$/.test(seconds) ? Number(seconds) * 1e3 : null;
  return {
    url: format.url,
    mimeType: format.mimeType.split(";")[0],
    durationMs: Number.isSafeInteger(ms) ? ms : null,
    canDownload: true,
    expiresAt: expiresAt(format.url)
  };
}
var PLAYER_CLIENTS = [
  {
    label: "VIS",
    directOk: true,
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
    id: 101,
    client: { clientName: "VISIONOS", clientVersion: "1.02", deviceMake: "Apple", deviceModel: "RealityDevice17,1", osName: "visionOS", osVersion: "26.5.23O471" }
  },
  {
    label: "VR",
    ua: "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
    id: 28,
    client: { clientName: "ANDROID_VR", clientVersion: "1.65.10", deviceMake: "Oculus", deviceModel: "Quest 3", androidSdkVersion: 32, osName: "Android", osVersion: "12L" }
  },
  {
    label: "IOS",
    ua: "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    id: 5,
    client: { clientName: "IOS", clientVersion: "21.26.4", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.2.22D82" }
  },
  {
    label: "AND",
    ua: "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip",
    id: 3,
    client: { clientName: "ANDROID", clientVersion: "21.26.364", androidSdkVersion: 30, osName: "Android", osVersion: "11" }
  },
  {
    label: "TV",
    ua: "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version",
    id: 75,
    client: { clientName: "TVHTML5_SIMPLY", clientVersion: "1.0" }
  },
  {
    label: "MWEB",
    ua: "Mozilla/5.0 (iPad; CPU OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1,gzip(gfe)",
    id: 2,
    client: { clientName: "MWEB", clientVersion: "2.20260708.05.00" }
  }
];
var hostIds = /* @__PURE__ */ new WeakMap();
var hostSeq = 0;
function hostKey() {
  try {
    const h = host;
    if (h && (typeof h === "object" || typeof h === "function")) {
      let id = hostIds.get(h);
      if (!id) {
        id = ++hostSeq;
        hostIds.set(h, id);
      }
      return id;
    }
  } catch (_) {
  }
  return 0;
}
function pruneCache(map, now) {
  for (const [key, entry] of map) if (entry.expires > now) map.delete(key);
  while (map.size > 120) map.delete(map.keys().next().value);
}
var cachedVisitor = null;
var visitorPromise = null;
async function visitorData() {
  if (cachedVisitor !== null) return cachedVisitor || null;
  if (visitorPromise) return visitorPromise;
  visitorPromise = (async () => {
    try {
      const request = host.http.json({
        url: "https://www.youtube.com/youtubei/v1/visitor_id",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20260708.00.00", hl: "en", gl: "US" } } })
      });
      const data = typeof setTimeout === "function" ? await Promise.race([request, new Promise((done) => setTimeout(() => done(null), 3e3))]) : await request;
      const v = data?.responseContext?.visitorData;
      if (typeof v === "string" && v.length < 512) cachedVisitor = v;
    } catch (_) {
    }
    if (cachedVisitor === null) cachedVisitor = "";
    return cachedVisitor || null;
  })();
  return visitorPromise;
}
async function fetchPlayer(itemId, entry, visitor) {
  const headers = { "Content-Type": "application/json", "User-Agent": entry.ua };
  const client = { ...entry.client, hl: "en", gl: "US" };
  if (visitor) client.visitorData = visitor;
  return host.http.json({
    url: "https://www.youtube.com/youtubei/v1/player",
    method: "POST",
    headers,
    body: JSON.stringify({
      context: { client },
      videoId: itemId,
      contentCheckOk: true,
      racyCheckOk: true,
      playbackContext: { contentPlaybackContext: { html5Preference: "HTML5_PREF_WANTS" } }
    })
  });
}
var PLAYER_TTL_MS = 5 * 60 * 1e3;
var playerFetchCache = /* @__PURE__ */ new Map();
function fetchPlayerCached(itemId, entry, visitor) {
  const now = Date.now();
  const key = `${hostKey()}|${itemId}|${entry.label}|${visitor || ""}`;
  const hit = playerFetchCache.get(key);
  if (hit && hit.expires > now) return hit.promise;
  pruneCache(playerFetchCache, now);
  const promise = fetchPlayer(itemId, entry, visitor);
  playerFetchCache.set(key, { expires: now + PLAYER_TTL_MS, promise });
  promise.catch(() => {
    if (playerFetchCache.get(key)?.promise === promise) playerFetchCache.delete(key);
  });
  return promise;
}
function hlsFallback(data) {
  const url = data?.streamingData?.hlsManifestUrl;
  if (data?.playabilityStatus?.status !== "OK" || typeof url !== "string") return null;
  const seconds = data.videoDetails?.lengthSeconds;
  const ms = typeof seconds === "string" && /^\d+$/.test(seconds) ? Number(seconds) * 1e3 : null;
  return { url, mimeType: "application/x-mpegURL", durationMs: Number.isSafeInteger(ms) ? ms : null, canDownload: false, expiresAt: null };
}
function shortReason(data, error) {
  if (error && !data) return "NET";
  const st = data?.playabilityStatus?.status ?? "NONE";
  const r = String(data?.playabilityStatus?.reason ?? "");
  if (/bot/i.test(r)) return "BOT";
  return { OK: "NOLINK", LOGIN_REQUIRED: "LOGIN", UNPLAYABLE: "UNPLAY", ERROR: "ERR", AGE_CHECK_REQUIRED: "AGE" }[st] ?? st.slice(0, 8);
}
async function counterparts(itemId) {
  try {
    const data = await host.http.json({
      url: "https://music.youtube.com/youtubei/v1/next",
      method: "POST",
      headers: { "Content-Type": "application/json", "Origin": "https://music.youtube.com" },
      body: JSON.stringify({ videoId: itemId, context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20261028.01.00", hl: "en", gl: "US" } } })
    });
    const found = /* @__PURE__ */ new Set();
    const walk = (o, inCp) => {
      if (!o || typeof o !== "object" || found.size > 3) return;
      if (inCp && typeof o.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(o.videoId) && o.videoId !== itemId) found.add(o.videoId);
      for (const [k, v] of Object.entries(o)) walk(v, inCp || k === "counterpart");
    };
    walk(data, false);
    return [...found].slice(0, 2);
  } catch (_) {
    return [];
  }
}
async function attempt(entry, itemId, visitor, parse, notes, state) {
  let data = null;
  try {
    data = await fetchPlayerCached(itemId, entry, visitor);
  } catch (error) {
    notes.push(`${entry.label}:${shortReason(null, error)}`);
    return;
  }
  let direct = null;
  try {
    direct = parse(data);
  } catch (_) {
  }
  if (direct && entry.directOk) {
    state.result = direct;
    return;
  }
  const h = hlsFallback(data);
  if (h && !state.hls) state.hls = h;
  if (direct && !state.lastResort) state.lastResort = direct;
  notes.push(`${entry.label}:${direct ? "POT" : ""}${h ? "HLS" : ""}${!direct && !h ? shortReason(data) : ""}`);
}
async function tryAll(itemId, parse, notes) {
  const state = { result: null, hls: null, lastResort: null };
  const [visEntry] = PLAYER_CLIENTS;
  const visitorPromise2 = visitorData();
  await attempt(visEntry, itemId, null, parse, notes, state);
  if (state.result) return { result: state.result };
  if (state.hls) return { result: state.hls };
  let visitor = null;
  try {
    visitor = await visitorPromise2;
  } catch (_) {
  }
  const wave = [...visitor ? [visEntry] : [], ...PLAYER_CLIENTS.slice(1, 3)];
  await Promise.all(wave.map((entry) => attempt(entry, itemId, visitor, parse, notes, state)));
  if (state.result) return { result: state.result };
  if (state.hls) return { result: state.hls };
  for (const entry of PLAYER_CLIENTS.slice(3)) {
    await attempt(entry, itemId, visitor, parse, notes, state);
    if (state.result) return { result: state.result };
    if (state.hls) return { result: state.hls };
  }
  return { hls: state.lastResort };
}
var resolveCache = /* @__PURE__ */ new Map();
function resolveKey(itemId, options) {
  return `${hostKey()}|${itemId}|${JSON.stringify([options?.mode ?? null, options?.mediaIndex ?? null, options?.maxBitrateKbps ?? null, options?.videoCodecs ?? null, options?.audioCodecs ?? null, options?.containers ?? null])}`;
}
async function resolveCached(key, factory) {
  const now = Date.now();
  const hit = resolveCache.get(key);
  if (hit && hit.expires > now) return { ...await hit.promise };
  pruneCache(resolveCache, now);
  const promise = factory();
  resolveCache.set(key, { expires: now + PLAYER_TTL_MS, promise });
  try {
    return { ...await promise };
  } catch (error) {
    if (resolveCache.get(key)?.promise === promise) resolveCache.delete(key);
    throw error;
  }
}
async function resolveWithFallback(itemId, parse, { music = false } = {}) {
  const notes = [];
  let out = await tryAll(itemId, parse, notes);
  if (out.result) return out.result;
  if (out.hls) return out.hls;
  if (music) {
    for (const alt of await counterparts(itemId)) {
      notes.push("ALT");
      const o = await tryAll(alt, parse, notes);
      if (o.result) return o.result;
      if (o.hls) return o.hls;
    }
  }
  fail("unsupported", `[v4.0.7] ${notes.join(" ")} (BOT=network flagged)`.slice(0, 900));
}
async function firstPlayableData(itemId) {
  const [visEntry] = PLAYER_CLIENTS;
  const visitorPromise2 = visitorData();
  let last = null;
  try {
    const data = await fetchPlayerCached(itemId, visEntry, null);
    last = data;
    if (data?.playabilityStatus?.status === "OK") return data;
  } catch (_) {
  }
  let visitor = null;
  try {
    visitor = await visitorPromise2;
  } catch (_) {
  }
  const wave = [...visitor ? [visEntry] : [], ...PLAYER_CLIENTS.slice(1, 3)];
  const results = await Promise.all(wave.map(async (entry) => {
    try {
      return await fetchPlayerCached(itemId, entry, visitor);
    } catch (_) {
      return null;
    }
  }));
  for (const data of results) {
    if (!data) continue;
    last = data;
    if (data.playabilityStatus?.status === "OK") return data;
  }
  for (const entry of PLAYER_CLIENTS.slice(3)) {
    try {
      const data = await fetchPlayerCached(itemId, entry, visitor);
      if (!data) continue;
      last = data;
      if (data.playabilityStatus?.status === "OK") return data;
    } catch (_) {
    }
  }
  return last ?? {};
}
async function playerData(itemId) {
  videoId(itemId);
  return firstPlayableData(itemId);
}
async function resolve({ itemId, options = {} }) {
  videoId(itemId);
  return resolveCached(resolveKey(itemId, options), () => resolveWithFallback(itemId, (data) => parsePlayback({ data, options })));
}
async function details({ itemId }) {
  const data = await playerData(itemId);
  const seconds = Number(data.videoDetails?.lengthSeconds);
  return {
    title: data.videoDetails?.title ?? "YouTube video",
    summary: data.videoDetails?.shortDescription ?? null,
    durationMs: Number.isFinite(seconds) && seconds >= 0 ? seconds * 1e3 : null,
    versions: videoFormats(data).map((f) => ({ index: f.itag, title: f.qualityLabel ?? `${f.height ?? ""}p`, streams: [] }))
  };
}
async function related({ sourceInstanceId, itemId, cursor = null }) {
  return browse({ sourceInstanceId, parent: `related:${itemId}`, cursor });
}
