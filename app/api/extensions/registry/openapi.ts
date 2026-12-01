import { describe } from "@/lib/openapi"

export default describe({
  GET: {
    summary: "Get the active extension registry",
    description: "Which registry extension ids are resolved against: Open VSX, or the gallery set in EXTENSIONS_GALLERY.",
    tags: ["Extensions"],
    response: "ExtensionRegistryInfo",
  },
})
