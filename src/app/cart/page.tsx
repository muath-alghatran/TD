import type { Metadata } from "next";
import { CartScreen } from "@/components/cart/CartScreen";
import { PageHead } from "@/components/shell/PageHead";
import { PageTransition } from "@/components/shell/PageTransition";
import { TopBar } from "@/components/shell/TopBar";

export const metadata: Metadata = { title: "السلة", robots: { index: false, follow: false } };

/** السلة: صفحة ثابتة، وبنودها من جهاز العميل (أو حسابه) تُرسم بعد الترطيب في مكان محجوز */
export default function CartPage() {
  return (
    <>
      <TopBar back="/parts" />
      <PageTransition>
        <main id="main" className="screen has-actionbar">
          <PageHead title="السلة" back="/parts" className="page narrow" />
          <CartScreen />
        </main>
      </PageTransition>
    </>
  );
}
