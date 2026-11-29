import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { classify, collect, compare, parseHtmlList, parseJsonList, toCsv, userFromHref } from "../../src/tools/followback/parse";
import { analyzeFollow } from "../../src/tools/followback/engine";
import * as F from "../fixtures/instagram";

describe("Instagram follow-back parser", () => {
  it("reads the old JSON format", () => {
    const d = collect([
      { path: "connections/followers_and_following/followers_1.json", text: F.followersOld },
      { path: "connections/followers_and_following/following.json", text: F.followingOld },
    ]);
    const c = compare(d);
    expect(c.notBack.map((a) => a.user).sort()).toEqual(["celebrity", "ex.friend"]); // "Celebrity" normalised
    expect(c.fans.map((a) => a.user).sort()).toEqual(["fan.only", "karim_99"]);
    expect(c.mutual.map((a) => a.user)).toEqual(["sara.m"]);
    expect(c.notBack.find((a) => a.user === "ex.friend")?.ts).toBe(1699000000);
  });

  it("reads the new format (title, href with _u/)", () => {
    expect(parseJsonList(JSON.parse(F.followingNew)).map((a) => a.user)).toEqual(["sara.m", "celebrity", "only.href"]);
    expect(userFromHref("https://www.instagram.com/_u/some.user/")).toBe("some.user");
    expect(userFromHref("https://www.instagram.com/accounts/settings")).toBeNull();
  });

  it("reads an HTML export, ignoring non-profile links", () => {
    const list = parseHtmlList(F.followersHtml);
    expect(list.map((a) => a.user)).toEqual(["sara.m", "only.href"]);
    expect(list[0].ts).toBe(Math.floor(new Date(2023, 10, 14).getTime() / 1000));
  });

  it("finds files by name anywhere and ignores look-alikes", () => {
    expect(classify("x/followers_2.json")).toBe("followers");
    expect(classify("following.html")).toBe("following");
    expect(classify("following_hashtags.json")).toBeNull();
    expect(classify("pending_follow_requests.json")).toBe("pending");
    expect(classify("recently_unfollowed_profiles.json")).toBe("unfollowed");
  });

  it("merges followers split across followers_1/2.json inside a ZIP, plus extras", async () => {
    const zip = zipSync({
      "connections/followers_and_following/followers_1.json": strToU8(F.followersSplit1),
      "connections/followers_and_following/followers_2.json": strToU8(F.followersSplit2),
      "connections/followers_and_following/following.json": strToU8(F.followingSplit),
      "connections/followers_and_following/pending_follow_requests.json": strToU8(F.pending),
      "media/photo.jpg": new Uint8Array(1000),
    });
    const r = await analyzeFollow([new File([zip], "instagram-user-2026.zip")]);
    expect(r.data.followers.map((a) => a.user)).toEqual(["a.one", "b.two"]);
    expect(r.cmp.notBack.map((a) => a.user)).toEqual(["c.three"]);
    expect(r.cmp.fans.map((a) => a.user)).toEqual(["b.two"]);
    expect(r.data.pending.map((a) => a.user)).toEqual(["private.acc"]);
  });

  it("gives friendly errors for empty, unrelated or corrupted files", async () => {
    await expect(analyzeFollow([new File(["{}"], "following.json")])).rejects.toThrow("none");
    await expect(analyzeFollow([new File(['{"relationships_following": [ {'], "following.json")])).rejects.toThrow("broken");
    await expect(analyzeFollow([new File([new Uint8Array([0x50, 0x4b, 1, 2, 3])], "bad.zip")])).rejects.toThrow("broken");
  });

  it("exports CSV with a BOM so Excel shows it right", () => {
    expect(toCsv([{ user: "sara.m", ts: 1700000000 }])).toBe("﻿username,profile,date\r\nsara.m,https://instagram.com/sara.m,2023-11-14");
  });
});
