import "server-only";
/**
 * قراءات صفّي Excel (برومت v3.0 §5.4) بجلسة القائد: كل ما يُسعَّر (قطع بجودتها، شغل اليد، أطقم المفاتيح،
 * عروض التصفية بجودتها، شرائح السطحة) مع صفوف الأسعار الموجودة (العامة والمخصصة للأجيال). التصدير يكتب
 * الصفين معاً: الموجود بقيمه، وما بلا صف سعر صفاً فارغ السعر ليعبّئه القائد. والاستيراد يتحقق من الكتالوج
 * نفسه ويقارن بالحالي. الصفوف الصافية والتحقق في src/lib/xlsx/prices.ts.
 */
import { createHash } from "node:crypto";
import type { XlsxCell } from "@/lib/xlsx";
import {
  batchRows,
  itemKey,
  parsePriceSheet,
  priceRowKey,
  type CurrentPrice,
  type GradeInfo,
  type PriceCatalog,
  type PriceItemType,
  type PriceSheetResult,
  type PriceSheetRow,
} from "@/lib/xlsx/prices";
import { type Executor } from "../exec/types";
import type { PriceBatchRow, TowBand } from "../types";

export interface PriceBook {
  grades: GradeInfo[];
  /** صفوف التصدير بترتيب الكتالوج */
  rows: PriceSheetRow[];
  catalog: PriceCatalog;
  current: Map<string, CurrentPrice>;
}

const TYPE_ORDER: Record<PriceItemType, number> = { part: 0, labor: 1, key_set: 2, tasfiya: 3, tow: 4 };

function isTowBand(value: unknown): value is TowBand {
  if (!value || typeof value !== "object") return false;
  const b = value as Record<string, unknown>;
  return typeof b.key === "string" && typeof b.label === "string";
}

