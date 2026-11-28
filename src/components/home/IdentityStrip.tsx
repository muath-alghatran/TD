import Link from "next/link";
import { Shield } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";
import { CENTER } from "@/lib/center-info";
import { WireNode } from "./WireNode";

/** بطاقة الهوية المختصرة — كلها رابط إلى صفحة «هوية ترست درايف» */
export function IdentityStrip() {
  return (
    <section className="page home-sec">
      <WireNode kind="ring" />
      <Link href="/about" className="card ident" data-reveal>
        <Shield size={40} />
        <span className="ident-text">
          <span className="ident-say">{CENTER.belief}</span>{" "}
          <span className="ident-go">
            هوية ترست درايف
            <Icon name="chevronLeft" size={18} strokeWidth={2} />
          </span>
        </span>
      </Link>
    </section>
  );
}
