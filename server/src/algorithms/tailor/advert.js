/**
 * Reading a pasted advert.
 *
 * A job chosen from the board arrives as structured fields: a title, a
 * description, a list of skill tags. A pasted one arrives as whatever
 * was on the clipboard — a careers page with its bullet glyphs, a block
 * of HTML copied out of a browser, a plain-text email, a wall of text
 * with no line breaks at all. Everything downstream of this file (the
 * TF-IDF profile, the skills lookup, the summary) was written against
 * the structured shape, so this module is where the pasted shape is
 * made to look like it.
 *
 * Two jobs, and they are separate because they fail separately:
 *
 *   1. `normaliseAdvertText` cleans the text. Markup, bullet glyphs and
 *      runs of blank lines are noise: they survive tokenising as terms
 *      ("p", "li", "strong") that the weighting then treats as words of
 *      the advert.
 *   2. `inferJobTitle` finds the role when the user did not type one
 *      into the title box. The title is the single most important line
 *      of an advert — it decides the headline, the closing sentence of
 *      the summary and the name of the saved CV — and leaving it empty
 *      because the user pasted the advert rather than retyping its
 *      title throws all three away.
 *
 * Both are deliberately conservative. Guessing a title wrongly is worse
 * than not guessing: an empty title leaves the headline alone, while a
 * wrong one puts a job the advert never mentioned on the first line of
 * someone's CV. So a candidate is only accepted when it ends in a word
 * that actually names a role.
 */

/**
 * Words that end a job title.
 *
 * A title is recognised by its last word, not by its position on the
 * page: "Junior Project Manager", "Senior Staff Nurse" and "Accounts
 * Payable Clerk" all end in the noun that says what the job is. Matching
 * on this rather than on "the first short line" is what makes the
 * inference safe on an advert that opens with a company strapline.
 */
export const ROLE_NOUNS = [
  'accountant',
  'administrator',
  'adviser',
  'advisor',
  'agent',
  'analyst',
  'architect',
  'assistant',
  'associate',
  'auditor',
  'bookkeeper',
  'clerk',
  'consultant',
  'controller',
  'coordinator',
  'copywriter',
  'designer',
  'developer',
  'director',
  'editor',
  'engineer',
  'executive',
  'intern',
  'journalist',
  'lead',
  'lecturer',
  'manager',
  'marketer',
  'nurse',
  'officer',
  'operator',
  'paralegal',
  'planner',
  'practitioner',
  'programmer',
  'receptionist',
  'recruiter',
  'representative',
  'researcher',
  'scientist',
  'secretary',
  'specialist',
  'strategist',
  'supervisor',
  'teacher',
  'technician',
  'tester',
  'trainer',
  'writer',
];

/** The same list as a set, for the one-word lookup. */
const ROLE_NOUN_SET = new Set(ROLE_NOUNS);

/** Labels an advert uses to introduce its own title. */
const TITLE_LABEL = /^(job\s*title|position|role|vacancy|job\s*role|title)\s*[:\-–—]\s*(.+)$/i;

/**
 * Where a title stops when it is written on a line with other things.
 *
 * "Junior Project Manager – Salem, MA (Hybrid)" is a title followed by
 * places and arrangements, and a headline reading "Junior Project
 * Manager – Salem, MA" is worse than one reading "Junior Project
 * Manager".
 */
