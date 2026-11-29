import { requireWorkspace } from "@/server/auth/guards";
import { quotePdf } from "@/features/quotes/server";

/** GET /[ws]/quotes/[quoteId]/pdf → the quote as a PDF download. */
export async function GET(_req: Request, { params }: { params: Promise<{ ws: string; quoteId: string }> }) {
  const { ws, quoteId } = await params;
  const { workspace } = await requireWorkspace(ws);
  const pdf = await quotePdf(quoteId, workspace.id);
  if (!pdf) return new Response("Quote not found", { status: 404 });
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdf.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
