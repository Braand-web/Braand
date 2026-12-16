import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  QUICK_WINS,
  dismissOnboarding,
  markQuickWinDone,
  onboardingComplete,
  onboardingStorageKey,
  parseOnboardingState,
  shouldShowOnboarding,
} from "../lib/onboarding.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");

test("onboarding quick wins: three guided, prefilled, bounded first results (B-15)", () => {
  assert.equal(QUICK_WINS.length, 3);
  assert.equal(new Set(QUICK_WINS.map((win) => win.id)).size, 3);
  for (const win of QUICK_WINS) {
    assert.ok(win.title.length > 3 && win.result.length > 20, win.id);
    assert.ok(win.prompt.length > 60 && win.prompt.includes("["), win.id);
  }
});

test("onboarding state persists per user and is skippable", () => {
  assert.equal(onboardingStorageKey("user-1"), "braand.onboarding.user-1");
  assert.notEqual(onboardingStorageKey("user-1"), onboardingStorageKey("user-2"));
  assert.equal(parseOnboardingState(null), null);
  assert.equal(parseOnboardingState("not json"), null);
  assert.deepEqual(parseOnboardingState('{"done":["page","bogus","page"],"dismissed":false}'),
    {done: ["page"], dismissed: false, startedAt: null});

  let state = markQuickWinDone(null, "page", 1000);
  state = markQuickWinDone(state, "page", 2000);
  assert.deepEqual(state.done, ["page"]);
  assert.equal(onboardingComplete(state), false);
  state = markQuickWinDone(markQuickWinDone(state, "contenu"), "document");
  assert.equal(onboardingComplete(state), true);
  assert.equal(shouldShowOnboarding(state, {now: 3000}), false);

  const skipped = dismissOnboarding(null, 1000);
  assert.equal(skipped.dismissed, true);
  assert.equal(shouldShowOnboarding(skipped, {workspaceCreatedAt: 1000, now: 2000}), false);
});

test("onboarding shows to new accounts, not as a nag to long-standing ones", () => {
  const now = Date.UTC(2026, 11, 15);
  assert.equal(shouldShowOnboarding(null, {workspaceCreatedAt: now - 86400000, now}), true);
  assert.equal(shouldShowOnboarding(null, {workspaceCreatedAt: null, now}), true);
  assert.equal(shouldShowOnboarding(null, {workspaceCreatedAt: now - 90 * 86400000, now}), false);
  const started = markQuickWinDone(null, "page", now - 90 * 86400000);
  assert.equal(shouldShowOnboarding(started, {workspaceCreatedAt: now - 90 * 86400000, now}), true);
});

test("studio wires quick wins for members", () => {
  const studio = read("app/studio.tsx");
  assert.match(studio, /<OnboardingQuickWins userId=\{snapshot\.user\.id\}/);
});
