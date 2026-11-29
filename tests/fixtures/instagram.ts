// Instagram "Download your information" fixtures (followers & following), in the formats seen in the wild.

/** Old format: username in string_list_data[].value. */
export const followersOld = JSON.stringify([
  { title: "", media_list_data: [], string_list_data: [{ href: "https://www.instagram.com/sara.m", value: "sara.m", timestamp: 1700000000 }] },
  { title: "", media_list_data: [], string_list_data: [{ href: "https://www.instagram.com/karim_99", value: "karim_99", timestamp: 1700100000 }] },
  { title: "", media_list_data: [], string_list_data: [{ href: "https://www.instagram.com/fan.only", value: "fan.only", timestamp: 1700200000 }] },
]);

export const followingOld = JSON.stringify({
  relationships_following: [
    { title: "", media_list_data: [], string_list_data: [{ href: "https://www.instagram.com/sara.m", value: "sara.m", timestamp: 1690000000 }] },
    { title: "", media_list_data: [], string_list_data: [{ href: "https://www.instagram.com/celebrity", value: "Celebrity", timestamp: 1695000000 }] },
    { title: "", media_list_data: [], string_list_data: [{ href: "https://www.instagram.com/ex.friend", value: "ex.friend", timestamp: 1699000000 }] },
  ],
});

/** Newer format: the username moved to `title`, `value` is gone, sometimes only the href (with _u/) is left. */
export const followingNew = JSON.stringify({
  relationships_following: [
    { title: "sara.m", string_list_data: [{ href: "https://www.instagram.com/_u/sara.m", timestamp: 1690000000 }] },
    { title: "celebrity", string_list_data: [{ href: "https://www.instagram.com/_u/celebrity", timestamp: 1695000000 }] },
    { title: "", string_list_data: [{ href: "https://www.instagram.com/_u/only.href", timestamp: 1699500000 }] },
  ],
});

/** HTML export (someone picked HTML instead of JSON). */
export const followersHtml = `<html><body><main>
<div class="pam"><div><div><a target="_blank" href="https://www.instagram.com/sara.m">sara.m</a></div><div>Nov 14, 2023, 10:13 PM</div></div></div>
<div class="pam"><div><div><a target="_blank" href="https://www.instagram.com/only.href">only.href</a></div><div>Jan 2, 2024, 9:00 AM</div></div></div>
<a href="https://www.instagram.com/accounts/settings">settings</a>
</main></body></html>`;

export const followersSplit1 = JSON.stringify([{ string_list_data: [{ href: "https://www.instagram.com/a.one", value: "a.one", timestamp: 1 }] }]);
export const followersSplit2 = JSON.stringify([{ string_list_data: [{ href: "https://www.instagram.com/b.two", value: "b.two", timestamp: 2 }] }]);
export const followingSplit = JSON.stringify({ relationships_following: [{ string_list_data: [{ href: "https://www.instagram.com/a.one", value: "a.one", timestamp: 3 }] }, { string_list_data: [{ href: "https://www.instagram.com/c.three", value: "c.three", timestamp: 4 }] }] });
export const pending = JSON.stringify({ relationships_follow_requests_sent: [{ string_list_data: [{ href: "https://www.instagram.com/private.acc", value: "private.acc", timestamp: 5 }] }] });
