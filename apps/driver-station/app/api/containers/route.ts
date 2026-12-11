import { listContainerPackages } from "@/lib/containers";

export async function GET() {
  try {
    return Response.json({ packages: await listContainerPackages() });
  } catch (err) {
    console.error("Container list error:", err);
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
