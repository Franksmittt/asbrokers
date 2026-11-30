import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";

import {
  DEFAULT_STAFF_NOTIFY_EMAILS,
  getStaffNotifyEmail,
  getStaffNotifyEmails,
} from "../lib/email/resend";

const ORIGINAL = process.env.RESEND_NOTIFY_EMAIL;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.RESEND_NOTIFY_EMAIL;
  else process.env.RESEND_NOTIFY_EMAIL = ORIGINAL;
});

describe("getStaffNotifyEmails", () => {
  it("defaults to petro, monique, and albert", () => {
    delete process.env.RESEND_NOTIFY_EMAIL;
    assert.deepEqual(getStaffNotifyEmails(), [...DEFAULT_STAFF_NOTIFY_EMAILS]);
    assert.equal(getStaffNotifyEmail(), "petro@asbrokers.co.za");
  });

  it("parses comma-separated RESEND_NOTIFY_EMAIL overrides", () => {
    process.env.RESEND_NOTIFY_EMAIL =
      "petro@asbrokers.co.za, monique@asbrokers.co.za;albert@asbrokers.co.za petro@asbrokers.co.za";
    assert.deepEqual(getStaffNotifyEmails(), [
      "petro@asbrokers.co.za",
      "monique@asbrokers.co.za",
      "albert@asbrokers.co.za",
    ]);
  });

  it("ignores blank / invalid override and falls back to defaults", () => {
    process.env.RESEND_NOTIFY_EMAIL = "  , ;  ";
    assert.deepEqual(getStaffNotifyEmails(), [...DEFAULT_STAFF_NOTIFY_EMAILS]);
  });
});
