import "./type.css";

/** Which of the heading fonts (type.css) a language needs; the others are written in the Latin one. Goes in data-script, beside class xv-type. */
export const script = (lang: string) => (/^zh-(hant|tw|hk)/i.test(lang) ? "hant" : /^(zh|ja|ko)/.exec(lang)?.[0] ?? "latin");
