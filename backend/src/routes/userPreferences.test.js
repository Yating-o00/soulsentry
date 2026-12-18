import test from "node:test";
import assert from "node:assert/strict";
import { mergePreferenceMetadata } from "./userPreferences.js";

test("普通用户不能通过偏好 metadata 自行写入服务端权限", () => {
  const metadata = mergePreferenceMetadata(
    { _extraFields: { avatar_url: "/a.png" } },
    { _extraFields: { permissions: { deployment_log: true } } },
    { permissions: { deployment_log: true } }
  );
  assert.deepEqual(metadata._extraFields, { avatar_url: "/a.png" });
});

test("用户改偏好时保留管理员已授予的上线日志权限", () => {
  const existing = {
    _extraFields: {
      avatar_url: "/old.png",
      permissions: { deployment_log: true },
    },
  };
  const metadata = mergePreferenceMetadata(
    existing,
    { _extraFields: { permissions: { deployment_log: false } }, theme: "dark" },
    { dnd_settings: { enabled: true } }
  );
  assert.deepEqual(metadata._extraFields.permissions, { deployment_log: true });
  assert.equal(metadata.theme, "dark");
  assert.deepEqual(metadata._extraFields.dnd_settings, { enabled: true });
  assert.equal(metadata._extraFields.avatar_url, "/old.png");
});
