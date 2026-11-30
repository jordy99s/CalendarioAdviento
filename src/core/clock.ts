/** Injectable clock. The dev simulator replaces `clock.now`. */
export const clock = { now: (): Date => new Date() };
