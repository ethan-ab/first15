// Only direct X attachments. A quote, avatar or link card belongs to another source.
export function isPoster(url) {
  return typeof url === "string" &&
    /^https:\/\/pbs\.twimg\.com\/(?:amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb|media)\/[\w/-]+\.(?:png|jpe?g)$/.test(url);
}

export function isClip(url) {
  return typeof url === "string" &&
    /^https:\/\/video\.twimg\.com\/(?:tweet_video|(?:amplify_video\/\d+|ext_tw_video\/\d+(?:\/pu)?)\/vid\/(?:avc1\/)?\d+x\d+)\/[\w-]+\.mp4(?:\?tag=\d+)?$/.test(url);
}

// Callers validate the poster source separately. Photos and archive previews carry no clip ID.
export function isMediaPair(poster, video) {
  if (typeof poster !== "string" || !isClip(video)) return false;
  const thumb = poster.match(/^https:\/\/pbs\.twimg\.com\/(amplify_video|ext_tw_video)_thumb\/(\d+)\//);
  if (thumb) return video.startsWith(`https://video.twimg.com/${thumb[1]}/${thumb[2]}/`);
  const gif = poster.match(/^https:\/\/pbs\.twimg\.com\/tweet_video_thumb\/([\w-]+)\.(?:png|jpe?g)$/);
  if (gif) return video.split("?")[0] === `https://video.twimg.com/tweet_video/${gif[1]}.mp4`;
  return poster.startsWith("https://pbs.twimg.com/media/") ||
    poster.startsWith("https://kuchi-media.kalarislabs.com/previews/");
}

export function postMedia(post) {
  const media = post?.media;
  const attachments = [media?.all, media?.videos, media?.photos].filter(Array.isArray).flat();
  let still;
  for (const asset of attachments) {
    const photo = asset?.type === "photo";
    if (!photo && asset?.type !== "gif" && asset?.type !== "video") continue;
    const raw = photo ? asset.url : asset.thumbnail_url;
    const poster = typeof raw === "string" && raw.split("?")[0];
    if (!isPoster(poster)) continue;
    still ??= { poster };
    if (photo) continue;
    const variants = [asset.formats, asset.variants].filter(Array.isArray).flat();
    const clips = [asset.url, ...variants.map((v) => v?.url)].filter((url) => isMediaPair(poster, url));
    // Prefer a 720p rendition, keeping the original if there is no matching variant.
    const video = clips.find((url) => /\/\d+x720\//.test(url)) || clips[0];
    if (video) return { poster, video };
  }
  return still || {};
}
