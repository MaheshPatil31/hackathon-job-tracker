import { EntryDetailPage } from "@/components/EntryDetailPage";

export const dynamic = "force-dynamic";

export default async function EntryDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EntryDetailPage id={id} />;
}
