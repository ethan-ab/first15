import { postMedia } from "../lib/media.mjs";
import { postLink } from "../site/verify.mjs";

// Print fields for the catalog. Never rewrite a snapshot or substitute quoted media.
const original = postLink(process.argv[2] || "");
if (!original) throw Error("Pass a public X post URL.");
const response = await fetch("https://api.fxtwitter.com/status/" + original.id, {
  redirect: "error",
  signal: AbortSignal.timeout(15000),
});
if (!response.ok) throw Error("Preview lookup failed (HTTP " + response.status + ").");
const { tweet } = await response.json();
if (tweet?.id !== original.id || tweet.author?.screen_name?.toLowerCase() !== original.handle.toLowerCase())
  throw Error("The returned post or author did not match the URL.");
const media = postMedia(tweet);
if (media.poster) {
  if (media.poster.includes("/tweet_video_thumb/") && !media.video)
    throw Error("The GIF is missing its MP4.");
  console.log(JSON.stringify({ ...media, imageSource: "fx" }, null, 2));
} else {
  if (tweet.media?.all?.length || tweet.media?.videos?.length || tweet.media?.photos?.length)
    throw Error("No usable preview for the attached media. Review the original post.");
  const body = tweet.text?.trim();
  if (!body) throw Error("No attachment or text found. Review the original post.");
  console.log(JSON.stringify({ poster: null, body }, null, 2));
}
