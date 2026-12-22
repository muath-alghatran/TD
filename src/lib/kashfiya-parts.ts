/**
 * أي جزء من الكشفية يخص شغل الطلب (برومت v3.0 §5.3): قراءات الكهرباء، وزوايا الميزان. تقرؤه صفحة
 * الطلب في اللوحة وإجراء «تم التسليم» ليعرفا ما يُملأ قبل الإصدار.
 */
import type { DocumentContext } from "@/lib/data/documents";
import type { RequestKind } from "@/lib/db/types";
import { requestServices, type RequestServiceRow } from "@/lib/request-services";

/** جزآ الكشفية في الوثيقة: قراءات الكهرباء، وزوايا الميزان — وقد يجتمعان في طلب واحد */
export interface KashfiyaParts {
  electrical: boolean;
  alignment: boolean;
}

/** ما يلزم من الطلب لتحديد جزأي الكشفية */
export interface KashfiyaRequest {
  kind: RequestKind;
  service_key: string;
  services?: RequestServiceRow[];
}

/**
 * الحجز بكل خدماته: جزء الكهرباء إذا فيه خدمة كهرباء، وجزء الميزان إذا فيه خدمة ميزان، وكلاهما إذا
 * اجتمعتا، و«أخرى» وحدها بلا كشفية.
 */
export function kashfiyaParts(request: KashfiyaRequest, context: DocumentContext): KashfiyaParts {
  switch (request.kind) {
    case "booking": {
      const specialties = requestServices(request).map((s) => (s.service_slug ? context.serviceSpecialty[s.service_slug] : undefined));
      return { electrical: specialties.includes("electrical"), alignment: specialties.includes("alignment") };
    }
    case "part": {
      const system = context.partTypes[request.service_key]?.system;
      return { electrical: system === "electrical" || system === "ac", alignment: system === "chassis" };
    }
    // المفاتيح وتصفية الكهرباء ضمن تخصص الكهرباء
    case "keys":
    case "tasfiya":
      return { electrical: true, alignment: false };
    default:
      return { electrical: false, alignment: false };
  }
}
