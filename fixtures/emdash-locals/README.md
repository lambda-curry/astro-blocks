# EmDash locals fixture

A consumer whose `App.Locals` is concrete, as an EmDash site's is: EmDash's `locals.d.ts` declares a required
`emdash: EmDashHandlers` and an optional `user`. The gallery declares no locals, so it cannot catch a block that
casts `Astro.locals` in a way such a site rejects (TS2352). CI runs `astro check` here over the blocks that keep a
render-local counter in `Astro.locals`.

    npx astro check --root fixtures/emdash-locals
