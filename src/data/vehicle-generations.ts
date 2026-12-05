/**
 * جدول vehicle_generations — أجيال الموديلات العشرين المفعّلة (برومت v2.0، القسم 4).
 * كلها مسودة بـ verified: false حتى يراجعها المالك من لوحة التحكم: 17 موديلاً من كتالوج
 * المستودع (docs/data/vehicle-catalog.csv)، وثلاثة (بيكانتو، بيجاس، تاهو) مسودة عامة.
 *
 * - year_from: null = الجيل الأقدم عندنا، وبدايته الحقيقية قبل حد الكتالوج (2008) فلا تُكتب سنة.
 * - year_to: null = الجيل الحالي.
 * - label ما يُكتب على زر الجيل في منتقي السيارة: «حتى 2011»، «2011-2017»، «من 2024».
 * - body من جدول vehicles، ويتغير لكل جيل من لوحة التحكم إن اختلف هيكله.
 *
 * منه تتفرع أطقم المفاتيح (key_sets) وصور الأجيال (vehicle_images).
 */
import type { BodyType } from "./vehicles";

export interface VehicleGenerationRow {
  id: string;
  /** من src/data/vehicles.ts */
  vehicle_slug: string;
  /** رمز الجيل عند المصنّع إن عُرف — للمركز، ولا يُطلب من العميل */
  code: string | null;
  label: string;
  year_from: number | null;
  year_to: number | null;
  body: BodyType;
  /** false = مسودة لم يراجعها المالك */
  verified: boolean;
}

