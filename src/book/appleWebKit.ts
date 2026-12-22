/** True for every browser drawn by Apple's WebKit, whatever it calls itself.
    WeChat and other in-app browsers on iPhone use the same engine as Safari but
    leave "Safari" out of their name. Chromium keeps "AppleWebKit" for history. */
export function isAppleWebKit(userAgent: string): boolean {
  return /AppleWebKit\//.test(userAgent) && !/Chrome\/|Chromium\/|Android/.test(userAgent);
}
