const EASTERN_TIME_ZONE = 'America/New_York';

const easternDateTime = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
  timeZone: EASTERN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function partsAt(timestamp) {
  const parts = Object.fromEntries(easternDateTime.formatToParts(new Date(timestamp))
    .filter((part) => part.type !== 'literal')
    .map((part) => [part.type, Number(part.value)]));
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second
  };
}

// Simkl's daily quota resets at midnight in US Eastern time. Convert that
// local wall-clock time to UTC without assuming a fixed EST/EDT offset.
export function nextSimklQuotaResetAt(now = Date.now()) {
  const current = partsAt(now);
  const targetWallClock = Date.UTC(current.year, current.month - 1, current.day + 1);
  let candidate = targetWallClock;

  // Correct the UTC guess using the timezone's actual offset at the target.
  // Midnight is not in the DST transition gap/overlap in America/New_York.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = partsAt(candidate);
    const representedAsUtc = Date.UTC(
      local.year, local.month - 1, local.day,
      local.hour, local.minute, local.second
    );
    const correction = targetWallClock - representedAsUtc;
    candidate += correction;
    if (correction === 0) break;
  }

  return candidate;
}