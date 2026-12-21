/**
 * yumina.io/careers: the open roles, built the way a job board is. One short
 * list at /careers, one page per role at /careers/<slug> with what the role is
 * and the form to apply. Pages of their own, outside the app, served by
 * routes/careers.ts the way the blog is.
 *
 * The roles, the pay and the form's limits are the constants below; the pages,
 * their descriptions and the JobPosting data search engines read are built
 * from them, so editing a role here changes every place it is shown.
 */
import { PUBLIC_ORIGIN } from "./env.js";
import { breadcrumbLd, esc } from "./public-page-parts.js";

export const CAREERS_PATH = "/careers";
export const CAREERS_TITLE = "Careers at Yumina";
/** Where the form on a role page posts. */
export const CAREERS_APPLY_PATH = "/careers/apply";

/** The day the roles opened (JobPosting datePosted). Change it when a role is added. */
export const CAREERS_POSTED = "2026-12-14";
const SOURCE_URL = "https://github.com/lovetimo0421/yumina-oss";

export interface Role {
  slug: string;
  title: string;
  kind: "full-time" | "internship";
  /** Yearly salary range in USD. Left out when it is not set yet, and then no pay is shown. */
  salaryUsd?: readonly [number, number];
  /** Equity as a percentage: a range, or one number twice. */
  equityPct?: readonly [number, number];
  /** The role in one or two sentences, as plain text. Also the page's description. */
  does: string;
  /** The work, one line each. */
  doing: readonly string[];
  /** What a person needs to be hired. */
  looking: readonly string[];
  /** What helps but is not needed. */
  nice: readonly string[];
  /** One more sentence with a link, already HTML. */
  extraHtml?: string;
}

export const ROLES: readonly Role[] = [
  {
    slug: "full-stack-engineer",
    title: "Full-stack engineer",
    kind: "full-time",
    salaryUsd: [150_000, 250_000],
    equityPct: [0.5, 1],
    does: "You build the engine that makes AI the gameplay. You work across language models, voice, video, world models and decision models, and the game mechanics that tie them together.",
    extraHtml: `The code is <a href="${SOURCE_URL}">open source</a>.`,
    doing: [
      "Build engine mechanics: state, rules, memory, and how models drive a game.",
      "Bring new kinds of AI into play: voice, video, world models, decision models.",
      "Build realtime multiplayer and 3D worlds.",
      "Take features from idea to players.",
    ],
    looking: ["Experience building games, tools or projects of your own.", "Able to take an idea to something people use.", "Interest in games, entertainment and AI."],
    nice: [
      "A game engine such as Godot, Unity or Unreal.",
      "3D on the web with Three.js.",
      "Experience with AI models: language, voice, image, video or world models.",
      "Open-source work.",
    ],
  },
  {
    slug: "creative-projects-designer",
    title: "Creative projects designer",
    kind: "full-time",
    salaryUsd: [150_000, 250_000],
    equityPct: [0.5, 1],
    does: "You find out how far AI can go as entertainment. You design and build projects on Yumina that nobody has tried, then turn them into content we publish ourselves, such as YouTube videos.",
    doing: [
      "Invent new formats: games, interactive stories, shows with AI characters.",
      "Build them on Yumina with text, voice, image, video and world models.",
      "Turn each project into content for our channels.",
      "Use what people play and watch to pick the next project.",
    ],
    looking: [
      "A portfolio of things people watched or played.",
      "Experience scripting and editing video.",
      "Able to take a project from idea to published on your own.",
      "A sense for what is fun.",
      "Interest in games, entertainment and AI.",
    ],
    nice: ["Your own audience on social media.", "Game or narrative design experience.", "Some JavaScript."],
  },
  {
    slug: "creator-relationships",
    title: "Creator relationships",
    kind: "full-time",
    salaryUsd: [100_000, 180_000],
    equityPct: [0.5, 0.5],
    does: "You find people who could make great worlds on Yumina and bring them in. You are the person creators talk to.",
    doing: [
      "Find creators in roleplay, game, modding, writing and art communities.",
      "Reach out and help each one publish a first world.",
      "Bring creators' problems and requests to the team.",
      "Help run creator events and programs.",
    ],
    looking: [
      "Active in creator communities: roleplay, character cards, mods or indie games.",
      "Clear writing, and comfortable contacting people you do not know.",
      "An eye for good work before it is popular.",
      "Organized across many conversations at once.",
      "Interest in games, entertainment and AI.",
    ],
    nice: ["You have made worlds, character cards or mods.", "A second language, such as Chinese, Japanese or Spanish.", "Experience in partnerships or community management."],
  },
  {
    slug: "content-creation-intern",
    title: "Content creation intern",
    kind: "internship",
    does: "You make videos and posts about the worlds on Yumina and the people who build them.",
    doing: [
      "Make short videos of worlds being played.",
      "Write posts for our social accounts and community.",
      "Find the worlds and creators worth showing.",
    ],
    looking: ["A place where you already post content.", "Able to record, edit and caption a short video on your own.", "Interest in games, entertainment and AI."],
    nice: ["Experience with AI image or video tools.", "A second language."],
  },
];

