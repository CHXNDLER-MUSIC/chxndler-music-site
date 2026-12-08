import SharedSetlist from "@/components/setlists/SharedSetlist";
export default async function SharedSetlistPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedSetlist token={token} />;
}
