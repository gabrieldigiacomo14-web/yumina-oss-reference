import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CAREERS_TITLE,
  ROLES,
  applicationError,
  careersMeta,
  careersPaths,
  readApplication,
  renderCareersPage,
  renderRolePage,
  roleMeta,
  roleTerms,
} from "./careers-public.js";
import { PUBLIC_ORIGIN } from "./env.js";

const engineer = ROLES[0]!;
const good = { role: engineer.slug, name: "Ann Lee", email: "ann@example.com", experience: "Six years of TypeScript.", projects: "", links: "https://x.com/ann", location: "" };

test("/careers lists every role with its terms and a link to its page", () => {
  const html = renderCareersPage();
  assert.match(html, /^<!doctype html>/);
  assert.ok(html.includes(`<title>${CAREERS_TITLE}</title>`));
  assert.ok(html.includes(`<link rel="canonical" href="${PUBLIC_ORIGIN}/careers" />`));
  assert.ok(html.indexOf(`<p class="count">Full-time</p>`) < html.indexOf(`<p class="count">Internships</p>`), "full-time first, then internships");
  for (const role of ROLES) assert.ok(html.includes(`<a href="/careers/${role.slug}"><b>${role.title}</b>`), role.title);
  assert.ok(html.indexOf(`href="/careers/content-creation-intern"`) > html.indexOf(`<p class="count">Internships</p>`), "the internship sits in its own group");
  for (const term of ["Los Angeles or remote", "$150K to $250K", "0.5% to 1% equity", "$100K to $180K", "0.5% equity"]) assert.ok(html.includes(`<li>${term}</li>`), term);
  assert.ok(!html.includes("<form"), "the form is on the role's page");
  assert.ok(!html.includes("—"), "no em dashes");
  assert.ok(!html.includes('id="root"'), "not the app shell");
});

test("an address whose role is gone lists the open roles and stays out of search", () => {
  const html = renderCareersPage({ missing: true });
  assert.ok(html.includes("That role is no longer open."));
  for (const role of ROLES) assert.ok(html.includes(`<a href="/careers/${role.slug}">`), role.title);
  assert.ok(html.includes(`<meta name="robots" content="noindex" />`));
  assert.ok(!html.includes(`rel="canonical"`));
  assert.ok(!renderCareersPage().includes("noindex"));
});

