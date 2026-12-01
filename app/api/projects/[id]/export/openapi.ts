import { z } from "zod"
import { ProjectSpecSchema } from "@spunto/build/spec"
import { describe } from "@/lib/openapi"
import { PortsAttributesSchema } from "@/lib/ports"

/** `ProjectExport` (lib/project-export.ts) as a schema: the shared spec, plus Lite's extras on its project. */
const ProjectExportSchema = ProjectSpecSchema.extend({
  project: ProjectSpecSchema.shape.project.extend({
    portsAttributes: PortsAttributesSchema.optional(),
    taskReviewParkAfterMinutes: z.number().int().min(0).max(24 * 60).optional(),
    ide: z.boolean().optional(),
  }),
})

export default describe({
  GET: {
    summary: "Export a project",
    description:
      "Downloads the project's portable spec as a JSON file (`content-disposition: attachment`), which Lite or Spunto Cloud can import. Secrets travel as names only, never values.",
    tags: ["Projects"],
    response: { schema: ProjectExportSchema, description: "The project's spec, as an attachment" },
    errors: [404],
  },
})
