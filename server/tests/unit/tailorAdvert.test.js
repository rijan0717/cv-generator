/**
 * Unit tests for reading a pasted advert.
 *
 * The board hands the rewrite a title, a description and a list of skill
 * tags. A user pastes whatever was on the clipboard, and these are the
 * shapes that actually arrive: a heading on the first line, a heading
 * buried under three paragraphs about the company, a labelled field, a
 * page of HTML, a bulleted list, a block of capitals, and text with no
 * title in it at all.
 *
 * The last of those is the important one. Returning nothing is a correct
 * answer: the headline is then left alone, which is a small loss. A
 * wrong guess puts a job the advert never mentioned on the first line of
 * the user's CV, which is a large one.
 */
import { describe, it, expect } from 'vitest';
import {
  inferJobTitle,
  normaliseAdvertText,
  workSection,
} from '../../src/algorithms/tailor/advert.js';

describe('normaliseAdvertText', () => {
  it('leaves plain text alone but for its spacing', () => {
    expect(normaliseAdvertText('Project Manager\n\nWe need someone.')).toBe(
      'Project Manager\n\nWe need someone.',
    );
  });

  it('strips markup pasted out of a careers page', () => {
    const html = '<h2>Project Manager</h2><p>Lead <strong>client</strong> meetings.</p>';

    expect(normaliseAdvertText(html)).toBe('Project Manager\nLead client meetings.');
  });

  it('turns a markup list into one item per line', () => {
    const html = '<ul><li>Develop plans</li><li>Report to clients</li></ul>';

    expect(normaliseAdvertText(html)).toBe('Develop plans\nReport to clients');
  });

  it('drops a script block whole, not just its tags', () => {
    const html = '<p>Project Manager</p><script>track("apply")</script>';

    expect(normaliseAdvertText(html)).not.toContain('track');
  });

  it('decodes the entities a copied page carries', () => {
    expect(normaliseAdvertText('Sales&nbsp;&amp;&nbsp;Marketing')).toBe('Sales & Marketing');
  });

  it('removes bullet glyphs from the front of a line', () => {
    expect(normaliseAdvertText('• Lead meetings\n- Write reports')).toBe(
      'Lead meetings\nWrite reports',
    );
  });

  it('collapses a pasted page that arrives as mostly blank lines', () => {
    expect(normaliseAdvertText('One\n\n\n\n\nTwo')).toBe('One\n\nTwo');
  });

  it('answers for nothing at all', () => {
    expect(normaliseAdvertText('')).toBe('');
    expect(normaliseAdvertText(null)).toBe('');
    expect(normaliseAdvertText(undefined)).toBe('');
  });
});

describe('inferJobTitle', () => {
  it('reads a heading on the first line', () => {
    expect(inferJobTitle('Junior Project Manager\nJD Software\nAbout us...')).toBe(
      'Junior Project Manager',
    );
  });

  it('stops a heading at the location and working arrangement', () => {
    expect(inferJobTitle('Junior Project Manager – Salem, MA (Hybrid)\nAbout us...')).toBe(
      'Junior Project Manager',
    );
  });

  it('prefers a labelled title wherever it sits', () => {
    const advert = 'Acme Corporation\nWe build software.\nPosition: Backend Developer\nAbout...';

    expect(inferJobTitle(advert)).toBe('Backend Developer');
  });

  it('finds the role in the sentence that introduces it', () => {
    // The shape of the advert this bug was reported for: three
    // paragraphs about the company before the role is named at all.
    const advert =
      'About JD Software\n' +
      'JD Software is a growing GovTech company based in Salem, MA.\n\n' +
      'Are you an energetic professional? As a Junior Project Manager at JD Software, ' +
      'you will work as part of a dedicated team of engineers.';

    expect(inferJobTitle(advert)).toBe('Junior Project Manager');
  });

  it('reads "we are hiring a …"', () => {
    expect(inferJobTitle('We are hiring a Staff Nurse to join our ward team in Leeds.')).toBe(
      'Staff Nurse',
    );
  });

  it('puts the case back on a heading printed in capitals', () => {
    // The headline is the largest line on a CV, and a job board's styling
    // is not a reason for it to shout.
    expect(inferJobTitle('SENIOR PROJECT MANAGER\nWe want you.')).toBe('Senior Project Manager');
  });

  it('reads a title out of pasted markup', () => {
    expect(inferJobTitle('<h1>Marketing Intern</h1><ul><li>Draft copy</li></ul>')).toBe(
      'Marketing Intern',
    );
  });

  it('reads a title out of a bulleted list with a labelled line', () => {
    expect(inferJobTitle('• Lead client meetings\n• Write reports\nRole: Business Analyst')).toBe(
      'Business Analyst',
    );
  });

  it('returns nothing rather than guess when no role is named', () => {
    const advert =
      'We are a friendly team in central Kathmandu and we are growing fast. ' +
      'Get in touch if that sounds like the kind of place you would enjoy.';

    expect(inferJobTitle(advert)).toBe('');
  });

  it('does not read a long sentence as a title because it ends in a role word', () => {
    const advert =
      'Every one of the people we have hired over the last two years was once a junior ' +
      'developer\nApply today.';

    expect(inferJobTitle(advert)).toBe('');
  });

  it('answers for nothing at all', () => {
    expect(inferJobTitle('')).toBe('');
    expect(inferJobTitle(null)).toBe('');
  });
});

