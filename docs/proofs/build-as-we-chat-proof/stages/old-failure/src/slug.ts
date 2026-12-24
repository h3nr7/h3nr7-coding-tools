/** A title as the last part of a link: lower case, words joined by hyphens. */
export const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
