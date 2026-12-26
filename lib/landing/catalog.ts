// The section catalogue the editor's drag library reads: one row per section type the page can carry,
// in the words the editor shows. The rows themselves live in `section-meta.ts`, which imports nothing,
// so the browser bundle can read the library without dragging the page builder in with it. The renderer
// reads the same file for the page's section keys — one source, two readers.
export {
  SECTION_META as SECTION_CATALOG,
  SECTION_META_GROUPS as SECTION_GROUPS,
  SECTION_META_MAP as SECTION_CATALOG_MAP,
  SECTION_META_KEYS as CATALOG_KEYS,
  sectionMeta as catalogEntry,
  sectionMetaInSync as catalogInSync,
} from "./section-meta";
export type { SectionMeta as SectionCatalogEntry, SectionGroup } from "./section-meta";
