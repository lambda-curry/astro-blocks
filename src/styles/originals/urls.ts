// Static ?url imports for the original brand-pack stylesheets.
// Site Boulder's authored-source policy allows explicit relative ?url imports
// and rejects import.meta.glob(..., { query: "?url" }).
import architecture from "./architecture.css?url";
import cycle from "./cycle.css?url";
import halfspeed from "./halfspeed.css?url";
import kittiwake from "./kittiwake.css?url";
import larkin from "./larkin.css?url";
import northgate from "./northgate.css?url";
import oralhistory from "./oralhistory.css?url";
import plate from "./plate.css?url";
import restaurant from "./restaurant.css?url";
import tallgrass from "./tallgrass.css?url";

export const originalThemeUrls: Record<string, string> = {
  architecture,
  cycle,
  halfspeed,
  kittiwake,
  larkin,
  northgate,
  oralhistory,
  plate,
  restaurant,
  tallgrass,
};