/** The groups on the list, in the order they are shown. */
const KINDS: ReadonlyArray<{ kind: Role["kind"]; label: string }> = [
  { kind: "full-time", label: "Full-time" },
  { kind: "internship", label: "Internships" },
];

export const findRole = (slug: string): Role | undefined => ROLES.find((role) => role.slug === slug);
export const rolePath = (role: Pick<Role, "slug">) => `${CAREERS_PATH}/${role.slug}`;
/** Every careers address, for the sitemap. */
export const careersPaths = (): string[] => [CAREERS_PATH, ...ROLES.map(rolePath)];

const thousands = (n: number) => `$${n / 1000}K`;
const WHERE = "Los Angeles or remote";
/** The line under a role's title: what kind of job, where, and the pay when it is set. */
export function roleTerms(role: Role): string[] {
  const terms = [role.kind === "internship" ? "Internship" : "Full-time", WHERE];
  if (role.salaryUsd) terms.push(`${thousands(role.salaryUsd[0])} to ${thousands(role.salaryUsd[1])}`);
  if (role.equityPct) terms.push(role.equityPct[0] === role.equityPct[1] ? `${role.equityPct[0]}% equity` : `${role.equityPct[0]}% to ${role.equityPct[1]}% equity`);
  return terms;
}
/** The line under the headline on the list page, in the owner's words. */
const LEDE = "Open-source engine & platform for interactive entertainment.";
const WHAT = "Yumina is a UGC platform and open-source game engine for interactive fiction.";
const ABOUT =
  `${WHAT} Our vision is that every content medium will become a playable experience, unique to each user, where AI is the core gameplay itself: it simulates entire worlds and controls storylines, world states, visuals and sound in real time.`;

// ── The application form ────────────────────────────────────────────────

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
/** Resume files we keep, by extension. */
export const RESUME_TYPES: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export interface ApplicationFields {
  role: string;
  name: string;
  email: string;
  experience: string;
  projects: string;
  links: string;
  location: string;
}

const LIMITS: Record<Exclude<keyof ApplicationFields, "role">, number> = { name: 120, email: 200, experience: 4000, projects: 4000, links: 1000, location: 120 };
const FIELD_WORDS: Record<keyof typeof LIMITS, string> = { name: "your name", email: "your email", experience: "your experience", projects: "the things you have made", links: "your social media links", location: "where you are based" };

/** The typed fields of a submitted form, trimmed. Anything that is not text reads as empty. */
export function readApplication(form: Record<string, unknown>): ApplicationFields {
  const text = (key: string) => (typeof form[key] === "string" ? (form[key] as string).trim() : "");
  return { role: text("role"), name: text("name"), email: text("email"), experience: text("experience"), projects: text("projects"), links: text("links"), location: text("location") };
}

export const resumeExtension = (fileName: string): string => /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase() ?? "";

