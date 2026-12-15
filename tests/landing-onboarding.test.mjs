import assert from "node:assert/strict";
import test from "node:test";
import {existsSync, readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {AGENCY_OFFER, agencyWhatsAppHref, isPlainGuestRoute, signInHref} from "../lib/guest-landing.mjs";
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

test("visitor landing only replaces the plain root route (B-02)", () => {
  assert.equal(isPlainGuestRoute(""), true);
  assert.equal(isPlainGuestRoute("?utm_source=whatsapp"), true);
  for (const deep of ["?auth=sign-in", "?pricing=1", "?settings=billing", "?view=library", "?invite=abc", "?billingOrder=1", "?conversation=1", "?accueil=nouveau"]) {
    assert.equal(isPlainGuestRoute(deep), false, deep);
  }
});

test("landing sign-in reuses the Google flow and cannot leave the site", () => {
  assert.equal(signInHref("/"), "/?auth=sign-in&return_to=%2F");
  assert.equal(signInHref("/?pricing=1"), "/?auth=sign-in&return_to=%2F%3Fpricing%3D1");
  assert.equal(signInHref("//evil.example"), "/?auth=sign-in&return_to=%2F");
  assert.equal(signInHref("https://evil.example"), "/?auth=sign-in&return_to=%2F");
});

test("agency offer is visible with its WhatsApp entry point (B-17)", () => {
  assert.equal(AGENCY_OFFER.fromPricePerDayXaf, 1200);
  assert.match(agencyWhatsAppHref(), /^https:\/\/wa\.me\/237683109305\?text=/);
});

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

test("landing sells only what ships, from the real catalogue", () => {
  const landing = read("components/landing.tsx");
  assert.match(landing, /from "@\/lib\/billing-core\.mjs"/);
  assert.match(landing, /creditResultsLabel\(plan\.credits\)/);
  assert.match(landing, /WELCOME_CREDITS/);
  assert.match(landing, /signInHref/);
  assert.match(landing, /AGENCY_OFFER/);
  // No unshipped promise: no intelligence comparison, no permanent
  // computer, no guaranteed outcome.
  for (const forbidden of [/même intelligence/i, /ordinateur permanent/i, /résultats? garantis?/i, /revenus? garantis?/i]) {
    assert.doesNotMatch(landing, forbidden);
  }
  // Every referenced onboarding asset exists in the repo.
  for (const match of landing.matchAll(/"(\/onboarding\/[^"]+)"/g)) {
    assert.ok(existsSync(path.join(root, "public", match[1])), match[1]);
  }
});

test("studio wires the landing for visitors and quick wins for members", () => {
  const studio = read("app/studio.tsx");
  assert.match(studio, /authRequired&&!loading&&typeof window!=="undefined"&&isPlainGuestRoute\(window\.location\.search\)\)return <Landing\/>/);
  assert.match(studio, /<OnboardingQuickWins userId=\{snapshot\.user\.id\}/);
});