export const VEHICLE_GENERATIONS: readonly VehicleGenerationRow[] = [
  // تويوتا كامري — كتالوج المستودع
  { id: "toyota-camry-xv40", vehicle_slug: "toyota-camry", code: "XV40", label: "حتى 2011", year_from: null, year_to: 2011, body: "sedan-mid", verified: false },
  { id: "toyota-camry-xv50", vehicle_slug: "toyota-camry", code: "XV50", label: "2011-2017", year_from: 2011, year_to: 2017, body: "sedan-mid", verified: false },
  { id: "toyota-camry-xv70", vehicle_slug: "toyota-camry", code: "XV70", label: "2017-2024", year_from: 2017, year_to: 2024, body: "sedan-mid", verified: false },
  { id: "toyota-camry-xv80", vehicle_slug: "toyota-camry", code: "XV80", label: "من 2024", year_from: 2024, year_to: null, body: "sedan-mid", verified: false },
  // تويوتا يارس — كتالوج المستودع
  { id: "toyota-yaris-xp90", vehicle_slug: "toyota-yaris", code: "XP90", label: "حتى 2013", year_from: null, year_to: 2013, body: "sedan-small", verified: false },
  { id: "toyota-yaris-xp150", vehicle_slug: "toyota-yaris", code: "XP150", label: "2013-2022", year_from: 2013, year_to: 2022, body: "sedan-small", verified: false },
  { id: "toyota-yaris-ac100", vehicle_slug: "toyota-yaris", code: "AC100", label: "من 2022", year_from: 2022, year_to: null, body: "sedan-small", verified: false },
  // تويوتا كورولا — كتالوج المستودع
  { id: "toyota-corolla-e150", vehicle_slug: "toyota-corolla", code: "E150", label: "حتى 2013", year_from: null, year_to: 2013, body: "sedan-mid", verified: false },
  { id: "toyota-corolla-e170", vehicle_slug: "toyota-corolla", code: "E170", label: "2013-2019", year_from: 2013, year_to: 2019, body: "sedan-mid", verified: false },
  { id: "toyota-corolla-e210", vehicle_slug: "toyota-corolla", code: "E210", label: "من 2019", year_from: 2019, year_to: null, body: "sedan-mid", verified: false },
  // تويوتا هايلكس — كتالوج المستودع
  { id: "toyota-hilux-an10", vehicle_slug: "toyota-hilux", code: "AN10", label: "حتى 2015", year_from: null, year_to: 2015, body: "pickup", verified: false },
  { id: "toyota-hilux-an110", vehicle_slug: "toyota-hilux", code: "AN110", label: "2015-2025", year_from: 2015, year_to: 2025, body: "pickup", verified: false },
  { id: "toyota-hilux-an220", vehicle_slug: "toyota-hilux", code: "AN220", label: "من 2025", year_from: 2025, year_to: null, body: "pickup", verified: false },
  // تويوتا لاندكروزر — كتالوج المستودع
  { id: "toyota-land-cruiser-j200", vehicle_slug: "toyota-land-cruiser", code: "J200", label: "حتى 2021", year_from: null, year_to: 2021, body: "suv-large", verified: false },
  { id: "toyota-land-cruiser-j300", vehicle_slug: "toyota-land-cruiser", code: "J300", label: "من 2021", year_from: 2021, year_to: null, body: "suv-large", verified: false },
  // تويوتا راف فور — كتالوج المستودع
  { id: "toyota-rav4-xa30", vehicle_slug: "toyota-rav4", code: "XA30", label: "حتى 2012", year_from: null, year_to: 2012, body: "suv-mid", verified: false },
  { id: "toyota-rav4-xa40", vehicle_slug: "toyota-rav4", code: "XA40", label: "2012-2018", year_from: 2012, year_to: 2018, body: "suv-mid", verified: false },
  { id: "toyota-rav4-xa50", vehicle_slug: "toyota-rav4", code: "XA50", label: "2018-2025", year_from: 2018, year_to: 2025, body: "suv-mid", verified: false },
  { id: "toyota-rav4-xa60", vehicle_slug: "toyota-rav4", code: "XA60", label: "من 2025", year_from: 2025, year_to: null, body: "suv-mid", verified: false },
  // تويوتا برادو — كتالوج المستودع
  { id: "toyota-prado-j120", vehicle_slug: "toyota-prado", code: "J120", label: "حتى 2009", year_from: null, year_to: 2009, body: "suv-mid", verified: false },
  { id: "toyota-prado-j150", vehicle_slug: "toyota-prado", code: "J150", label: "2009-2024", year_from: 2009, year_to: 2024, body: "suv-mid", verified: false },
  { id: "toyota-prado-j250", vehicle_slug: "toyota-prado", code: "J250", label: "من 2024", year_from: 2024, year_to: null, body: "suv-mid", verified: false },
  // تويوتا لاندكروزر 70 (شاص) — كتالوج المستودع
  { id: "toyota-land-cruiser-70-j70", vehicle_slug: "toyota-land-cruiser-70", code: "J70", label: "كل السنوات", year_from: null, year_to: null, body: "pickup", verified: false },
  // هيونداي أكسنت — كتالوج المستودع
  { id: "hyundai-accent-mc", vehicle_slug: "hyundai-accent", code: "MC", label: "حتى 2010", year_from: null, year_to: 2010, body: "sedan-small", verified: false },
  { id: "hyundai-accent-rb", vehicle_slug: "hyundai-accent", code: "RB", label: "2010-2017", year_from: 2010, year_to: 2017, body: "sedan-small", verified: false },
  { id: "hyundai-accent-hc", vehicle_slug: "hyundai-accent", code: "HC", label: "2017-2023", year_from: 2017, year_to: 2023, body: "sedan-small", verified: false },
  { id: "hyundai-accent-bn7", vehicle_slug: "hyundai-accent", code: "BN7", label: "من 2023", year_from: 2023, year_to: null, body: "sedan-small", verified: false },
  // هيونداي إلنترا — كتالوج المستودع
  { id: "hyundai-elantra-hd", vehicle_slug: "hyundai-elantra", code: "HD", label: "حتى 2010", year_from: null, year_to: 2010, body: "sedan-mid", verified: false },
  { id: "hyundai-elantra-md", vehicle_slug: "hyundai-elantra", code: "MD", label: "2010-2015", year_from: 2010, year_to: 2015, body: "sedan-mid", verified: false },
  { id: "hyundai-elantra-ad", vehicle_slug: "hyundai-elantra", code: "AD", label: "2015-2020", year_from: 2015, year_to: 2020, body: "sedan-mid", verified: false },
  { id: "hyundai-elantra-cn7", vehicle_slug: "hyundai-elantra", code: "CN7", label: "من 2020", year_from: 2020, year_to: null, body: "sedan-mid", verified: false },
  // هيونداي سوناتا — كتالوج المستودع
  { id: "hyundai-sonata-nf", vehicle_slug: "hyundai-sonata", code: "NF", label: "حتى 2009", year_from: null, year_to: 2009, body: "sedan-mid", verified: false },
  { id: "hyundai-sonata-yf", vehicle_slug: "hyundai-sonata", code: "YF", label: "2009-2014", year_from: 2009, year_to: 2014, body: "sedan-mid", verified: false },
  { id: "hyundai-sonata-lf", vehicle_slug: "hyundai-sonata", code: "LF", label: "2014-2019", year_from: 2014, year_to: 2019, body: "sedan-mid", verified: false },
  { id: "hyundai-sonata-dn8", vehicle_slug: "hyundai-sonata", code: "DN8", label: "من 2019", year_from: 2019, year_to: null, body: "sedan-mid", verified: false },
  // هيونداي توسان — كتالوج المستودع
  { id: "hyundai-tucson-jm", vehicle_slug: "hyundai-tucson", code: "JM", label: "حتى 2009", year_from: null, year_to: 2009, body: "suv-mid", verified: false },
  { id: "hyundai-tucson-lm", vehicle_slug: "hyundai-tucson", code: "LM", label: "2009-2015", year_from: 2009, year_to: 2015, body: "suv-mid", verified: false },
  { id: "hyundai-tucson-tl", vehicle_slug: "hyundai-tucson", code: "TL", label: "2015-2020", year_from: 2015, year_to: 2020, body: "suv-mid", verified: false },
  { id: "hyundai-tucson-nx4", vehicle_slug: "hyundai-tucson", code: "NX4", label: "من 2020", year_from: 2020, year_to: null, body: "suv-mid", verified: false },
  // كيا بيكانتو — مسودة عامة
  { id: "kia-picanto-sa", vehicle_slug: "kia-picanto", code: "SA", label: "حتى 2011", year_from: null, year_to: 2011, body: "hatchback", verified: false },
  { id: "kia-picanto-ta", vehicle_slug: "kia-picanto", code: "TA", label: "2011-2017", year_from: 2011, year_to: 2017, body: "hatchback", verified: false },
  { id: "kia-picanto-ja", vehicle_slug: "kia-picanto", code: "JA", label: "من 2017", year_from: 2017, year_to: null, body: "hatchback", verified: false },
  // كيا بيجاس — مسودة عامة
  { id: "kia-pegas-ab", vehicle_slug: "kia-pegas", code: "AB", label: "كل السنوات", year_from: null, year_to: null, body: "sedan-small", verified: false },
  // فورد توروس — كتالوج المستودع
  { id: "ford-taurus-2010", vehicle_slug: "ford-taurus", code: null, label: "2010-2020", year_from: 2010, year_to: 2020, body: "sedan-large", verified: false },
  { id: "ford-taurus-2020", vehicle_slug: "ford-taurus", code: null, label: "2020-2023", year_from: 2020, year_to: 2023, body: "sedan-large", verified: false },
  { id: "ford-taurus-2023", vehicle_slug: "ford-taurus", code: null, label: "من 2023", year_from: 2023, year_to: null, body: "sedan-large", verified: false },
  // نيسان صني — كتالوج المستودع
  { id: "nissan-sunny-n16", vehicle_slug: "nissan-sunny", code: "N16", label: "حتى 2011", year_from: null, year_to: 2011, body: "sedan-small", verified: false },
  { id: "nissan-sunny-n17", vehicle_slug: "nissan-sunny", code: "N17", label: "2011-2020", year_from: 2011, year_to: 2020, body: "sedan-small", verified: false },
  { id: "nissan-sunny-n18", vehicle_slug: "nissan-sunny", code: "N18", label: "من 2020", year_from: 2020, year_to: null, body: "sedan-small", verified: false },
  // نيسان باترول — كتالوج المستودع
  { id: "nissan-patrol-y61", vehicle_slug: "nissan-patrol", code: "Y61", label: "حتى 2010", year_from: null, year_to: 2010, body: "suv-large", verified: false },
  { id: "nissan-patrol-y62", vehicle_slug: "nissan-patrol", code: "Y62", label: "2010-2024", year_from: 2010, year_to: 2024, body: "suv-large", verified: false },
  { id: "nissan-patrol-y63", vehicle_slug: "nissan-patrol", code: "Y63", label: "من 2024", year_from: 2024, year_to: null, body: "suv-large", verified: false },
  // شفروليه تاهو — مسودة عامة
  { id: "chevrolet-tahoe-gmt900", vehicle_slug: "chevrolet-tahoe", code: "GMT900", label: "حتى 2014", year_from: null, year_to: 2014, body: "suv-large", verified: false },
  { id: "chevrolet-tahoe-k2xx", vehicle_slug: "chevrolet-tahoe", code: "K2XX", label: "2014-2020", year_from: 2014, year_to: 2020, body: "suv-large", verified: false },
  { id: "chevrolet-tahoe-t1xx", vehicle_slug: "chevrolet-tahoe", code: "T1XX", label: "من 2020", year_from: 2020, year_to: null, body: "suv-large", verified: false },
  // جي إم سي يوكن — كتالوج المستودع
  { id: "gmc-yukon-gmt900", vehicle_slug: "gmc-yukon", code: "GMT900", label: "حتى 2014", year_from: null, year_to: 2014, body: "suv-large", verified: false },
  { id: "gmc-yukon-k2xx", vehicle_slug: "gmc-yukon", code: "K2XX", label: "2014-2020", year_from: 2014, year_to: 2020, body: "suv-large", verified: false },
  { id: "gmc-yukon-t1xx", vehicle_slug: "gmc-yukon", code: "T1XX", label: "من 2020", year_from: 2020, year_to: null, body: "suv-large", verified: false },
  // هوندا أكورد — كتالوج المستودع
  { id: "honda-accord-cp", vehicle_slug: "honda-accord", code: "CP", label: "حتى 2012", year_from: null, year_to: 2012, body: "sedan-mid", verified: false },
  { id: "honda-accord-cr", vehicle_slug: "honda-accord", code: "CR", label: "2012-2017", year_from: 2012, year_to: 2017, body: "sedan-mid", verified: false },
  { id: "honda-accord-cv", vehicle_slug: "honda-accord", code: "CV", label: "2017-2023", year_from: 2017, year_to: 2023, body: "sedan-mid", verified: false },
  { id: "honda-accord-cy", vehicle_slug: "honda-accord", code: "CY", label: "من 2023", year_from: 2023, year_to: null, body: "sedan-mid", verified: false },
];
