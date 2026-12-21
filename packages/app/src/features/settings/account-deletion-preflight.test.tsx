import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import zh from "../../locales/zh/settings.json";
import { DeletionPreflightNotice, deletionErrorMessage, type DeletionPreflight } from "./account-deletion-preflight";

const i18n = createInstance();
await i18n.init({ lng: "zh", resources: { zh: { settings: zh } }, defaultNS: "settings", interpolation: { escapeValue: false } });
const render = (report: DeletionPreflight | null, failed = false) => renderToStaticMarkup(
  <I18nextProvider i18n={i18n}><DeletionPreflightNotice report={report} failed={failed} retry={() => {}} /></I18nextProvider>,
);

test("notice displays every blocker and the safe email-only distinction", () => {
  const html = render({ canSendEmail: true, canDelete: false, issues: [
    { code: "BILLING_CLEANUP_UNAVAILABLE", blocksEmail: false, billingRecords: ["customer", "connect"] },
  ] });
  assert.ok(html.includes("尚未配置支付清理功能"));
  assert.ok(html.includes("支付客户记录 / 创作者收款记录"));
  assert.ok(html.includes("仍可接收确认邮件"));
  assert.ok(!html.includes("无法安全取消你的订阅"));
  const multiple = render({ canSendEmail: false, canDelete: false, issues: [
    { code: "LAST_ADMIN_ACCOUNT", blocksEmail: true },
    { code: "PENDING_CREATOR_EARNINGS", blocksEmail: true },
  ] });
  assert.ok(multiple.includes("最后一个管理员"));
  assert.ok(multiple.includes("创作者收入等待结算"));
  // the list says what to do; no line under it repeats that, nor how the check works
  assert.ok(!multiple.includes("请先处理以上问题"));
  assert.ok(!multiple.includes("最终确认时还会重新检查"));
});

test("loading, unavailable and clean diagnostics have distinct recoverable states", () => {
  assert.ok(render(null).includes("正在检查"));
  assert.ok(render(null, true).includes("重新检查"));
  assert.equal(render({ issues: [], canSendEmail: true, canDelete: true }), "");
});

test("billing failure categories and cooldown are not collapsed into a generic subscription error", () => {
  const t = i18n.getFixedT("zh", "settings");
  const codes = ["BILLING_CLEANUP_UNAVAILABLE", "SUBSCRIPTION_LOOKUP_FAILED", "SUBSCRIPTION_CANCELLATION_FAILED", "PAYMENT_SETTLEMENT_PENDING"];
  assert.equal(new Set(codes.map(code => deletionErrorMessage(t, code))).size, 4);
  assert.ok(deletionErrorMessage(t, "ACCOUNT_DELETION_COOLDOWN", "2026-10-19T00:00:00Z").includes("2026"));
  assert.equal(deletionErrorMessage(t, "ACCOUNT_DELETION_COOLDOWN", "invalid"), t("account.deleteAccount.errors.cooldown"));
  assert.equal(deletionErrorMessage(t, "unknown"), t("account.deleteAccount.errors.generic"));
});

test("reward Yume that go with the account are named, and do not block", () => {
  const html = render({ issues: [], canSendEmail: true, canDelete: true, rewardYumeLost: 100 });
  assert.ok(html.includes("100 Yume"));
  assert.ok(html.includes("活动奖励"));
  assert.ok(!html.includes("请先处理以上问题"));
});

test("a club holds the account back in two ways, each said with its own way out", () => {
  const open = render({ canSendEmail: false, canDelete: false, issues: [{ code: "CLUB_NOT_CLOSED", blocksEmail: true }] });
  assert.ok(open.includes("社团还开着"));
  assert.ok(open.includes("href=\"/creator?tab=club\""));
  const closing = render({ canSendEmail: false, canDelete: false, issues: [{ code: "CLUB_MEMBERS_PAID", blocksEmail: true, blockedUntil: "2027-01-15T12:00:00Z" }] });
  assert.ok(closing.includes("社团正在关闭"));
  assert.ok(closing.includes("2027"));
  assert.ok(!closing.includes("/creator?tab=club"));
  const t = i18n.getFixedT("zh", "settings");
  assert.equal(deletionErrorMessage(t, "CLUB_MEMBERS_PAID"), t("account.deleteAccount.errors.clubPaid"));
});
