/**
 * Utility for detecting whether an incoming HTTP request originates from a mobile device.
 * Combines Sec-CH-UA-Mobile Client Hints header with User-Agent regex matching.
 */

function isMobileDevice(req) {
  if (!req || !req.headers) return false;

  // 1. Explicit Client-Side Platform Header sent by frontend
  const clientPlatform = (req.headers['x-client-platform'] || '').toLowerCase();
  if (clientPlatform === 'desktop') return false;

  // 2. Client Hints Platform Header (Sec-CH-UA-Platform)
  // DevTools mobile emulation often leaves Sec-CH-UA-Platform as "Windows", "macOS", or "Linux"
  const platformHeader = (req.headers['sec-ch-ua-platform'] || '').toLowerCase();
  if (platformHeader.includes('windows') || platformHeader.includes('mac') || platformHeader.includes('linux') || platformHeader.includes('cros')) {
    return false;
  }

  // 3. Desktop User-Agent Indicators
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  if (!ua) return false;
  if (/windows nt|macintosh|linux x86_64|linux i686/i.test(ua) && !/android|iphone|ipad|ipod/i.test(ua)) {
    return false;
  }

  // 4. Primary Signal: Client Hints (Sec-CH-UA-Mobile)
  const secChUaMobile = req.headers['sec-ch-ua-mobile'];
  if (secChUaMobile === '?0') return false;

  // 5. Secondary Signal: User-Agent string parsing
  const mobileRegex = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile|tablet/i;
  return mobileRegex.test(ua);
}

module.exports = { isMobileDevice };
