/**
 * The studio's own look: white, with one calm blue. Everything the studio draws for itself uses it, and a project that says nothing else starts with it.
 * To give one project its own look, change `projects/<id>/theme.json`, not this file.
 */
export const IDENTITY = {
  blue: '#3D63EE',
  /** The same blue, lighter and darker. */
  sky: '#8AA2FA', ink: '#141B2E',
  wash: '#EAEFFF', wall: '#F6F8FF', line: '#DCE3F5', soft: '#566077',
} as const;
