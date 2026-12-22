"use client";

import Link from "next/link";
import { ActionBar } from "@/components/shell/ActionBar";
import { Icon } from "@/components/ui/Icon";

/** شريط وثيقة الصيانة: طباعة A4 (ومنها «حفظ بتنسيق PDF») وصفحة التحقق برمزها */
export function DocumentActions({ verifyHref }: { verifyHref: string }) {
  return (
    <ActionBar>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => window.print()}>
        <Icon name="printer" size={20} />
        اطبع A4
      </button>
      <Link href={verifyHref} className="btn btn-secondary btn-lg">
        <Icon name="qrCode" size={20} />
        صفحة التحقق
      </Link>
    </ActionBar>
  );
}
