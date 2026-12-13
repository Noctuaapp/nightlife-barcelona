import { describe, expect, it } from "vitest"
import { inAppBrowser, openInChromeUrl } from "../inAppBrowser"

const IG_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0 (iPhone14,2; iOS 17_5; es_ES; es)"
const IG_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 310.0.0.0 Android"
const TIKTOK = "Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0 Mobile Safari/537.36 trill_310 BytedanceWebview/d8a21c6"
const FB = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]"
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1"
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"
const SAMSUNG = "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36"
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
const WEBVIEW_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"

describe("inAppBrowser", () => {
  it("reconoce las apps desde las que llega la gente", () => {
    expect(inAppBrowser(IG_IOS)).toBe("instagram")
    expect(inAppBrowser(IG_ANDROID)).toBe("instagram")
    expect(inAppBrowser(TIKTOK)).toBe("tiktok")
    expect(inAppBrowser(FB)).toBe("facebook")
    expect(inAppBrowser(WEBVIEW_IOS)).toBe("webview")
  })
  it("deja en paz a los navegadores de verdad", () => {
    for (const ua of [SAFARI, CHROME_IOS, CHROME_ANDROID, SAMSUNG, DESKTOP, ""]) expect(inAppBrowser(ua)).toBeNull()
  })
  it("abre la misma página en Chrome solo en Android", () => {
    const url = openInChromeUrl("https://noctuaapp.com/clubs/razzmatazz?x=1", IG_ANDROID)
    expect(url).toContain("intent://noctuaapp.com/clubs/razzmatazz?x=1#Intent;scheme=https;package=com.android.chrome;")
    expect(url).toContain("S.browser_fallback_url=https%3A%2F%2Fnoctuaapp.com%2Fclubs%2Frazzmatazz%3Fx%3D1")
    expect(openInChromeUrl("https://noctuaapp.com/", IG_IOS)).toBeNull()
  })
})
