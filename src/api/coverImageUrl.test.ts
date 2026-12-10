import { test } from "node:test";
import assert from "node:assert/strict";
import { isLocalNetworkUrl, toSecureImageUrl } from "./coverImageUrl";

test("remote http image URLs are upgraded to https", () => {
  assert.equal(
    toSecureImageUrl("http://collection-paradise.onrender.com/api/coverimages?isbn=1"),
    "https://collection-paradise.onrender.com/api/coverimages?isbn=1",
  );
  assert.equal(
    toSecureImageUrl("HTTP://books.google.com/thumb.jpg"),
    "https://books.google.com/thumb.jpg",
  );
});

test("local and LAN http URLs are left on http", () => {
  const local = [
    "http://localhost:3001/api/coverimages?isbn=9781444832495",
    "http://localhost/api/coverimages",
    "http://dataportal.localhost:3001/api/coverimages",
    "http://127.0.0.1:3001/api/coverimages",
    "http://[::1]:3001/api/coverimages",
    "http://192.168.1.15:3000/api/coverimages",
    "http://10.0.2.2:3001/api/coverimages",
    "http://172.20.0.5:3001/api/coverimages",
  ];
  for (const url of local) {
    assert.equal(toSecureImageUrl(url), url, url);
    assert.equal(isLocalNetworkUrl(url), true, url);
  }
});

test("hosts that only look local are still upgraded", () => {
  assert.equal(
    toSecureImageUrl("http://localhost.example.com/cover.jpg"),
    "https://localhost.example.com/cover.jpg",
  );
  assert.equal(
    toSecureImageUrl("http://172.32.0.1/cover.jpg"),
    "https://172.32.0.1/cover.jpg",
  );
  assert.equal(
    toSecureImageUrl("http://192.168.1.15.evil.com/cover.jpg"),
    "https://192.168.1.15.evil.com/cover.jpg",
  );
});

test("https, data, blob and empty values pass through unchanged", () => {
  assert.equal(toSecureImageUrl("https://example.com/a.jpg"), "https://example.com/a.jpg");
  assert.equal(toSecureImageUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(toSecureImageUrl("blob:http://localhost:8082/abc"), "blob:http://localhost:8082/abc");
  assert.equal(toSecureImageUrl(undefined), undefined);
  assert.equal(toSecureImageUrl(null), null);
  assert.equal(toSecureImageUrl(""), "");
});
