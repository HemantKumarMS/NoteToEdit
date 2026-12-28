export function locate(t, text, rev) {
  if (
    rev === t.rev &&
    text.slice(t.offset, t.offset + t.quote.length) === t.quote
  )
    return t.offset;
  let best = -1,
    score = -1;
  for (
    let i = text.indexOf(t.quote);
    i !== -1;
    i = text.indexOf(t.quote, i + 1)
  ) {
    let a = 0,
      b = 0;
    while (a < t.before.length && t.before.at(-1 - a) === text[i - 1 - a]) a++;
    while (b < t.after.length && t.after[b] === text[i + t.quote.length + b])
      b++;
    if (a + b > score) {
      score = a + b;
      best = i;
    } else if (a + b === score) best = -1;
  }
  return score >= Math.min(16, t.before.length + t.after.length) && score > 0
    ? best
    : -1;
}
