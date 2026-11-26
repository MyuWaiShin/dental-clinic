// Tests for the staff account forms. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkName, checkPassword, readRole, validateNewStaff } from "./validation";

const good = { name: "  Aye  Aye ", email: " Aye@Clinic.COM ", password: "long-enough-1", confirm: "long-enough-1", role: "receptionist" };

test("a correct new account is tidied up", () => {
  const r = validateNewStaff(good);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.data, { name: "Aye Aye", email: "aye@clinic.com", password: "long-enough-1", role: "receptionist" });
});

test("only admin and receptionist are allowed as roles", () => {
  assert.equal(readRole("admin"), "admin");
  assert.equal(readRole("receptionist"), "receptionist");
  assert.equal(readRole("dentist"), null);
  assert.equal(readRole("Admin"), null);
  assert.equal(readRole(""), null);
  const r = validateNewStaff({ ...good, role: "dentist" });
  assert.ok(!r.ok && r.errors.role === "invalidChoice");
  const none = validateNewStaff({ ...good, role: "" });
  assert.ok(!none.ok && none.errors.role === "required");
});

test("email and name are checked", () => {
  const r = validateNewStaff({ ...good, name: "   ", email: "not-an-email" });
  assert.ok(!r.ok);
  if (!r.ok) {
    assert.equal(r.errors.name, "required");
    assert.equal(r.errors.email, "emailInvalid");
  }
  assert.equal(checkName("x".repeat(101)).error, "tooLong");
});

test("passwords: long enough, and typed the same twice", () => {
  assert.deepEqual(checkPassword("", ""), { password: "required" });
  assert.deepEqual(checkPassword("short", "short"), { password: "passwordShort" });
  assert.deepEqual(checkPassword("x".repeat(129), "x".repeat(129)), { password: "passwordLong" });
  assert.deepEqual(checkPassword("long-enough-1", "long-enough-2"), { confirm: "passwordMismatch" });
  assert.deepEqual(checkPassword("long-enough-1", "long-enough-1"), {});
  // The password is kept exactly as typed (spaces too).
  const r = validateNewStaff({ ...good, password: " spaced pass ", confirm: " spaced pass " });
  assert.ok(r.ok && r.data.password === " spaced pass ");
});
