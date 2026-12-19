/** The order a song's music video is made in. */
const steps: RegExp[] = [
  /^create music video\b/i,
  /^finalize music video concept\b/i,
  /^record music video\b/i,
  /^edit video after recording\b/i,
  /^edit( full)? music video\b(?! shorts)/i,
  /^edit music video shorts\b/i,
];

/** Position of a music video task in that order, or -1 when the title is something else. */
export function musicVideoStep(title: string): number {
  return steps.findIndex(step => step.test(title));
}

/** Sorts by title, except a song's music video tasks stay together in the order they are done. */
export function musicVideoSortKey(title: string): string {
  const step = musicVideoStep(title);
  if (step < 0) return title;
  return `Create Music Video ${title.replace(steps[step], "").trim()} ${step}`;
}