const TITLE_TAIL = /\s*[|•·@(/]|\s+[-–—]\s+|,\s/;

/** The most words a line may hold and still be read as a title. */
const MAX_TITLE_WORDS = 7;

/** The most lines from the top of an advert that are searched for one. */
const TITLE_SEARCH_LINES = 25;

/**
 * Cleans a pasted advert into the shape the rest of the rewrite expects.
 *
 * Markup is removed rather than escaped: this text is never rendered, it
 * is only ever weighted, so a tag has nothing to contribute but a token.
 * Bullet glyphs go for the same reason. Line structure is kept, because
 * `inferJobTitle` reads it, but runs of blank lines are collapsed so a
 * pasted page does not arrive as three lines of content in forty.
 *
 * Text that was never markup passes through all but unchanged, so this
 * is safe to run on every advert rather than on the ones that look like
 * HTML — a test that would itself have to guess.
 *
 * @param {string} text - Whatever was pasted.
 * @returns {string} The same advert, as plain text.
 */
export function normaliseAdvertText(text) {
  const raw = String(text ?? '');

  // Whether this was pasted as markup, which decides how blank lines are
  // read at the end. It is asked before anything is stripped, because by
  // then there is nothing left to ask.
  const wasMarkup = /<[a-z][a-z0-9]*\b[^>]*>/i.test(raw);

  const plain = raw
    // A script or style block's *contents* are not advert text, so the
    // whole element goes, not just its tags.
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    // Block-level tags become line breaks, so a list pasted as markup
    // keeps the one-item-per-line shape the title search reads.
    .replace(/<\/?(p|div|br|li|tr|h[1-6]|ul|ol|section|article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#?[a-z0-9]{1,8};/gi, ' ')
    .replace(/\r\n?/g, '\n')
    // Bullet glyphs, and the dashes used as bullets, at the start of a line.
    .replace(/^[ \t]*[•·▪◦‣*+●-]+[ \t]+/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n');

  // `</li><li>` is two tags but one line ending, and a blank line between
  // every bullet would make a pasted page read as double spaced. Markup
  // carries its structure in its tags, so a run of breaks there is an
  // artefact of stripping them rather than a paragraph somebody typed —
  // which is exactly what it is in text that arrived as text.
  return (wasMarkup ? plain.replace(/\n{2,}/g, '\n') : plain.replace(/\n{3,}/g, '\n\n')).trim();
}

/**
 * Trims a candidate down to the title itself.
 * @param {string} line - A line that may hold a title and more besides.
 * @returns {string} The title part of it.
 */
function titlePart(line) {
  const [head] = String(line).split(TITLE_TAIL);
  const trimmed = head.replace(/[\s.,;:!?]+$/, '').trim();

  // Job boards print headings in capitals, and the headline is the
  // largest line on the page: "JUNIOR PROJECT MANAGER" across the top of
  // a CV reads as shouting rather than as a job title. A title with no
  // lower-case letter in it at all was styled, not written, so the case
  // is put back. One that mixes the two ("PMO Manager") is left alone.
  if (/[A-Z]/.test(trimmed) && !/[a-z]/.test(trimmed)) {
    return trimmed.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  }

  return trimmed;
}

/**
 * The first sentence of a line, for the title search.
 *
 * Split on a full stop followed by a space, so "Node.js" and "v2.1" are
 * not mistaken for sentence endings.
 *
 * @param {string} line - A line of the advert.
 * @returns {string} Its first sentence.
 */
function firstSentence(line) {
  return String(line)
    .split(/(?<=\.)\s/)[0]
    .replace(/\.$/, '');
}

/**
 * A word with its punctuation and capitals taken off, for comparing.
 * @param {string} word - One word.
 * @returns {string} Its letters, lowercased.
 */
function bare(word) {
  return String(word ?? '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/**
 * Words that follow the role when an advert opens by naming it.
 *
 * "Payroll administrator **to** run the monthly payroll", "Frontend
 * developer **needed** to build…", "Full stack developer **comfortable**
 * across the whole stack". The advert names the job and then says what
 * it is for, and this is the join between the two.
 *
 * Requiring one is what separates a role phrase from a sentence that
 * merely starts with a role word: "Lead client meetings and product
 * demonstrations" is a duty, not a vacancy for a "Lead", and "client"
 * is not in this set.
 */
const ROLE_CONNECTORS = new Set([
  'to',
  'needed',
  'wanted',
  'required',
  'sought',
  'with',
  'who',
  'for',
  'comfortable',
  'experienced',
  'responsible',
  'role',
  'position',
  'vacancy',
  'opportunity',
  'opening',
  'job',
]);

/**
 * First words that mean a line is a sentence about the job rather than
 * the job's name.
 *
 * "We are hiring a junior software developer…" names the role too, but
 * the introducing-sentence pass reads that shape properly; letting this
 * one have it first would give back "We are hiring a junior software
 * developer".
 */
const SENTENCE_STARTERS = new Set([
  'we',
  'you',
  'your',
  'our',
  'the',
  'this',
  'that',
  'these',
  'a',
  'an',
  'as',
  'is',
  'are',
  'be',
  'it',
  'they',
  'join',
  'about',
  'looking',
  'seeking',
  'hiring',
  'recruiting',
  'if',
  'do',
  'are',
]);

/**
 * Capitalises a role phrase lifted out of prose.
 *
 * Only the first letter of each word is touched, so "QA engineer"
 * becomes "QA Engineer" and "WordPress developer" becomes "WordPress
 * Developer" rather than "Qa Engineer" and "Wordpress Developer".
 *
 * @param {string} phrase - The phrase as the advert wrote it.
 * @returns {string} The phrase as a title.
 */
function asTitleCase(phrase) {
  return phrase.replace(/(^|\s)(\p{Ll})/gu, (match, space, letter) => space + letter.toUpperCase());
}

/**
 * The role an advert names in its opening words.
 *
 * The commonest shape of all, and the one a user is most likely to
 * paste: no heading, just the advert, which begins by naming the job.
 * "Payroll administrator to run the monthly payroll." "Frontend
 * developer needed to build responsive user interfaces." "Teacher to
 * plan and deliver lessons."
 *
 * The line is read from the left, and the shortest prefix ending in a
 * role noun wins — "Project manager to deliver software projects on
 * time" gives "Project manager", not the six words before "projects".
 * It is only accepted when the phrase is followed by one of the words
 * an advert uses to join the role to the work, which is what stops a
 * responsibility ("Lead client meetings") being read as a vacancy.
 *
 * @param {string} line - A line of the advert.
 * @returns {string} The role phrase, or an empty string.
 */
function leadingRole(line) {
  const words = firstSentence(line).split(/\s+/).filter(Boolean);
  if (words.length === 0 || SENTENCE_STARTERS.has(bare(words[0]))) return '';

  for (let length = 1; length <= Math.min(MAX_TITLE_WORDS, words.length); length += 1) {
    if (!ROLE_NOUN_SET.has(bare(words[length - 1]))) continue;

    // The phrase is the whole of a short line, or the advert carries on
    // in a way that says the phrase was the job's name.
    const follows = bare(words[length] ?? '');
    if (length === words.length || ROLE_CONNECTORS.has(follows)) {
      return asTitleCase(words.slice(0, length).join(' '));
    }
  }

  return '';
}

/**
 * Whether a phrase reads as a job title.
 *
 * Short, and ending in a word that names a role. The length test is what
 * keeps a sentence that happens to end in "manager" from being read as a
 * title; the role-noun test is what keeps a company strapline from being
 * read as one.
 *
 * @param {string} phrase - A candidate.
 * @returns {boolean} True when it reads as a job title.
 */
function looksLikeTitle(phrase) {
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > MAX_TITLE_WORDS) return false;

  const last = words
    .at(-1)
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  return ROLE_NOUN_SET.has(last);
}

/**
 * Works out what role an advert is for, when the user did not say.
 *
 * Four passes, in descending order of how sure each one is:
 *
 *   1. A labelled line — "Job Title: Junior Project Manager". When an
 *      advert states its own title there is nothing to guess.
 *   2. A line near the top that is short and ends in a role noun. This
 *      is the ordinary shape of a pasted advert, whose first or second
 *      line is its heading.
 *   3. The sentence that introduces the role — "As a Junior Project
 *      Manager at JD Software, you will…", "We are hiring a Staff
 *      Nurse". An advert that opens with several paragraphs about the
 *      company almost always has one of these.
 *   4. Nothing. An empty string is returned and the caller carries on
 *      without a title, which every step downstream already handles: the
 *      headline is left alone and the summary drops its closing
 *      sentence. A wrong title would corrupt both.
 *
 * @param {string} text - The advert, in any format.
 * @returns {string} The job title, or an empty string.
 */
export function inferJobTitle(text) {
  const lines = normaliseAdvertText(text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  // Pass 1: the advert labels its own title.
  for (const line of lines.slice(0, TITLE_SEARCH_LINES)) {
    const labelled = TITLE_LABEL.exec(line);
    if (labelled) {
      const candidate = titlePart(labelled[2]);
      if (candidate) return candidate;
    }
  }

  // Pass 2: a heading near the top.
  //
  // The first sentence of a line counts as well as the line itself,
  // because plenty of adverts are pasted as one paragraph that opens
  // with the title: "Backend Developer. We need someone to build REST
  // APIs…". The line is far too long to be a title; its first sentence
  // is the title.
  for (const line of lines.slice(0, TITLE_SEARCH_LINES)) {
    for (const part of [line, firstSentence(line)]) {
      const candidate = titlePart(part);
      if (looksLikeTitle(candidate)) return candidate;
    }
  }

  // Pass 3: the sentence that names the role.
  //
  // Anchored on the role noun and reading backwards over the words in
  // front of it, so "As a Junior Project Manager at JD Software" yields
  // "Junior Project Manager" and stops before the company.
  const match = INTRODUCTION.exec(lines.join('\n'));
  if (match) {
    // Title-cased, because this one is lifted out of a sentence: an
    // advert reading "we are hiring a junior software developer" would
    // otherwise put "junior software developer" across the top of the
    // CV in the same place a heading would have given capitals.
    const candidate = asTitleCase(titlePart(match[1]));
    if (looksLikeTitle(candidate)) return candidate;
  }

  // Pass 4: the advert opens by naming the role.
  //
  // Only the first few lines, because this is about how an advert
  // begins. Run over the whole of it, the same rule would read the
  // first bullet point of a responsibilities list as the job title.
  for (const line of lines.slice(0, OPENING_LINES)) {
    const candidate = leadingRole(line);
    if (candidate) return candidate;
  }

  return '';
}

/**
 * How many lines count as the opening of an advert.
 *
 * Enough to clear a company name and a strapline above the first real
 * sentence, and not enough to reach a list of duties.
 */
const OPENING_LINES = 3;

/**
 * The sentence an advert uses to name the role it is for.
 *
 * Built once rather than per call, because it is assembled from the
 * role-noun list and that list does not change at runtime.
 */
const INTRODUCTION = new RegExp(
  String.raw`\b(?:as|hiring|seeking|recruiting|looking for|role of|position of)\s+` +
    String.raw`(?:an?|our|the)?\s*((?:[A-Za-z][\w&./'-]*[ \t]+){0,4}?[\w&./'-]*(?:${ROLE_NOUNS.join('|')}))\b`,
  'i',
);

/**
 * Headings that mark where an advert stops describing the company and
 * starts describing the job.
 *
 * Adverts vary in almost every way except this one: somewhere below the
 * blurb there is a line that says "Responsibilities", "What you'll do"
 * or "Requirements", and everything after it is the work.
 */
const WORK_HEADING =
  /^(?:responsibilit|requirement|duties|key tasks|qualifications|essential|desirable|about the role|the role|role overview|what you.{0,3}ll (?:do|be doing)|what we.{0,3}re looking for|who you are|you will|your (?:role|responsibilities)|skills? (?:and|&) experience|experience required)/i;

/**
 * The part of an advert that describes the job rather than the company.
 *
 * The weighting has no way of telling the two apart, and a company
 * paragraph is exactly the kind of text that scores highly on a corpus
 * this size: "GovTech", "Salem", "licensing", "public sector" are rare
 * words, so they look distinctive, and a Junior Project Manager advert
 * came back offering "Public, Sector, Software, Licensing, Technology"
 * as the terms to put in a summary. They describe the employer. The
 * applicant's summary should mirror the work — project plans, status
 * reports, client requirements — which is what this finds.
 *
 * Returns an empty string when the advert has no such heading, which is
 * the signal to the caller to use the whole thing. Guessing a split on
 * an advert that does not announce one would be worse than not
 * splitting: half the requirements would go missing.
 *
 * @param {string} text - The advert, in any format.
 * @returns {string} The part of it that describes the work, or ''.
 */
export function workSection(text) {
  const lines = normaliseAdvertText(text).split('\n');
  const start = lines.findIndex((line) => WORK_HEADING.test(line.trim()));

  return start === -1 ? '' : lines.slice(start).join('\n');
}

/**
 * Reads a pasted advert into the shape a board job already has.
 *
 * Every feature that accepts a pasted advert — the rewrite, the match
 * analyser, the cover letter — needs the same three things done to it,
 * and each of them had the same two bugs because each resolved the
 * paste itself:
 *
 *   1. **Clean it.** Markup copied out of a browser reaches the
 *      weighting as the terms "p", "li" and "strong" otherwise.
 *   2. **Find the title**, because the box above the paste is optional
 *      and most people leave it empty.
 *   3. **Put the title into the text that gets weighted**, which is
 *      what a board job does with its own title. Without it the one
 *      term an advert is most reliably about is missing from the
 *      profile.
 *
 * Done here, once, so the three features cannot drift apart in what
 * they make of the same paste — a CV tailored for an advert and the
 * same advert analysed on the match page have to agree about what it
 * asks for, or the two numbers the user is shown are not comparable.
 *
 * @param {string} jobDescription - Whatever was pasted.
 * @param {string} [jobTitle] - What the user typed in the title box.
 * @returns {{jobText: string, jobTitle: string}} The advert as the
 *   algorithms expect it, and the title to show and store.
 */
export function readPastedAdvert(jobDescription, jobTitle = '') {
  const description = normaliseAdvertText(jobDescription ?? '');
  const title = String(jobTitle ?? '').trim() || inferJobTitle(description);

  return {
    jobText: title ? `${title}\n${description}` : description,
    jobTitle: title,
  };
}
