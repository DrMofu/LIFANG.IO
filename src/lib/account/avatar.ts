const prefix = "data:image/jpeg;base64,";
const cacheKey = "lifang-avatar";

// The server's opaque revision must match before a cached image is shown.
type AvatarCache = { accountId: string; version: string; photo: string };

export function validPhoto(photo: unknown): photo is string {
  return typeof photo === "string" && photo.length <= prefix.length + 43692
    && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(photo);
}

export function cachedAvatar(): AvatarCache | null {
  try {
    const entry = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
    return entry && typeof entry.version === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(entry.version)
      && validPhoto(entry.photo) ? entry : null;
  } catch { return null; }
}

export function cacheAvatar(accountId: string, version: string | null, photo?: string) {
  try {
    if (photo && version) sessionStorage.setItem(cacheKey, JSON.stringify({ accountId, version, photo }));
    else sessionStorage.removeItem(cacheKey);
  } catch { /* The verified in-memory photo still works without storage. */ }
}

export function avatarPhoto(data: { accountId: string; avatarVersion: string | null; avatar?: string }, cache: AvatarCache | null) {
  if (cache && data.accountId === cache.accountId && data.avatarVersion === cache.version) return cache.photo;
  const photo = data.avatar ? prefix + data.avatar : undefined;
  return validPhoto(photo) ? photo : undefined;
}

export function avatarBody(photo?: string) {
  if (photo === undefined) return null;
  if (!validPhoto(photo)) throw new Error("Invalid avatar");
  return photo.slice(prefix.length);
}
