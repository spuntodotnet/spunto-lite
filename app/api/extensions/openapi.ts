import { z } from "zod"
import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Search VS Code extensions",
    description:
      "Against the registry the workers' code-server installs from (Open VSX, or EXTENSIONS_GALLERY). With `id`: whether that extension exists (`ExtensionLookup`). With `q`: search results. With neither: the curated suggestions.",
    tags: ["Extensions"],
    query: z.object({
      q: z.string().optional().describe("Text to search for"),
      id: z.string().optional().describe("An extension id (`publisher.name`) to look up; takes precedence over `q`"),
    }),
    response: { type: "ExtensionsResponse", from: "lib/extension-registry.ts" },
    errors: [503],
  },
})
