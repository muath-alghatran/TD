import type { Metadata } from "next";
import { ContentTabs } from "@/components/admin/content/ContentTabs";
import { PageHeader } from "@/components/admin/kit/PageHeader";
import { MediaLibrary } from "@/components/admin/media/MediaLibrary";
import { requireSection } from "@/components/admin/shell/guard";
import { sectionByKey } from "@/components/admin/shell/sections";
import { listLibrary } from "@/lib/db/admin/media";

const SECTION = sectionByKey("content");

export const metadata: Metadata = { title: `مكتبة الصور — ${SECTION.label}` };

/** مكتبة الصور: رفع بنص بديل إلزامي، وبحث، واستبدال في المكان، وحذف للقائد */
export default async function ContentMediaPage() {
  const { db, staff } = await requireSection("content");
  const page = await listLibrary(db, { q: "", kind: "all", page: 1 });
  return (
    <>
      <PageHeader title={SECTION.label} description="صور القطع والسيارات والمفاتيح. الصور تنضغط وتنحذف بياناتها المخفية قبل الرفع، ولازم لكل صورة نص بديل." />
      <ContentTabs current="media" />
      <MediaLibrary initial={page} canDelete={staff.role === "leader"} />
    </>
  );
}
