declare module "exifr/dist/lite.esm.mjs" {
  import exifr from "exifr";
  export default exifr;
}

/** The live site, e.g. https://coody-sepia.vercel.app (set at build time). */
declare const __SITE__: string;
