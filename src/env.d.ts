/// <reference types="astro/client" />

// Astro Blocks render-local counters.
//
// Blocks that can repeat on one page (index register, playbills, inline media,
// poster bills) keep a 1-based instance number on Astro.locals for the current
// page render so generated heading ids stay distinct, including two blocks with
// the same title. The fields are additive: hosts that declare their own
// App.Locals fields are unaffected, and hosts that never touch these keys keep
// the same behavior as before this surface existed.
declare namespace App {
  interface Locals {
    /** 1-based instance of the index register on this page render. */
    astroBlocksIndexRegister?: number;
    /** 1-based instance of the playbill on this page render. */
    astroBlocksHeroPlaybill?: number;
    /** 1-based instance of the inline media hero on this page render. */
    astroBlocksHeroInlineMedia?: number;
    /** 1-based instance of the poster bill on this page render. */
    astroBlocksHeroPosterBill?: number;
  }
}
