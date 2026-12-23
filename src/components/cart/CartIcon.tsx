/**
 * أيقونتا السلة والناقص بنفس رسم أيقونات الموقع (Lucide، رخصة ISC، خط 1.5 بلون النص الحالي). هنا لا في
 * src/components/ui/Icon.tsx لأن قائمة الأيقونات العامة خارج ملفات هذا المسار.
 */
const PATHS = {
  cart: (
    <>
      <circle cx="8" cy="21" r="1" />
      <circle cx="19" cy="21" r="1" />
      <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
    </>
  ),
  minus: <path d="M5 12h14" />,
} as const;

export function CartIcon({ name = "cart", size = 20, strokeWidth = 1.5 }: { name?: keyof typeof PATHS; size?: number; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
