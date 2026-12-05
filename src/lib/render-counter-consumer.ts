/* Astro Blocks — render-counter consumer check — MIT — https://github.com/lambda-curry/astro-blocks
   Concrete EmDash App.Locals consumer: what a host page sees once src/env.d.ts declares the
   counter fields. Before that declaration existed, `locals.astroBlocks*` was an unknown
   property on the empty App.Locals surface and this file failed `astro check`. It must keep
   passing: the fields exist, are optional numbers, and host code needs no cast. */
export function indexRegisterInstance(locals: App.Locals): number | undefined {
  const seen: number | undefined = locals.astroBlocksIndexRegister;
  return seen;
}

export function posterBillInstance(locals: App.Locals): number | undefined {
  const seen: number | undefined = locals.astroBlocksHeroPosterBill;
  return seen;
}
