function report(id, handle, rows) {
  const launch = { id, handle, name: handle, body: `Synthetic launch ${id}` };
  const quotes = rows.map(([id, handle, delay, views, quotedId = launch.id]) => ({
    id,
    handle,
    name: handle,
    body: `Synthetic quote ${id}`,
    delay,
    views,
    likes: 0,
    followers: 100,
    quotedId,
  }));
  return { launch, quotes };
}

// Each call owns its data, including the independent copy of the first import.
export function makeCorpus() {
  const first = report("100", "orbit", [
    ["109", "alex", 30, 200],
    ["108", "bea", 10, 90],
    ["102", "alex", 10, 100],
    ["108", "bea", 10, 90],
    ["104", "orbit", 1, 9999],
    ["105", "elsewhere", 2, 9999, "200"],
    ["106", "cam", 0, 0],
  ]);
  const second = report("200", "orbit", [["201", "alex", 50, 900]]);
  const third = report("300", "prism", [["301", "alex", 90, 400]]);
  return {
    first,
    repeat: structuredClone(first),
    second,
    third,
    empty: report("400", "prism", []),
    malformed: [null, {}, { launch: first.launch, quotes: "invalid" }],
  };
}