test("a role's page says what the role is and carries the form", () => {
  const html = renderRolePage(engineer);
  assert.ok(html.includes(`<h1>${engineer.title}</h1>`));
  assert.ok(html.includes(`<link rel="canonical" href="${PUBLIC_ORIGIN}/careers/${engineer.slug}" />`));
  assert.ok(html.includes(`<form action="/careers/apply" method="post" enctype="multipart/form-data">`));
  assert.ok(html.includes(`<input type="hidden" name="role" value="${engineer.slug}" />`));
  for (const field of ["name", "email", "experience", "projects", "resume", "links", "location"]) assert.ok(html.includes(`name="${field}"`), field);
  assert.equal(html.match(/<button type="submit">/g)?.length, 1, "one gold button");
  const headings = [...html.matchAll(/<section><h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(headings, ["Job summary", "Responsibilities", "Basic qualifications", "Preferred qualifications", "About Yumina"]);
  for (const line of [...engineer.doing, ...engineer.looking, ...engineer.nice]) assert.ok(html.includes(`<li>${line}</li>`), line);
  assert.ok(html.includes(`<a class="jump" href="#apply">Apply</a>`) && html.includes(`<h2 id="apply">Apply</h2>`));
  const facts = (page: string) => [...page.slice(page.indexOf('<div class="head">'), page.indexOf('<div class="sheet role">')).matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)].map((m) => `${m[1]}: ${m[2]}`);
  assert.deepEqual(facts(html), ["Type: Full-time", "Location: Los Angeles or remote", "Salary: $150K to $250K", "Equity: 0.5% to 1%"]);
  assert.deepEqual(facts(renderRolePage(ROLES.find((r) => r.kind === "internship")!)), ["Type: Internship", "Location: Los Angeles or remote"], "no pay shown where none is set");
  for (const role of ROLES) assert.ok(role.looking.includes("Interest in games, entertainment and AI."), role.title);
  assert.ok(!html.includes("DoorDash") && !html.includes("Pay and benefits"), "pay is shown once, in the row under the title");
  assert.ok(html.includes("Yumina is a UGC platform and open-source game engine for interactive fiction. Our vision is that every content medium will become a playable experience"));
  assert.ok(renderCareersPage().includes(`<p class="lede">Open-source engine &amp; platform for interactive entertainment.</p>`));
  for (const role of ROLES) assert.ok(role.doing.length >= 3 && role.looking.length >= 3 && role.nice.length >= 2, role.title);
  assert.match(html, /"@type":"JobPosting"/);
});

test("a page that answers a submission is kept out of search and keeps what was typed", () => {
  const sent = renderRolePage(engineer, { sent: true });
  assert.ok(sent.includes("Application received") && !sent.includes("<form"));
  assert.ok(sent.includes(`<meta name="robots" content="noindex" />`) && !sent.includes("JobPosting"));
  const wrong = renderRolePage(engineer, { error: "Add your name.", values: { email: `a"b@example.com`, experience: "<b>hi</b>" } });
  assert.ok(wrong.includes(`<p class="error" role="alert">Add your name.</p>`));
  assert.ok(wrong.includes(`value="a&quot;b@example.com"`) && wrong.includes("&lt;b&gt;hi&lt;/b&gt;</textarea>"), "typed values come back escaped");
});

test("each role shows its own pay, and no pay where none is set", () => {
  const terms = (slug: string) => roleTerms(ROLES.find((r) => r.slug === slug)!);
  assert.deepEqual(terms("full-stack-engineer"), ["Full-time", "Los Angeles or remote", "$150K to $250K", "0.5% to 1% equity"]);
  assert.deepEqual(terms("creator-relationships"), ["Full-time", "Los Angeles or remote", "$100K to $180K", "0.5% equity"]);
  assert.deepEqual(terms("content-creation-intern"), ["Internship", "Los Angeles or remote"]);
});

test("each role is a JobPosting with its salary range, and every page is in the sitemap list", () => {
  for (const role of ROLES) {
    const job = (roleMeta(role).jsonLd["@graph"] as any[]).find((node) => node["@type"] === "JobPosting");
    assert.equal(job.title, role.title);
    assert.equal(job.employmentType, role.kind === "internship" ? "INTERN" : "FULL_TIME");
    assert.equal(job.baseSalary?.value.minValue, role.salaryUsd?.[0]);
    assert.equal(job.baseSalary?.value.maxValue, role.salaryUsd?.[1]);
    assert.equal(job.jobLocation.address.addressLocality, "Los Angeles");
    assert.equal(job.url, `${PUBLIC_ORIGIN}/careers/${role.slug}`);
  }
  assert.deepEqual(careersPaths(), ["/careers", ...ROLES.map((r) => `/careers/${r.slug}`)]);
  assert.equal((careersMeta().jsonLd["@graph"] as any[])[0].mainEntity.itemListElement.length, ROLES.length);
});

test("an application needs a real role, a name, an email, experience and social links; a resume must be a small PDF or Word file", () => {
  assert.equal(applicationError(good), null);
  assert.equal(applicationError({ ...good, role: "ceo" }), "Pick a role from the careers page.");
  assert.equal(applicationError({ ...good, name: "" }), "Add your name.");
  assert.equal(applicationError({ ...good, email: "ann at example" }), "Add an email address we can reply to.");
  assert.equal(applicationError({ ...good, experience: "" }), "Tell us about your experience.");
  assert.equal(applicationError({ ...good, links: "" }), "Add your social media links.");
  assert.equal(applicationError({ ...good, links: "x".repeat(1001) }), "Keep your social media links under 1,000 characters.");
  assert.equal(applicationError(good, { name: "cv.PDF", size: 1000 }), null);
  assert.equal(applicationError(good, { name: "cv.exe", size: 1000 }), "Send the resume as a PDF or Word file.");
  assert.equal(applicationError(good, { name: "cv.pdf", size: 6 * 1024 * 1024 }), "Keep the resume under 5 MB.");
  assert.deepEqual(readApplication({ role: " x ", name: 5, email: undefined }), { role: "x", name: "", email: "", experience: "", projects: "", links: "", location: "" });
});
