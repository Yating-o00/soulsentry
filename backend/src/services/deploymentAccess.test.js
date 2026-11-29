import test from "node:test";
import assert from "node:assert/strict";
import {
  hasDeploymentLogAccess,
  isDeploymentLogCollaborator,
  readDeploymentLogPermission,
} from "./deploymentAccess.js";

function prefWithPermission(value) {
  return {
    metadata: {
      _extraFields: {
        permissions: { deployment_log: value },
      },
    },
  };
}

test("管理员始终拥有上线日志权限", () => {
  assert.equal(hasDeploymentLogAccess({ role: "ADMIN" }), true);
  assert.equal(hasDeploymentLogAccess({ role: "admin" }), true);
  assert.equal(hasDeploymentLogAccess({ role: "ADMIN", preferences: null }), true);
});

test("普通用户只有在被授予上线日志权限后才能访问", () => {
  const user = { role: "USER", preferences: prefWithPermission(true) };
  assert.equal(hasDeploymentLogAccess(user), true);
  assert.equal(isDeploymentLogCollaborator(user), true);
  assert.equal(hasDeploymentLogAccess({ role: "USER", preferences: null }), false);
  assert.equal(hasDeploymentLogAccess({ role: "USER", preferences: prefWithPermission(false) }), false);
});

test("损坏或缺失的 metadata 不会误放行", () => {
  assert.equal(readDeploymentLogPermission(null), false);
  assert.equal(readDeploymentLogPermission({ metadata: [] }), false);
  assert.equal(readDeploymentLogPermission({ metadata: { _extraFields: "bad" } }), false);
  assert.equal(readDeploymentLogPermission({ metadata: { _extraFields: { permissions: [] } } }), false);
  assert.equal(hasDeploymentLogAccess({ role: "USER", preferences: { metadata: { _extraFields: { permissions: { deployment_log: "yes" } } } } }), false);
});

test("管理员不会被当成普通协作成员", () => {
  assert.equal(isDeploymentLogCollaborator({ role: "ADMIN", preferences: prefWithPermission(true) }), false);
});
