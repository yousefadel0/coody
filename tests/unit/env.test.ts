import { describe, expect, it } from "vitest";
import { detectInApp } from "../../src/lib/env";

const UA = {
  igAndroid: "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.32.112 Android",
  igIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 309.0.0.28.110",
  fbAndroid: "Mozilla/5.0 (Linux; Android 12; Redmi Note 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.31.105;]",
  tiktok: "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/110 Mobile Safari/537.36 musical_ly_2023101030 BytedanceWebview/d8a21c6",
  chrome: "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
};

describe("in-app browser detection", () => {
  it("spots Instagram on Android and iOS", () => {
    expect(detectInApp(UA.igAndroid)).toEqual({ app: "instagram", os: "android" });
    expect(detectInApp(UA.igIos)).toEqual({ app: "instagram", os: "ios" });
  });
  it("spots Facebook and TikTok", () => {
    expect(detectInApp(UA.fbAndroid)?.app).toBe("facebook");
    expect(detectInApp(UA.tiktok)?.app).toBe("tiktok");
  });
  it("leaves a normal browser alone", () => {
    expect(detectInApp(UA.chrome)).toBeNull();
  });
});
