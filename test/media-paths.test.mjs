import { test } from "node:test";
import assert from "node:assert/strict";
import { isClip, isMediaPair, postMedia } from "../lib/media.mjs";

const id = "2131086727007600640";
const other = "2131086727007600641";
const poster = `https://pbs.twimg.com/ext_tw_video_thumb/${id}/pu/img/frame.jpg`;
const video = `https://video.twimg.com/ext_tw_video/${id}/pu/vid/avc1/1280x720/clip-1.mp4?tag=12`;

test("the optional pu segment is specific to X ext_tw_video paths", () => {
  assert.ok(isClip(video));
  assert.ok(isClip(video.replace("/pu/vid/avc1/", "/vid/")));
  for (const invalid of [
    video.replace("ext_tw_video", "amplify_video"),
    video.replace("/pu/", "/pu/pu/"),
    video.replace("/pu/", "/../"),
    video.replace("/pu/", "/pu%2F"),
    video.replace("avc1", "av1"),
    video.replace(id, "abc"),
    video.replace("twimg.com", "twimg.com.example.org"),
    video + "&extra=1",
    video + "#fragment",
  ]) assert.equal(isClip(invalid), false, invalid);
});

test("X video IDs match exactly, even beyond safe integer precision", () => {
  const amplifyPoster = poster.replace("ext_tw", "amplify").replace("/pu/", "/");
  const amplifyVideo = video.replace("ext_tw", "amplify").replace("/pu/", "/");
  for (const [image, clip] of [[poster, video], [amplifyPoster, amplifyVideo]]) {
    assert.ok(isMediaPair(image, clip));
    assert.equal(isMediaPair(image, clip.replace(id, other)), false);
    assert.equal(isMediaPair(image, clip.replace(id, id + "1")), false);
    assert.equal(isMediaPair(image, clip + "&extra=1"), false);
  }
  assert.equal(isMediaPair(poster, amplifyVideo), false);
  assert.ok(isMediaPair("https://pbs.twimg.com/media/unrelated.jpg", video));
  assert.ok(isMediaPair("https://kuchi-media.kalarislabs.com/previews/launch.jpg", video));
});

test("GIF thumbnails require the same tweet_video stem", () => {
  const image = "https://pbs.twimg.com/tweet_video_thumb/Gif-1.jpg";
  const clip = "https://video.twimg.com/tweet_video/Gif-1.mp4?tag=12";
  assert.ok(isMediaPair(image, clip));
  const mismatch = clip.replace("Gif-1", "Gif-12");
  assert.equal(isMediaPair(image, mismatch), false);
  const gif = { type: "gif", thumbnail_url: image, url: mismatch };
  assert.deepEqual(postMedia({ media: { all: [gif] } }), { poster: image });
  assert.equal(isMediaPair(image, video), false);
  assert.equal(isMediaPair(poster, clip), false);
});

test("postMedia discards mismatched clips before selecting a rendition", () => {
  const asset = { type: "video", thumbnail_url: poster + "?name=small", url: video.replace(id, other) };
  const pick = (...variants) => postMedia({ media: { videos: [{ ...asset, variants }] } });
  const hd = video.replace("1280x720", "1920x1080");
  assert.deepEqual(pick(), { poster });
  assert.deepEqual(pick({ url: hd }), { poster, video: hd });
  assert.deepEqual(pick({ url: hd }, { url: video }), { poster, video });
});