/** What is wrong with an application, in words for the person; null when it can be saved. */
export function applicationError(fields: ApplicationFields, resume?: { name: string; size: number } | null): string | null {
  if (!findRole(fields.role)) return "Pick a role from the careers page.";
  if (!fields.name) return "Add your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) return "Add an email address we can reply to.";
  if (!fields.experience) return "Tell us about your experience.";
  if (!fields.links) return "Add your social media links.";
  for (const [key, max] of Object.entries(LIMITS) as Array<[keyof typeof LIMITS, number]>) {
    if (fields[key].length > max) return `Keep ${FIELD_WORDS[key]} under ${max.toLocaleString("en-US")} characters.`;
  }
  if (resume) {
    if (!RESUME_TYPES[resumeExtension(resume.name)]) return "Send the resume as a PDF or Word file.";
    if (resume.size > RESUME_MAX_BYTES) return "Keep the resume under 5 MB.";
  }
  return null;
}

// ── The pages ───────────────────────────────────────────────────────────

/**
 * The look follows the blog and the docs (routes/blog.ts): the same typeface
 * and colours, the painted harbour as a fixed ground, the reading on one
 * smoked-glass sheet. Gold is used once a page, on the button that sends.
 */
const CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
:root{--bg:#17151a;--line:rgba(255,245,214,.08);--text:#d6d0c2;--mute:rgba(214,208,194,.74);--faint:rgba(214,208,194,.5);--head:#efe7d3;
  --sans:"Nunito Sans",Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;--serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--sans);font-size:16.5px;line-height:1.7;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
a{color:inherit;text-decoration:none}
.ground{position:fixed;inset:0;z-index:-1;pointer-events:none;background:var(--bg) url(/blog-assets/ground/wide.webp) center/cover no-repeat}
.ground::after{content:"";position:absolute;inset:0;background:
  linear-gradient(to right,rgba(23,21,26,.92) 0,rgba(23,21,26,.86) 26%,rgba(23,21,26,.66) 54%,rgba(23,21,26,.36) 82%,rgba(23,21,26,.26) 100%),
  linear-gradient(to bottom,rgba(23,21,26,.3) 0,transparent 20%,transparent 55%,rgba(23,21,26,.85) 100%)}