/** كتالوج التسعير وصفوف الأسعار الحالية */
export async function loadPriceBook(db: Executor): Promise<PriceBook> {
  const [grades, types, services, keySets, offers, towSetting, prices, generations] = await Promise.all([
    db.select("grades", { columns: ["key", "name", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("part_types", { columns: ["key", "name", "system", "published", "sort"], order: [{ column: "sort" }, { column: "key" }] }),
    db.select("services", { columns: ["slug", "name", "sort"], order: [{ column: "sort" }, { column: "slug" }] }),
    db.select("key_sets", { columns: ["id", "name", "sort"], order: [{ column: "sort" }, { column: "id" }] }),
    db.select("tasfiya_offers", { columns: ["slug", "title", "sort"], order: [{ column: "sort" }, { column: "slug" }] }),
    db.selectOne("settings", { columns: ["key", "value"], filters: [{ column: "key", op: "eq", value: "tow_bands" }] }),
    db.select("prices", {
      columns: ["item_type", "item_ref", "grade", "generation_id", "price", "warranty_months", "available"],
      order: [{ column: "item_type" }, { column: "item_ref" }, { column: "grade" }, { column: "generation_id", nullsFirst: true }],
    }),
    db.select("vehicle_generations", { columns: ["id", "vehicle_slug", "code", "label", "sort"] }),
  ]);
  const gradeList: GradeInfo[] = grades.map((g) => ({ key: g.key, name: g.name }));
  const bands = (Array.isArray(towSetting?.value) ? (towSetting?.value as unknown[]) : []).filter(isTowBand);

  const names = new Map<string, string>();
  const items = new Set<string>();
  const universe: { type: PriceItemType; ref: string; name: string; graded: boolean; published: boolean }[] = [];
  for (const t of types) {
    names.set(itemKey("part", t.key), t.name);
    items.add(itemKey("part", t.key));
    if (t.system !== null || t.published) universe.push({ type: "part", ref: t.key, name: t.name, graded: true, published: true });
  }
  for (const s of services) {
    names.set(itemKey("labor", s.slug), s.name);
    items.add(itemKey("labor", s.slug));
    universe.push({ type: "labor", ref: s.slug, name: s.name, graded: false, published: true });
  }
  names.set(itemKey("labor", "other"), "أخرى (مشكلة يكتبها العميل)");
  items.add(itemKey("labor", "other"));
  universe.push({ type: "labor", ref: "other", name: "أخرى (مشكلة يكتبها العميل)", graded: false, published: true });
  for (const k of keySets) {
    names.set(itemKey("key_set", k.id), k.name);
    items.add(itemKey("key_set", k.id));
    universe.push({ type: "key_set", ref: k.id, name: k.name, graded: false, published: true });
  }
  for (const o of offers) {
    names.set(itemKey("tasfiya", o.slug), o.title);
    items.add(itemKey("tasfiya", o.slug));
    universe.push({ type: "tasfiya", ref: o.slug, name: o.title, graded: true, published: true });
  }
  for (const b of bands) {
    names.set(itemKey("tow", b.key), b.label);
    items.add(itemKey("tow", b.key));
    universe.push({ type: "tow", ref: b.key, name: b.label, graded: false, published: true });
  }

  const generationName = new Map(generations.map((g) => [g.id, g.code ? `${g.code}، ${g.label}` : g.label]));
  const current = new Map<string, CurrentPrice>();
  const rows = new Map<string, PriceSheetRow>();
  const order = new Map<string, number>();
  let n = 0;
  const seed = (type: PriceItemType, ref: string, name: string, grade: string | null): void => {
    const key = priceRowKey(type, ref, grade, null);
    if (rows.has(key)) return;
    order.set(key, n++);
    rows.set(key, { item_type: type, item_ref: ref, name, grade, generation_id: null, price: null, warranty_months: null, available: null });
  };
  for (const u of universe) {
    if (u.graded) for (const g of gradeList) seed(u.type, u.ref, u.name, g.key);
    else seed(u.type, u.ref, u.name, null);
  }
  for (const p of prices) {
    const type = p.item_type as PriceItemType;
    const key = priceRowKey(type, p.item_ref, p.grade, p.generation_id);
    current.set(key, { price: p.price, warranty_months: p.warranty_months, available: p.available });
    const has = p.price !== null || p.warranty_months !== null || p.available !== null;
    const existing = rows.get(key);
    if (existing) {
      existing.price = p.price;
      existing.warranty_months = p.warranty_months;
      existing.available = p.available;
    } else if (has && items.has(itemKey(type, p.item_ref))) {
      // تخصيص جيل، أو صف قديم خارج الكتالوج المنشور
      order.set(key, n++);
      rows.set(key, {
        item_type: type,
        item_ref: p.item_ref,
        name: names.get(itemKey(type, p.item_ref)) ?? p.item_ref,
        grade: p.grade,
        generation_id: p.generation_id,
        generation_name: p.generation_id ? (generationName.get(p.generation_id) ?? p.generation_id) : null,
        price: p.price,
        warranty_months: p.warranty_months,
        available: p.available,
      });
    }
  }

  const sorted = [...rows.entries()]
    .sort(([ka, a], [kb, b]) => {
      if (a.item_type !== b.item_type) return TYPE_ORDER[a.item_type] - TYPE_ORDER[b.item_type];
      const ia = order.get(`${a.item_type}|${a.item_ref}|${a.grade ?? ""}|`) ?? order.get(ka) ?? 0;
      const ib = order.get(`${b.item_type}|${b.item_ref}|${b.grade ?? ""}|`) ?? order.get(kb) ?? 0;
      return ia - ib || (a.generation_id ?? "").localeCompare(b.generation_id ?? "");
    })
    .map(([, r]) => r);

  return {
    grades: gradeList,
    rows: sorted,
    catalog: { grades: gradeList, items, generations: new Set(generations.map((g) => g.id)), names },
    current,
  };
}

/* ───────────── خطة الاستيراد ───────────── */

export interface ImportPlan {
  result: PriceSheetResult;
  /** صفوف apply_price_batch: الحقول المتغيرة فقط */
  batch: PriceBatchRow[];
  /** بصمة الدفعة: تتغير إن تغيّر الملف أو الأسعار الحالية بين المعاينة والاعتماد */
  fingerprint: string;
}

/** يقرأ الكتالوج والحالي ثم يتحقق ويقارن. بلا كتابة */
export async function planPriceImport(db: Executor, rows: readonly (readonly XlsxCell[])[]): Promise<ImportPlan> {
  const book = await loadPriceBook(db);
  const result = parsePriceSheet(rows, book.catalog, book.current);
  const batch = batchRows(result.diff) as unknown as PriceBatchRow[];
  const fingerprint = createHash("sha1").update(JSON.stringify(batch)).digest("hex");
  return { result, batch, fingerprint };
}
