import { Shield } from "@/components/brand/Brand";
import { Icon, type IconName } from "@/components/ui/Icon";

/**
 * علامة رأس الدخول: مربع أيقونة في الفاتح، ودرع TD في الليلي (docs/design/round2/dark-login.html).
 * الاثنان في الـDOM ويظهر أحدهما بالرمزين --login-ic و--login-shield في globals.css.
 */
export function LoginMark({ icon }: { icon: IconName }) {
  return (
    <>
      <span className="login-shield" aria-hidden="true">
        <Shield size={44} />
      </span>
      <span className="tile-ic login-ic">
        <Icon name={icon} size={26} strokeWidth={1.75} />
      </span>
    </>
  );
}