header.top{display:flex;align-items:center;gap:14px;height:72px;padding:0 28px}
header.top .brand{display:inline-flex;align-items:center;gap:10px;font-size:18.5px;font-weight:600;color:var(--head)}
header.top .brand img{width:34px;height:34px}
header.top .here{font-size:18.5px;font-weight:600;color:var(--mute)}
header.top .here:hover{color:var(--head)}
header.top nav{display:flex;align-items:center;gap:24px;margin-left:auto}
header.top nav a{font-size:15.5px;font-weight:500;color:var(--mute)}
header.top nav a:hover{color:var(--head)}
header.top nav a.open{height:44px;padding:0 20px;display:inline-flex;align-items:center;border-radius:10px;background:rgba(255,245,214,.08);box-shadow:inset 0 0 0 1px rgba(255,245,214,.14);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:var(--head);font-weight:600}
header.top nav a.open:hover{background:rgba(255,245,214,.13)}
.page{max-width:880px;margin:0 auto;padding:64px 28px 72px}
.back{display:inline-block;margin:0 0 18px;font-size:15px;color:var(--mute)}
.back:hover{color:var(--head)}
h1{margin:0 0 16px;font-family:var(--serif);font-weight:400;font-size:clamp(38px,5vw,58px);line-height:1.08;letter-spacing:-.015em;color:var(--head)}
.lede{max-width:600px;margin:0 0 40px;font-size:19px;line-height:1.6}
.terms{display:flex;flex-wrap:wrap;gap:2px 0;margin:0;padding:0;list-style:none;font-size:15px;color:var(--mute)}
.terms li+li::before{content:"/";margin:0 10px;color:var(--faint)}
h1+.terms{margin-bottom:36px;font-size:16.5px;color:var(--text)}
.sheet{border-radius:28px;background:rgba(23,21,26,.9);-webkit-backdrop-filter:blur(28px) saturate(120%);backdrop-filter:blur(28px) saturate(120%);box-shadow:0 30px 70px -40px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,251,235,.05)}
.sheet.list{padding:10px 12px}
.sheet.role{padding:40px 52px 48px}
.count{margin:0;padding:16px 24px 6px;font-size:14px;font-weight:600;color:var(--faint)}
.roles+.count{margin-top:8px;padding-top:22px;border-top:1px solid var(--line)}
.roles{list-style:none;margin:0;padding:0}
.roles a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 24px;align-items:center;padding:20px 24px;border-radius:18px}
.roles li+li a{box-shadow:0 -1px 0 var(--line)}
.roles a:hover{background:rgba(255,251,235,.05);box-shadow:none}
.roles li:hover+li a{box-shadow:none}
.roles b{font-size:20px;font-weight:600;line-height:1.35;color:var(--head)}
.roles .terms{grid-column:1}
.roles svg{grid-column:2;grid-row:1 / span 2;color:var(--faint)}
.roles a:hover svg{color:var(--head)}
.sheet.role p{margin:0 0 14px;max-width:640px}
.sheet.role p a{text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(214,208,194,.4)}
.head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:20px 40px;margin:0 0 30px}
.head dl{display:flex;flex-wrap:wrap;gap:14px 44px;margin:0}
.head dt{font-size:14px;color:var(--mute)}
.head dd{margin:1px 0 0;font-size:17px;font-weight:600;line-height:1.4;color:var(--head)}
.fine{font-size:14.5px;line-height:1.65;color:var(--mute)}
.sheet.role section+section{margin-top:34px}
.sheet.role section h2{margin:0 0 12px;padding:0;border:0;font-family:var(--sans);font-size:18.5px;font-weight:700;line-height:1.35;letter-spacing:0;color:var(--head)}
.points{margin:0;padding:0;list-style:none;max-width:660px}
.points li{position:relative;margin:0 0 9px;padding-left:22px}
.points li::before{content:"";position:absolute;left:3px;top:.72em;width:6px;height:6px;border-radius:50%;background:var(--faint)}
.jump{display:inline-flex;align-items:center;justify-content:center;height:46px;padding:0 28px;border-radius:10px;background:rgba(255,245,214,.08);box-shadow:inset 0 0 0 1px rgba(255,245,214,.16);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:15.5px;font-weight:600;color:var(--head)}
.jump:hover{background:rgba(255,245,214,.14)}
html{scroll-behavior:smooth}
h2{margin:36px 0 18px;padding-top:32px;border-top:1px solid var(--line);font-family:var(--serif);font-weight:400;font-size:28px;line-height:1.2;color:var(--head)}
form{display:grid;grid-template-columns:1fr 1fr;gap:18px 20px}
form label{display:block;font-size:15px;font-weight:600;color:var(--head)}
form label.wide{grid-column:1 / -1}
form label i{font-style:normal;font-weight:400;color:var(--faint)}
form input,form textarea{display:block;width:100%;margin-top:8px;padding:12px 14px;border:0;border-radius:10px;background:rgba(255,245,214,.06);box-shadow:inset 0 0 0 1px rgba(255,245,214,.14);color:var(--head);font:inherit;font-size:16px;line-height:1.5;outline:none;-webkit-appearance:none;appearance:none}
form input::placeholder{color:var(--faint)}
form textarea{min-height:112px;resize:vertical}
form input:focus,form textarea:focus{background:rgba(255,245,214,.09);box-shadow:inset 0 0 0 1px rgba(255,245,214,.34)}
form input[type=file]{padding:10px 12px;font-size:15px;color:var(--mute)}
form input[type=file]::file-selector-button{margin-right:12px;padding:6px 14px;border:0;border-radius:8px;background:rgba(255,245,214,.1);color:var(--head);font:inherit;font-weight:600;cursor:pointer}
form .trap{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
form .end{grid-column:1 / -1;display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;margin-top:6px}
form button{height:48px;padding:0 26px;border:0;border-radius:10px;background:#dcc693;color:#1c1710;font:inherit;font-weight:600;cursor:pointer}
form button:hover{background:#ecdfbe}
form .end span{font-size:14px;color:var(--faint)}
.error{grid-column:1 / -1;margin:0;padding:12px 16px;border-radius:10px;background:rgba(214,120,96,.12);box-shadow:inset 0 0 0 1px rgba(214,120,96,.35);color:#f0c6b8;font-size:15px}
footer.bottom{display:flex;flex-wrap:wrap;gap:6px 20px;margin-top:36px;padding:0 4px;font-size:14px;color:var(--faint)}
footer.bottom a:hover{color:var(--head)}
@media (max-width:760px){
  .ground{background:var(--bg) url(/blog-assets/ground/tall.webp) center top/100% auto no-repeat}
  .ground::after{background:linear-gradient(to bottom,rgba(23,21,26,.5) 0,rgba(23,21,26,.5) 30%,rgba(23,21,26,.78) 50%,var(--bg) 80%)}
  header.top{height:64px;padding:0 16px}
  header.top nav{gap:14px}header.top nav a:not(.open){display:none}
  header.top nav a.open{height:40px;padding:0 16px;font-size:15px}
  .page{padding:28px 14px 56px}
  h1,.lede,.back,h1+.terms{padding:0 6px}.lede{font-size:17.5px;margin-bottom:28px}
  .sheet{border-radius:22px}.sheet.list{padding:6px}.sheet.role{padding:26px 22px 32px}
  .count{padding:14px 16px 8px}.roles a{padding:18px 16px}.roles b{font-size:18.5px}
  .terms li+li::before{margin:0 7px}
  .roles .terms li:first-child{flex-basis:100%}.roles .terms li:first-child+li::before{content:none;margin:0}
  h2{font-size:25px}
  form{grid-template-columns:1fr}
  .head{padding:0 6px;margin-bottom:24px}.head dl{gap:14px 28px}.jump{width:100%}
}
`;

const ARROW = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
const termsList = (terms: readonly string[]) => `<ul class="terms">${terms.map((term) => `<li>${esc(term)}</li>`).join("")}</ul>`;

interface Meta {
  title: string;
  description: string;
  url: string;
  jsonLd: Record<string, unknown>;
}

function shell(meta: Meta, body: string, opts: { noindex?: boolean; wide?: boolean } = {}): string {
  const image = `${PUBLIC_ORIGIN}/og-image.png`;
  return `<!doctype html>
<html lang="en" class="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.description)}" />
${opts.noindex ? `<meta name="robots" content="noindex" />` : `<link rel="canonical" href="${esc(meta.url)}" />`}
<meta property="og:site_name" content="Yumina" />
<meta property="og:type" content="website" />
<meta property="og:url" content="${esc(meta.url)}" />
<meta property="og:title" content="${esc(meta.title)}" />
<meta property="og:description" content="${esc(meta.description)}" />
<meta property="og:image" content="${esc(image)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(meta.title)}" />
<meta name="twitter:description" content="${esc(meta.description)}" />
<meta name="twitter:image" content="${esc(image)}" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:opsz,wght@6..12,400;6..12,500;6..12,600;6..12,700&display=swap" rel="stylesheet" />
<meta name="theme-color" content="#17151a" />
${opts.noindex ? "" : `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c")}</script>`}
<style>${CSS}</style>
</head>
<body>
<div class="ground" aria-hidden="true"></div>
<header class="top"><a class="brand" href="/"><img src="/favicon-192.png" alt="" width="34" height="34" />Yumina</a><a class="here" href="${CAREERS_PATH}">Careers</a><nav><a href="/blog">Blog</a><a href="https://docs.yumina.io/">Docs</a><a href="${SOURCE_URL}">GitHub</a><a class="open" href="/">Open Yumina</a></nav></header>
<div class="page${opts.wide ? " wide" : ""}">
<main>
${body}
</main>
<footer class="bottom"><span>© ${new Date().getUTCFullYear()} Yumina</span><a href="/">Play</a><a href="/blog">Blog</a><a href="https://docs.yumina.io/vision/">Vision</a><a href="${SOURCE_URL}">Source code</a></footer>
</div>
</body>
</html>`;
}

/** /careers: the open roles as a list, full-time first, then internships. With `missing`, the answer to an address
 *  whose role is gone (an old shared link): the same list under one line saying so, kept out of search. */
export function renderCareersPage(opts: { missing?: boolean } = {}): string {
  const groups = KINDS.map(({ kind, label }) => {
    const rows = ROLES.filter((role) => role.kind === kind)
      .map((role) => `<li><a href="${esc(rolePath(role))}"><b>${esc(role.title)}</b>${termsList(roleTerms(role).slice(1))}${ARROW}</a></li>`)
      .join("");
    return rows ? `<p class="count">${esc(label)}</p><ul class="roles">${rows}</ul>` : "";
  }).join("");
  return shell(
    careersMeta(),
    `<h1>Careers at Yumina</h1>
<p class="lede">${opts.missing ? "That role is no longer open." : esc(LEDE)}</p>
<div class="sheet list">${groups}</div>`,
    { noindex: opts.missing },
  );
}

/** What the role page shows above or instead of the empty form. */
export interface RolePageState {
  /** The application was saved. */
  sent?: boolean;
  /** Why it was not saved, with what the person typed so nothing is lost. */
  error?: string;
  values?: Partial<ApplicationFields>;
}

const points = (lines: readonly string[]) => `<ul class="points">${lines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`;

const equityText = (role: Role) => (role.equityPct ? (role.equityPct[0] === role.equityPct[1] ? `${role.equityPct[0]}%` : `${role.equityPct[0]}% to ${role.equityPct[1]}%`) : "");

/** Under the title: what kind of job, where, the pay when it is set, and the way to the form. */
function headHtml(role: Role, apply: boolean): string {
  const cells: Array<[string, string]> = [
    ["Type", role.kind === "internship" ? "Internship" : "Full-time"],
    ["Location", WHERE],
  ];
  if (role.salaryUsd) cells.push(["Salary", `${thousands(role.salaryUsd[0])} to ${thousands(role.salaryUsd[1])}`]);
  if (role.equityPct) cells.push(["Equity", equityText(role)]);
  return `<div class="head"><dl>${cells.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>${apply ? `<a class="jump" href="#apply">Apply</a>` : ""}</div>`;
}

/** /careers/<slug>: one role and the form to apply. */
export function renderRolePage(role: Role, state: RolePageState = {}): string {
  const value = (key: keyof ApplicationFields) => esc(state.values?.[key] ?? "");
  const form = state.sent
    ? `<div class="sent"><h2>Application received</h2><p>Thank you. We read every application, and we email you if it looks like a fit.</p><p><a href="${CAREERS_PATH}">See all roles</a></p></div>`
    : `<h2 id="apply">Apply</h2>
<form action="${CAREERS_APPLY_PATH}" method="post" enctype="multipart/form-data">
${state.error ? `<p class="error" role="alert">${esc(state.error)}</p>` : ""}
<input type="hidden" name="role" value="${esc(role.slug)}" />
<label>Full name<input name="name" required maxlength="${LIMITS.name}" autocomplete="name" value="${value("name")}" /></label>
<label>Email<input name="email" type="email" required maxlength="${LIMITS.email}" autocomplete="email" value="${value("email")}" /></label>
<label class="wide">Relevant experience<textarea name="experience" required maxlength="${LIMITS.experience}">${value("experience")}</textarea></label>
<label class="wide">Social media<input name="links" required maxlength="${LIMITS.links}" placeholder="X, YouTube, TikTok, Instagram, GitHub" value="${value("links")}" /></label>
<label class="wide">Things you have made <i>(optional)</i><textarea name="projects" maxlength="${LIMITS.projects}">${value("projects")}</textarea></label>
<label class="wide">Resume <i>(optional, PDF or Word, up to 5 MB)</i><input name="resume" type="file" accept=".pdf,.doc,.docx" /></label>
<label class="wide">Where you are based <i>(optional)</i><input name="location" maxlength="${LIMITS.location}" value="${value("location")}" /></label>
<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
<div class="end"><button type="submit">Send application</button></div>
</form>`;
  return shell(
    roleMeta(role),
    `<a class="back" href="${CAREERS_PATH}">← All roles</a>
<h1>${esc(role.title)}</h1>
${headHtml(role, !state.sent)}
<div class="sheet role">
<section><h2>Job summary</h2><p>${esc(role.does)}${role.extraHtml ? ` ${role.extraHtml}` : ""}</p></section>
<section><h2>Responsibilities</h2>${points(role.doing)}</section>
<section><h2>Basic qualifications</h2>${points(role.looking)}</section>
<section><h2>Preferred qualifications</h2>${points(role.nice)}</section>
<section><h2>About Yumina</h2><p>${esc(ABOUT)}</p></section>
${form}
</div>`,
    { noindex: Boolean(state.sent || state.error) },
  );
}

const organization = () => ({ "@type": "Organization", name: "Yumina", sameAs: PUBLIC_ORIGIN, logo: `${PUBLIC_ORIGIN}/favicon-512.png` });
const website = () => ({ "@type": "WebSite", name: "Yumina", url: PUBLIC_ORIGIN });

/** Title, description and structured data for /careers. */
export function careersMeta(): Meta {
  const url = `${PUBLIC_ORIGIN}${CAREERS_PATH}`;
  const description = `Yumina is hiring: ${ROLES.map((r) => r.title.toLowerCase()).join(", ")}. ${WHERE}.`;
  return {
    title: CAREERS_TITLE,
    description,
    url,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage",
          "@id": url,
          url,
          name: CAREERS_TITLE,
          description,
          isPartOf: website(),
          mainEntity: {
            "@type": "ItemList",
            itemListElement: ROLES.map((role, i) => ({ "@type": "ListItem", position: i + 1, name: role.title, url: `${PUBLIC_ORIGIN}${rolePath(role)}` })),
          },
        },
        breadcrumbLd([{ name: "Yumina", path: "/" }, { name: "Careers", path: CAREERS_PATH }]),
      ],
    },
  };
}

/** Title, description and the JobPosting for one role's page. */
export function roleMeta(role: Role): Meta {
  const url = `${PUBLIC_ORIGIN}${rolePath(role)}`;
  const title = `${role.title} at Yumina`;
  const terms = roleTerms(role).join(", ");
  const description = `${role.does} ${terms}.`;
  return {
    title,
    description,
    url,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "JobPosting",
          title: role.title,
          description:
            `<p>${esc(role.does)}</p><p><strong>Responsibilities</strong></p>${points(role.doing)}` +
            `<p><strong>Basic qualifications</strong></p>${points(role.looking)}<p><strong>Preferred qualifications</strong></p>${points(role.nice)}` +
            `<p>${esc(terms)}.</p><p>${esc(ABOUT)}</p>`,
          responsibilities: role.doing.join(" "),
          qualifications: role.looking.join(" "),
          datePosted: CAREERS_POSTED,
          employmentType: role.kind === "internship" ? "INTERN" : "FULL_TIME",
          url,
          hiringOrganization: organization(),
          jobLocation: {
            "@type": "Place",
            address: { "@type": "PostalAddress", addressLocality: "Los Angeles", addressRegion: "CA", addressCountry: "US" },
          },
          ...(role.salaryUsd
            ? { baseSalary: { "@type": "MonetaryAmount", currency: "USD", value: { "@type": "QuantitativeValue", minValue: role.salaryUsd[0], maxValue: role.salaryUsd[1], unitText: "YEAR" } } }
            : {}),
          directApply: true,
        },
        breadcrumbLd([{ name: "Yumina", path: "/" }, { name: "Careers", path: CAREERS_PATH }, { name: role.title, path: rolePath(role) }]),
      ],
    },
  };
}
