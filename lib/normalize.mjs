function object(value, path) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${path} must be an object`);
  }
}

function id(value, path) {
  if (typeof value !== "string" || !/^[0-9]{1,22}$/.test(value)) {
    throw new TypeError(`${path} must be a string of 1–22 decimal digits`);
  }
  return value;
}

function text(value, path) {
  if (typeof value !== "string") throw new TypeError(`${path} must be a string`);
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "").trim();
}

function post(value, path) {
  object(value, path);
  const postId = id(value.id, `${path}.id`);
  const handle = typeof value.handle === "string" ? value.handle.trim().replace(/^@/, "") : "";
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) {
    throw new TypeError(`${path}.handle must be an X handle (1–15 letters, digits or underscores)`);
  }
  return {
    id: postId,
    handle,
    name: text(value.name, `${path}.name`),
    body: text(value.body, `${path}.body`),
  };
}

export function normalize(input, { allowMissingFollowers = false } = {}) {
  object(input, "report");
  if (!Array.isArray(input.quotes)) throw new TypeError("quotes must be an array");
  if (input.quotes.length > 5000) throw new RangeError("quotes cannot exceed 5000 entries");

  const launch = post(input.launch, "launch");
  for (const key of ["views", "likes", "quoteCount", "repostCount"]) {
    if (!Object.hasOwn(input.launch, key)) continue;
    if (!Number.isSafeInteger(input.launch[key]) || input.launch[key] < 0)
      throw new TypeError("Invalid launch." + key);
    launch[key] = input.launch[key];
  }
  for (const key of ["title", "createdAt"]) {
    if (Object.hasOwn(input.launch, key)) launch[key] = text(input.launch[key], `launch.${key}`);
  }

  const seen = new Set([launch.id]);
  const quotes = [];
  for (const [index, raw] of input.quotes.entries()) {
    const path = `quotes[${index}]`;
    const quote = post(raw, path);
    if (Object.hasOwn(raw, "quotedId")) {
      quote.quotedId = id(raw.quotedId, `${path}.quotedId`);
      if (quote.quotedId !== launch.id) continue;
    }
    if (seen.has(quote.id) || quote.handle.toLowerCase() === launch.handle.toLowerCase()) continue;

    for (const key of ["delay", "likes", "views", "followers"]) {
      if (key === "followers" && allowMissingFollowers && raw[key] === null) {
        quote[key] = null;
        continue;
      }
      if (!Number.isSafeInteger(raw[key]) || raw[key] < 0) {
        throw new TypeError(`${path}.${key} must be a nonnegative finite integer`);
      }
      quote[key] = raw[key];
    }
    if (Object.hasOwn(raw, "verified")) {
      if (typeof raw.verified !== "boolean") throw new TypeError(`${path}.verified must be a boolean`);
      quote.verified = raw.verified;
    }
    seen.add(quote.id);
    quotes.push(quote);
  }
  quotes.sort((a, b) => a.delay - b.delay);
  return { launch, quotes };
}
