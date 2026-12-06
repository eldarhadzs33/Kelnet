import { redirect } from "next/navigation";

export default async function RestaurantIndex({ params }: PageProps<"/r/[slug]">) {
  const { slug } = await params;
  redirect(`/r/${encodeURIComponent(slug)}/menu`);
}
