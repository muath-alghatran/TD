import type { CertificateData } from "@/lib/certificate-schema";
import { groupVin, isCompleteVin } from "@/lib/vin";
import "./document.css";

export function Example({ children = "مثال" }: { children?: string }) {
  return <span className="cert-example">{children}</span>;
}

/** رقم لاتيني معزول الاتجاه: السالب وعلامة الدرجة والمدى في مكانها داخل سطر عربي */
export function Num({ children }: { children: string }) {
  return (
    <bdi dir="ltr" className="cert-num">
      {children}
    </bdi>
  );
}

/**
 * بيانات السيارة في الوثيقة وصفحة التحقق: الماركة والموديل والجيل بما هو موجود منها، والسنة ورقم
 * الهيكل إن سُجّلا وإلا «غير مسجّلة» و«غير مسجّل» (منتقي السيارة يكتفي بالجيل ولا يسأل السنة).
 * السيارة المكتوبة كتابة حرة تُعرض كما كتبها العميل، وسنتها تظهر حين تُعرف فقط.
 */
export function VehicleFacts({ vehicle }: { vehicle: CertificateData["vehicle"] }) {
  const hasGeneration = Boolean(vehicle.generationLabel || vehicle.generationCode);
  return (
    <dl className="cert-grid cert-vehicle">
      {vehicle.make ? (
        <>
          <div>
            <dt>الماركة</dt>
            <dd>{vehicle.make}</dd>
          </div>
          <div>
            <dt>الموديل</dt>
            <dd>{vehicle.model}</dd>
          </div>
        </>
      ) : (
        <div className="cert-grid-wide">
          <dt>السيارة كما كتبها العميل</dt>
          <dd>{vehicle.label ?? "غير محددة"}</dd>
        </div>
      )}
      {hasGeneration && (
        <div>
          <dt>الجيل</dt>
          <dd>
            {vehicle.generationLabel && <Num>{vehicle.generationLabel}</Num>}
            {vehicle.generationLabel && vehicle.generationCode && " "}
            {vehicle.generationCode && <span className="cert-code">{vehicle.generationCode}</span>}
          </dd>
        </div>
      )}
      {(vehicle.year !== null || Boolean(vehicle.make)) && (
        <div>
          <dt>السنة</dt>
          <dd>{vehicle.year !== null ? <Num>{String(vehicle.year)}</Num> : <span className="cert-absent">غير مسجّلة</span>}</dd>
        </div>
      )}
      <div className="cert-grid-vin">
        <dt>رقم الهيكل</dt>
        <dd>
          {vehicle.vin ? (
            <>
              <Num>{isCompleteVin(vehicle.vin) ? groupVin(vehicle.vin) : vehicle.vin}</Num>
              {vehicle.vinIsExample && <Example />}
            </>
          ) : (
            <span className="cert-absent">غير مسجّل</span>
          )}
        </dd>
      </div>
    </dl>
  );
}