describe('workSection', () => {
  const advert =
    'About JD Software\n' +
    'JD Software is a GovTech company in Salem, MA, specialising in licensing.\n' +
    'Responsibilities will include\n' +
    'Develop project plans, schedules and status reports\n' +
    'Lead client meetings';

  it('returns the part of the advert that describes the work', () => {
    const work = workSection(advert);

    expect(work).toContain('project plans');
    expect(work).not.toContain('GovTech');
  });

  it('recognises the other headings an advert uses for it', () => {
    expect(workSection('Blurb\nWhat you will do\nLead meetings')).toContain('Lead meetings');
    expect(workSection('Blurb\nRequirements\nFive years of experience')).toContain('Five years');
    expect(workSection('Blurb\nAbout the role\nYou will lead')).toContain('You will lead');
  });

  it('returns nothing when the advert announces no such split', () => {
    // The signal to the caller to weigh the whole advert. Guessing a
    // split that is not there would lose half the requirements.
    expect(workSection('We need a project manager. Start in January.')).toBe('');
  });
});

describe('inferJobTitle — an advert pasted as one paragraph', () => {
  it('reads the title out of the opening sentence', () => {
    const advert =
      'Backend Developer. We need someone to build REST APIs with Node.js, Express and ' +
      'MongoDB. Docker and AWS experience is essential.';

    expect(inferJobTitle(advert)).toBe('Backend Developer');
  });

  it('does not take a sentence that merely ends in a role word', () => {
    expect(
      inferJobTitle('This is the perfect first job for a graduate developer. Apply now.'),
    ).toBe('');
  });
});

/**
 * The commonest shape of all, and the one the title search missed.
 *
 * Measured over the 32 seed adverts in `seedJobDescriptions.json`: when
 * the advert is pasted as its body alone, with no heading above it, the
 * search recovered a title in 1 of 32. Almost every advert opens by
 * naming the role — "Payroll administrator to run the monthly payroll"
 * — but that line is a sentence, too long to be read as a heading, and
 * it carries none of the "we are hiring" wording the introducing-
 * sentence pass looks for. With this pass it is 32 of 32.
 */
describe('inferJobTitle — an advert that opens by naming the role', () => {
  it('reads the role out of the opening words', () => {
    expect(inferJobTitle('Payroll administrator to run the monthly payroll. You will…')).toBe(
      'Payroll Administrator',
    );
    expect(inferJobTitle('Frontend developer needed to build responsive interfaces.')).toBe(
      'Frontend Developer',
    );
    expect(inferJobTitle('Full stack developer comfortable across the whole stack.')).toBe(
      'Full Stack Developer',
    );
  });

  it('takes the shortest phrase that names a role', () => {
    // Not "Project manager to deliver software projects", which also
    // ends in a word the list knows.
    expect(inferJobTitle('Project manager to deliver software projects on time.')).toBe(
      'Project Manager',
    );
  });

  it('reads a one-word role', () => {
    expect(inferJobTitle('Teacher to plan and deliver lessons and assess progress.')).toBe(
      'Teacher',
    );
  });

  it('keeps the capitals the advert already uses', () => {
    expect(inferJobTitle('QA engineer to own testing across our web platform.')).toBe(
      'QA Engineer',
    );
    expect(inferJobTitle('WordPress developer to build client websites.')).toBe(
      'WordPress Developer',
    );
  });

  it('title-cases a role lifted out of a sentence', () => {
    // The headline is a heading wherever the advert happened to put the
    // words, so prose capitals are not carried onto the CV.
    expect(inferJobTitle('We are hiring a junior software developer to build web apps.')).toBe(
      'Junior Software Developer',
    );
  });

  it('does not read a duty as a vacancy', () => {
    // "Lead" names a role, but "Lead client meetings" is something the
    // post-holder does. The word after the role is what separates them.
    expect(inferJobTitle('Lead client meetings and product demonstrations.')).toBe('');
    expect(inferJobTitle('Develop and document client requirements.')).toBe('');
  });

  it('does not read a sentence about the company as the role', () => {
    expect(inferJobTitle('Our engineer culture is what makes this place work.')).toBe('');
  });

  it('only looks at the opening, not at every line', () => {
    // Run over the whole advert, this rule would read the first duty in
    // a responsibilities list as the job title.
    const advert =
      'About Acme\nWe are growing fast in Kathmandu this year.\nWe build software for banks.\n' +
      'Analyst to review the numbers\nOther duties as required.';

    expect(inferJobTitle(advert)).toBe('');
  });
});
