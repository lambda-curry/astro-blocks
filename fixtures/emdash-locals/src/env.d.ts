// The shape of EmDash 1.7's App.Locals augmentation (emdash/locals.d.ts): a required, concretely typed member is what
// makes a cast to Record<string, unknown> an error (TS2352) in a real site.
interface EmDashHandlers {
  handle(request: Request): Promise<Response>;
}
interface User {
  id: string;
  email: string;
}
declare namespace App {
  interface Locals {
    emdash: EmDashHandlers;
    user?: User;
    __playgroundDb?: unknown;
  }
}
