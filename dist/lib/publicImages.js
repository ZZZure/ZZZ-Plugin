import fetch from 'node-fetch';
const requests = new Map();
const failures = new Map();
const inline = new Map();
const queue = [];
let active = 0;
export function imageStats() {
    const now = Date.now();
    return { cached: [...inline.values()].filter(item => item.expires > now).length, active, waiting: queue.length };
}
export function clearImageCache() {
    failures.clear();
    inline.clear();
}
function remember(cache, key, value, limit) {
    if (cache.size >= limit)
        cache.delete(cache.keys().next().value);
    cache.set(key, value);
}
function imageMime(data) {
    const head = data.toString('hex', 0, 12);
    if (head.startsWith('89504e470d0a1a0a'))
        return 'image/png';
    if (head.startsWith('ffd8ff'))
        return 'image/jpeg';
    if (head.startsWith('47494638'))
        return 'image/gif';
    if (head.startsWith('52494646') && head.endsWith('57454250'))
        return 'image/webp';
    if (head.endsWith('6674797061766966'))
        return 'image/avif';
}
async function download(url, size, timeout, direct) {
    if (active >= 8)
        await new Promise(resolve => queue.push(resolve));
    else
        active++;
    try {
        const response = await fetch(url, {
            signal: AbortSignal.timeout(timeout), size, redirect: direct ? 'error' : 'follow', follow: 3
        });
        if (!response.ok)
            return null;
        const bytes = Buffer.from(await response.arrayBuffer());
        return imageMime(bytes) ? bytes : null;
    }
    catch {
        return null;
    }
    finally {
        const next = queue.shift();
        if (next)
            next();
        else
            active--;
    }
}
export function publicImage(url, size = 16 * 1024 * 1024, timeout = 5000, direct = false) {
    const key = [size, timeout, direct, url].join(':');
    if ((failures.get(key) ?? 0) > Date.now())
        return Promise.resolve(null);
    let request = requests.get(key);
    if (!request) {
        request = download(url, size, timeout, direct).then(bytes => {
            if (!bytes)
                remember(failures, key, Date.now() + 30000, 256);
            return bytes;
        }).finally(() => requests.delete(key));
        requests.set(key, request);
    }
    return request;
}
export async function publicIcon(url) {
    const github = /^https:\/\/avatars\.githubusercontent\.com\/u\/\d+\?s=80$/.test(url);
    if (!github && !url.startsWith('https://sdk-webstatic.mihoyo.com/upload/ann/'))
        return '';
    return inlineImage(url, github ? 262144 : 1048576, github ? 2000 : 3000);
}
export async function battleIcon(url) {
    if (!url || !/^https:\/\/(?:[a-z0-9-]+\.)+(?:mihoyo|hoyoverse|hoyolab)\.com\//i.test(url))
        return '';
    return inlineImage(url, 2 * 1024 * 1024, 2800);
}
async function inlineImage(url, size, timeout) {
    const cached = inline.get(url);
    if (cached && cached.expires > Date.now())
        return cached.value;
    const bytes = await publicImage(url, size, timeout, true);
    if (!bytes)
        return '';
    const value = 'data:' + imageMime(bytes) + ';base64,' + bytes.toString('base64');
    remember(inline, url, { value, expires: Date.now() + 30 * 60000 }, 64);
    return value;
}
//# sourceMappingURL=publicImages.js.map