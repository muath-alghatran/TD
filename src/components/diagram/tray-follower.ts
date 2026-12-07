/**
 * شريط بطاقات القطع على الجوال: صف أفقي يُسحب، والبطاقة الأقرب لوسطه تضيء موضعها في الرسم، والقطعة
 * التي تُختار من الرسم تتوسط بطاقتها الشريط. على الكمبيوتر البطاقات شبكة بلا تمرير فلا يعمل شيء هنا.
 * منقول من سلوك النموذج المرجعي docs/design/v2/vehicle-diagram.html.
 */

/** مهلة هدوء التمرير قبل قراءة البطاقة الوسطى */
const SETTLE_MS = 120;
/** مدة تجاهل أحداث التمرير بعد توسيط بطاقة برمجياً، حتى لا يرد الشريط على حركته نفسها */
const LOCK_MS = 700;

export interface TrayFollower {
  /** يوسّط بطاقة القطعة في الشريط */
  centre: (tray: HTMLElement, key: string) => void;
  /** يُنادى مع كل حدث تمرير: بعد أن يهدأ الشريط يرسل مفتاح البطاقة الأقرب لوسطه */
  scrolled: (tray: HTMLElement, onSettle: (key: string) => void) => void;
  cancel: () => void;
}

const scrolls = (tray: HTMLElement): boolean => tray.scrollWidth > tray.clientWidth + 4;

const cards = (tray: HTMLElement): HTMLElement[] => Array.from(tray.children).filter((li): li is HTMLElement => li instanceof HTMLElement);

const centreOf = (el: Element): number => {
  const box = el.getBoundingClientRect();
  return box.left + box.width / 2;
};

export function createTrayFollower(): TrayFollower {
  let lockUntil = 0;
  let timer = 0;
  return {
    centre(tray, key) {
      // اختيار صريح يلغي قراءة وسط الشريط المؤجلة من تمرير سبقه بلحظة، فلا تغلب البطاقةُ الوسطى ضغطةَ العميل
      window.clearTimeout(timer);
      if (!scrolls(tray)) return;
      const card = cards(tray).find((li) => li.dataset.part === key);
      if (!card) return;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      lockUntil = Date.now() + LOCK_MS;
      tray.scrollBy({ left: centreOf(card) - centreOf(tray), behavior: calm ? "auto" : "smooth" });
    },
    scrolled(tray, onSettle) {
      if (Date.now() < lockUntil) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!tray.isConnected || !scrolls(tray)) return;
        const centre = centreOf(tray);
        let best: string | null = null;
        let bd = Infinity;
        for (const li of cards(tray)) {
          const d = Math.abs(centreOf(li) - centre);
          if (d < bd) {
            bd = d;
            best = li.dataset.part ?? null;
          }
        }
        if (best) onSettle(best);
      }, SETTLE_MS);
    },
    cancel() {
      window.clearTimeout(timer);
    },
  };
}
