import test from "node:test";
import assert from "node:assert/strict";
import { isBlockedIpAddress, isSafePublicUrl } from "./readWebPage.js";

test("内网与保留地址会被拦截", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.1.1", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1"]) {
    assert.equal(isBlockedIpAddress(ip), true, ip);
  }
});

test("公网地址与普通域名可以读取", () => {
  assert.equal(isBlockedIpAddress("8.8.8.8"), false);
  assert.equal(isBlockedIpAddress("2001:4860:4860::8888"), false);
  assert.equal(isSafePublicUrl("https://www.chinacourt.org/article/detail/2023/01/id/123.shtml"), true);
  assert.equal(isSafePublicUrl("http://localhost:3001/admin"), false);
  assert.equal(isSafePublicUrl("http://192.168.0.2/"), false);
  assert.equal(isSafePublicUrl("file:///etc/passwd"), false);
  assert.equal(isSafePublicUrl("https://user:pass@example.com/"), false);
});
