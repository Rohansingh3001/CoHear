const RELEASE_PREFIX = "https://github.com/Rohansingh3001/CoHear/releases/";
const API_URL = "https://api.github.com/repos/Rohansingh3001/CoHear/releases/latest";

function parseSemver(value) {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return match.slice(1).map((n) => Number(n));
}

function isNewer(candidate, current) {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

function isAllowedUrl(url) {
  return typeof url === "string" && url.startsWith(RELEASE_PREFIX);
}

function evaluateRelease(release, currentVersion) {
  if (!release || typeof release !== "object" || release.draft || release.prerelease) {
    return { current: currentVersion, available: false };
  }
  const tag = typeof release.tag_name === "string" ? release.tag_name.trim() : "";
  if (!isNewer(tag, currentVersion)) {
    return { current: currentVersion, available: false };
  }
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const setup = assets.find(
    (a) =>
      a &&
      typeof a.name === "string" &&
      /-win-x64-setup\.exe$/i.test(a.name) &&
      isAllowedUrl(a.browser_download_url),
  );
  const fallback = isAllowedUrl(release.html_url) ? release.html_url : "";
  const url = setup?.browser_download_url || fallback;
  if (!url) return { current: currentVersion, available: false };
  return {
    current: currentVersion,
    available: true,
    version: tag.replace(/^v/, ""),
    url,
  };
}

async function checkForUpdate(currentVersion, fetcher = fetch) {
  try {
    const res = await fetcher(API_URL, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "CoHear/" + currentVersion,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        current: currentVersion,
        available: false,
        error: "Unable to check for updates (HTTP " + res.status + ").",
      };
    }
    return evaluateRelease(await res.json(), currentVersion);
  } catch {
    return {
      current: currentVersion,
      available: false,
      error: "Could not reach GitHub to check for updates.",
    };
  }
}

module.exports = {
  RELEASE_PREFIX,
  parseSemver,
  isNewer,
  isAllowedUrl,
  evaluateRelease,
  checkForUpdate,
};
