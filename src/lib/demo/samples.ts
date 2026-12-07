/**
 * «طلبات مثال» للوحة التجريبية: طلبات متنوعة بأنواعها ومراحلها لعملاء مثال بأرقام وهمية
 * واضحة (0500000xxx). لا تظهر في «طلباتي» لعميل حقيقي لأن أرقامها مختلفة.
 * المعتمد منها ثلاثة طلبات أطقم مفاتيح بمبلغ مثال يكتبه المشرف عند الاعتماد (ليس سعراً معلناً:
 * الموقع لا يعرض أي سعر)، والباقي «تحت المراجعة» بلا مبلغ حتى يعتمده المشرف.
 */
import { KEY_SET_FULFILLMENT, KEY_SET_NAMES, KEY_SET_UNKNOWN } from "@/data/key-sets";
import { applyPatch, buildRequest } from "./requests";
import type { NewRequest, RequestRow, RequestStage } from "./types";

/** مبلغ طلبات المثال المعتمدة بالهللة — للعرض التجريبي في اللوحة فقط، رقم مثال مدوّر لا يطابق أي سعر سابق */
const SAMPLE_AMOUNT = 10000;

const KEY_DETAILS = [{ label: "الاستلام", value: KEY_SET_FULFILLMENT }];

interface Sample {
  input: NewRequest;
  /** قبل كم ساعة أُرسل */
  hoursAgo: number;
  stages: { stage: RequestStage; patch?: Partial<RequestRow> }[];
}

function day(offsetDays: number, from: Date): string {
  const d = new Date(from);
  d.setDate(d.getDate() + offsetDays);
  // الجمعة إجازة: نقدّمه يوماً
  if (d.getDay() === 5) d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function sampleRequests(now: Date = new Date()): RequestRow[] {
  const samples: Sample[] = [
    {
      input: {
        kind: "booking",
        customer_name: "عبدالله (مثال)",
        customer_phone: "0500000101",
        vehicle_id: null,
        vehicle_slug: "toyota-camry",
        vehicle_label: "تويوتا كامري 2019",
        service_key: "electrical-check",
        service_label: "فحص كهرباء وكمبيوتر",
        slot_date: day(1, now),
        slot_time: "10:00",
        notes: "لمبة المكينة شابة",
        details: [],
      },
      hoursAgo: 2,
      stages: [],
    },
    {
      input: {
        kind: "keys",
        customer_name: "فهد (مثال)",
        customer_phone: "0500000102",
        vehicle_id: null,
        vehicle_slug: "hyundai-elantra",
        vehicle_label: "هيونداي إلنترا 2021",
        vehicle_generation_id: "hyundai-elantra-cn7",
        service_key: "hyundai-elantra-cn7-smart",
        service_label: KEY_SET_NAMES.smart,
        slot_date: null,
        slot_time: null,
        notes: "",
        details: KEY_DETAILS,
      },
      hoursAgo: 5,
      stages: [{ stage: "confirmed", patch: { approved_date: day(2, now), approved_time: "17:00", amount: SAMPLE_AMOUNT, payment_type: "full" } }],
    },
    {
      input: {
        kind: "tasfiya",
        customer_name: "سعد (مثال)",
        customer_phone: "0500000103",
        vehicle_id: null,
        vehicle_slug: "honda-accord",
        vehicle_label: "هوندا أكورد 2015",
        service_key: "accord-2013-2017",
        service_label: "تصفية كهرباء أكورد",
        slot_date: day(3, now),
        slot_time: "16:30",
        notes: "",
        details: [{ label: "الجودة", value: "وكالة" }],
      },
      hoursAgo: 26,
      stages: [],
    },
    {
      input: {
        kind: "part",
        customer_name: "ماجد (مثال)",
        customer_phone: "0500000104",
        vehicle_id: null,
        vehicle_slug: "nissan-patrol",
        vehicle_label: "نيسان باترول 2017",
        service_key: "alternator",
        service_label: "دينمو",
        slot_date: null,
        slot_time: null,
        notes: "",
        details: [
          { label: "الجودة", value: "درجة أولى" },
          { label: "طريقة الاستلام", value: "تركيب في مركز حائل" },
        ],
        promise_days_min: 3,
        promise_days_max: 4,
      },
      hoursAgo: 50,
      stages: [],
    },
    {
      input: {
        kind: "tow",
        customer_name: "نواف (مثال)",
        customer_phone: "0500000105",
        vehicle_id: null,
        vehicle_slug: "gmc-yukon",
        vehicle_label: "جي إم سي يوكن 2016",
        service_key: "tow",
        service_label: "طلب سطحة",
        slot_date: null,
        slot_time: null,
        notes: "",
        details: [
          { label: "المشكلة", value: "ما تشتغل" },
          { label: "الموقع", value: "حي النقرة" },
        ],
      },
      hoursAgo: 1,
      stages: [],
    },
    {
      input: {
        kind: "keys",
        customer_name: "خالد (مثال)",
        customer_phone: "0500000107",
        vehicle_id: null,
        vehicle_slug: "toyota-land-cruiser",
        vehicle_label: "تويوتا لاندكروزر 2014",
        vehicle_generation_id: "toyota-land-cruiser-j200",
        service_key: KEY_SET_UNKNOWN.key,
        service_label: KEY_SET_UNKNOWN.label,
        slot_date: null,
        slot_time: null,
        notes: "",
        details: [{ label: "نوع الطقم", value: KEY_SET_UNKNOWN.option }, ...KEY_DETAILS],
      },
      hoursAgo: 30,
      stages: [
        { stage: "confirmed", patch: { approved_date: day(0, now), approved_time: "10:30", amount: SAMPLE_AMOUNT, payment_type: "full" } },
        { stage: "paid", patch: { payment_confirmation: "moyasar" } },
        { stage: "prep" },
        { stage: "install" },
      ],
    },
    {
      input: {
        kind: "keys",
        customer_name: "تركي (مثال)",
        customer_phone: "0500000106",
        vehicle_id: null,
        vehicle_slug: "toyota-hilux",
        vehicle_label: "تويوتا هايلكس 2020",
        vehicle_generation_id: "toyota-hilux-an110",
        service_key: "toyota-hilux-an110-remote",
        service_label: KEY_SET_NAMES.remote,
        slot_date: null,
        slot_time: null,
        notes: "",
        details: KEY_DETAILS,
      },
      hoursAgo: 120,
      stages: [
        { stage: "confirmed", patch: { approved_date: day(-2, now), approved_time: "18:00", amount: SAMPLE_AMOUNT, payment_type: "cash" } },
        { stage: "paid", patch: { payment_confirmation: "cash" } },
        { stage: "prep" },
        { stage: "install" },
        { stage: "ready" },
        { stage: "delivered" },
      ],
    },
  ];

  return samples.map((sample, i) => {
    const created = new Date(now.getTime() - sample.hoursAgo * 3_600_000);
    let row = buildRequest(sample.input, created, `sample-${now.getTime().toString(36)}-${i}`);
    sample.stages.forEach((step, j) => {
      const at = new Date(created.getTime() + (j + 1) * 3_600_000);
      row = applyPatch(row, { ...step.patch, stage: step.stage }, "supervisor", at > now ? now : at);
    });
    return row;
  });
}
