/**
 * أشكال القطع — صندوق 64×64، خط واحد وتعبئة خفيفة. منقولة من النموذج المرجعي لمخطط السيارة
 * (docs/design/v2/vehicle-diagram.html، ICONS) وتحل محل src/lib/part-glyphs.ts: الشكل نفسه في
 * بطاقات القطع وصفحة القطعة وداخل رسم السيارة حيث يصلح.
 *
 * كل شكل نص SVG داخلي (بلا وسم svg) بأربعة أصناف يلوّنها من يعرضه:
 * o = حد القطعة · t = تعبئة خفيفة · d = تفصيل · l2 = تفصيل يظهر عند التكبير فقط.
 * المفتاح هو مفتاح القطعة في جدول part_types (العمود glyph).
 */

const r1 = (n: number): number => Math.round(n * 10) / 10;

/** شرطات قصيرة حول دائرة — زعانف الدينمو */
function ring(cx: number, cy: number, r: number, n: number, len: number, a0 = 0): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * 2 * Math.PI) / n;
    d += `M${r1(cx + Math.cos(a) * r)} ${r1(cy + Math.sin(a) * r)}L${r1(cx + Math.cos(a) * (r + len))} ${r1(cy + Math.sin(a) * (r + len))}`;
  }
  return d;
}

/** دوائر صغيرة حول دائرة — كرات الرمان وبراغي الهوب */
function dots(cx: number, cy: number, r: number, n: number, rr: number, cls: string, a0 = 0): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * 2 * Math.PI) / n;
    s += `<circle class="${cls}" cx="${r1(cx + Math.cos(a) * r)}" cy="${r1(cy + Math.sin(a) * r)}" r="${rr}"/>`;
  }
  return s;
}

/** ريش مروحة منحنية */
export function blades(cx: number, cy: number, r0: number, r1_: number, n: number, twist: number): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    const b = a + twist;
    const mx = cx + Math.cos((a + b) / 2 + 0.25) * ((r0 + r1_) / 2);
    const my = cy + Math.sin((a + b) / 2 + 0.25) * ((r0 + r1_) / 2);
    d += `M${r1(cx + Math.cos(a) * r0)} ${r1(cy + Math.sin(a) * r0)}Q${r1(mx)} ${r1(my)} ${r1(cx + Math.cos(b) * r1_)} ${r1(cy + Math.sin(b) * r1_)}`;
  }
  return d;
}

/** خط متعرج بين نقطتين — الياي وطيات الفلتر */
export function zig(x0: number, y0: number, x1: number, y1: number, w: number, n: number): string {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  let d = `M${r1(x0 + (nx * w) / 2)} ${r1(y0 + (ny * w) / 2)}`;
  for (let i = 1; i <= n; i++) {
    const t = (i / n) * len;
    const s = i % 2 ? -1 : 1;
    d += `L${r1(x0 + ux * t + (nx * s * w) / 2)} ${r1(y0 + uy * t + (ny * s * w) / 2)}`;
  }
  return d;
}

/* الأشكال منقولة كما هي من النموذج المرجعي */
const I: Record<string, string> = {};
// — الكهرباء —
I.battery =
  '<rect class="o t" x="9" y="22" width="46" height="30" rx="3.5"/>' +
  '<rect class="o" x="15" y="15" width="9" height="7" rx="1.5"/><rect class="o" x="40" y="15" width="9" height="7" rx="1.5"/>' +
  '<path class="d" d="M15.5 37h8M19.5 33v8M40.5 37h8"/><path class="d l2" d="M9 28.5h46"/>';
I.alternator =
  '<path class="o l2" d="M44 21l8-7 4.5 5-7.5 7M16 47l-8 7 4.5 5 7.5-7"/>' +
  '<circle class="o t" cx="30" cy="34" r="19"/><circle class="o" cx="30" cy="34" r="8"/><circle class="d" cx="30" cy="34" r="3"/>' +
  '<path class="d l2" d="' + ring(30, 34, 11.5, 14, 4.5) + '"/>';
I.starter =
  '<rect class="o t" x="14" y="17" width="24" height="12" rx="4"/><path class="d" d="M20 17v-5M31 17v-5"/>' +
  '<rect class="o t" x="9" y="31" width="35" height="19" rx="5"/><path class="o" d="M44 34h7l5 4v6l-5 4h-7"/>' +
  '<path class="d" d="M52 37.5v7M55.5 39v4"/><path class="d l2" d="M18 31v19M35 31v19"/>';
I.coil =
  '<rect class="o t" x="21" y="7" width="20" height="13" rx="3"/><path class="o" d="M41 10.5h8v6h-8"/>' +
  '<rect class="o" x="26.5" y="20" width="9" height="23" rx="2"/><path class="o t" d="M25 43h12l-2 13h-8z"/>' +
  '<path class="d l2" d="M26.5 26h9M26.5 31h9M26.5 36h9"/>';
I.spark_plugs =
  '<rect class="o" x="28.5" y="5" width="7" height="6" rx="1.5"/><path class="o t" d="M27 11h10l1.6 18H25.4z"/>' +
  '<path class="d l2" d="M26.6 16h10.8M26.2 21h11.6M25.8 26h12.4"/>' +
  '<rect class="o t" x="21.5" y="29" width="21" height="8.5" rx="1.5"/><rect class="o" x="26" y="37.5" width="12" height="13.5"/>' +
  '<path class="d" d="M26 41.5h12M26 45h12M26 48.5h12"/><path class="o" d="M32 51v4M32 58.5h6.5V54"/>';
I.fuses_relays =
  '<rect class="o t" x="8" y="14" width="48" height="36" rx="4"/>' +
  '<path class="d" d="M13 20h5v8h-5zM21.5 20h5v8h-5zM30 20h5v8h-5zM38.5 20h5v8h-5zM47 20h4v8h-4z"/>' +
  '<rect class="o" x="13" y="33" width="10" height="11" rx="1.5"/><rect class="o" x="27" y="33" width="10" height="11" rx="1.5"/><rect class="o" x="41" y="33" width="10" height="11" rx="1.5"/>';
I.headlamp =
  '<path class="o t" d="M6 22.5c16-6 36-7.5 52-3.5v10c0 10-8 18-19 19.5L20 50C12 50 6 44 6 36z"/>' +
  '<circle class="o" cx="24" cy="34" r="9"/><circle class="d" cx="24" cy="34" r="4"/><circle class="o" cx="44.5" cy="31.5" r="6.5"/>' +
  '<path class="d l2" d="M10 26c14-4.5 30-5.5 44-3"/>';
I.fog_lamp =
  '<path class="o" d="M14 32H7M50 32h7"/><circle class="o t" cx="32" cy="32" r="18"/><circle class="d" cx="32" cy="32" r="11"/>' +
  '<path class="d l2" d="M23 32h18M25 26.500h14M25 37.500h14"/>';
I.bulbs =
  '<path class="o t" d="M25 30V14c0-5 3.500-8 7-8s7 3 7 8v16z"/><path class="d" d="M28.500 25l2-7 1.500 5 1.500-5 2 7"/>' +
  '<rect class="o" x="20.500" y="30" width="23" height="6.500" rx="2"/><rect class="o t" x="25" y="36.500" width="14" height="10" rx="1.500"/>' +
  '<path class="o" d="M28.500 46.500V57M35.500 46.500V57"/>';
I.tail_lamp =
  '<path class="o t" d="M9 19h31c10 0 16 6.500 16 14s-6 14-16 14H9z"/><path class="d" d="M23 19v28M23 33h33"/>' +
  '<circle class="d" cx="40" cy="26" r="3.500"/><circle class="d" cx="40" cy="40" r="3.500"/>';
// — التكييف —
I.ac_compressor =
  '<path class="o" d="M30 22v-8h7v8M42 22v-6h6v6"/><path class="d l2" d="M24 48v5h8M42 48v5h7"/>' +
  '<rect class="o t" x="18" y="22" width="37" height="26" rx="6.500"/>' +
  '<rect class="o t" x="7" y="19" width="11" height="32" rx="3.500"/><path class="d" d="M10.700 21v28M14.300 21v28"/>' +
  '<path class="d l2" d="M28 22v26M44 22v26"/>';
I.ac_condenser =
  '<path class="o" d="M8 18H3M8 46H3"/><rect class="o t" x="8" y="11" width="42" height="42" rx="2.500"/>' +
  '<path class="d" d="M12 17.500h34M12 24h34M12 30.500h34M12 37h34M12 43.500h34"/><path class="d l2" d="M12 48.500h34"/>' +
  '<rect class="o t" x="53" y="15" width="6.500" height="34" rx="3.200"/>';
I.ac_evaporator =
  '<rect class="o t" x="9" y="15" width="38" height="36" rx="2.500"/><path class="d" d="M16 15v36M23 15v36M30 15v36M37 15v36"/>' +
  '<path class="d l2" d="M12.500 15v36M19.500 15v36M26.500 15v36M33.500 15v36M40.500 15v36"/>' +
  '<path class="o" d="M47 24h6.500c2.500 0 4 1.500 4 4M47 41h11"/>';
I.ac_blower =
  '<rect class="o t" x="24" y="48" width="12" height="10" rx="2.500"/><circle class="o t" cx="30" cy="29" r="20"/><circle class="o" cx="30" cy="29" r="7"/>' +
  '<path class="d" d="' + blades(30, 29, 9, 17, 12, 0.34) + '"/>';
I.ac_valve =
  '<path class="o" d="M20 25H9M20 40H9M44 25h11M44 40h11M32 16V10"/><circle class="o t" cx="32" cy="7.500" r="2.700"/>' +
  '<rect class="o t" x="20" y="16" width="24" height="33" rx="3.500"/><circle class="d" cx="32" cy="25" r="4.200"/><circle class="d" cx="32" cy="40" r="4.200"/>';
I.cabin_filter =
  '<rect class="o t" x="7" y="17" width="50" height="30" rx="3"/><path class="d" d="' + zig(12, 32, 52, 32, 18, 10) + '"/>';
// — التبريد والسيور —
I.radiator =
  '<path class="o" d="M56 12.500h5M8 51.500H3"/><rect class="o" x="17" y="4.500" width="9" height="4.500" rx="1.500"/>' +
  '<rect class="o t" x="8" y="9" width="48" height="7.500" rx="2.500"/><rect class="o t" x="8" y="47.500" width="48" height="7.500" rx="2.500"/>' +
  '<rect class="o" x="10.500" y="16.500" width="43" height="31"/><path class="d" d="M17.500 16.500v31M24.500 16.500v31M32 16.500v31M39.500 16.500v31M46.500 16.500v31"/>';
I.radiator_fan =
  '<rect class="o" x="6" y="6" width="52" height="52" rx="6"/><circle class="o t" cx="32" cy="32" r="22"/><circle class="o t" cx="32" cy="32" r="5.500"/>' +
  '<path class="d" d="' + blades(32, 32, 6.500, 20, 7, 0.75) + '"/>';
I.coolant_tank =
  '<rect class="o" x="20" y="10" width="14" height="8.500" rx="2.500"/><path class="o" d="M51 46h7"/>' +
  '<path class="o t" d="M16 18.500h25l10 9V50a4.500 4.500 0 0 1-4.500 4.500h-30A4.500 4.500 0 0 1 12 50V22.500a4 4 0 0 1 4-4z"/>' +
  '<path class="d" d="M12 39c6.500-4 10 4 16.500 0s10 4 22.500 0"/><path class="d l2" d="M17 30h7M17 46h7"/>';
I.water_pump =
  '<path class="o t" d="M42 21l10-8.500 6 7-9.500 8.500"/><circle class="o t" cx="30" cy="35" r="18"/><circle class="o" cx="30" cy="35" r="8.500"/>' +
  '<circle class="d" cx="30" cy="35" r="2.500"/>' + dots(30, 35, 13.500, 5, 1.500, 'd l2', 0.3);
I.drive_belt =
  '<path class="o" d="M10.300 19.800A11 11 0 0 1 26 11.500l22.500 21A8 8 0 0 1 40 46.500L14.500 33.300a11 11 0 0 1-4.200-13.500z"/>' +
  '<path class="d l2" d="M13.200 20.800a8 8 0 0 1 11-6.600l22.300 20.800a5 5 0 0 1-5.200 8.600L16 30.600a8 8 0 0 1-2.800-9.800z"/>' +
  '<circle class="o t" cx="20" cy="22.500" r="6"/><circle class="o t" cx="43" cy="40" r="4"/>';
I.belt_tensioner =
  '<circle class="o t" cx="21" cy="42" r="12"/><circle class="d" cx="21" cy="42" r="4"/>' +
  '<path class="o t" d="M27 31.500l11-10 5.500 6-10.500 10.500"/><circle class="o t" cx="44" cy="21" r="10.500"/><circle class="d" cx="44" cy="21" r="3.500"/>';
// — كراسي المكينة والقير —
I.engine_mount =
  '<path class="o" d="M32 13V5M11 51v7M53 51v7"/><rect class="o" x="14" y="13" width="36" height="8.500" rx="2"/>' +
  '<path class="o t" d="M18 21.500h28L52 43H12z"/><path class="d" d="M16 29h32M14 36h36"/><rect class="o t" x="5" y="43" width="54" height="8" rx="2.500"/>';
I.trans_mount =
  '<path class="o t" d="M19 37c0-18 26-18 26 0z"/><circle class="o" cx="32" cy="28.500" r="5.500"/><circle class="d l2" cx="32" cy="28.500" r="2"/>' +
  '<rect class="o t" x="5" y="37" width="54" height="12" rx="3.500"/><circle class="d" cx="12.500" cy="43" r="2.500"/><circle class="d" cx="51.500" cy="43" r="2.500"/>';
// — عضلات السيارة والدركسون —
I.front_shocks =
  '<path class="o" d="M32 4v7M23 11h18M32 11v22M20 33h24"/><path class="d" d="' + zig(32, 13, 32, 31, 18, 7) + '"/>' +
  '<rect class="o t" x="27" y="33" width="10" height="20" rx="2.500"/><path class="o" d="M27 46h-5.500v12H32M37 49h4.500"/>';
I.strut_mount =
  '<circle class="o t" cx="32" cy="32" r="22"/><circle class="o" cx="32" cy="32" r="9.500"/><circle class="d" cx="32" cy="32" r="4"/>' +
  dots(32, 32, 15.800, 3, 2.400, 'o', -Math.PI / 2);
I.front_arm =
  '<path class="o t" d="M17 11.500c14 2 27 9.500 36.500 18a4 4 0 0 1 0 6C44 43 31 50.500 17 52.500v-9c8.500-2 15-5.500 20.500-11-5.500-5.500-12-9-20.500-11z"/>' +
  '<rect class="o t" x="5" y="9" width="12" height="11" rx="3.500"/><rect class="o t" x="5" y="44" width="12" height="11" rx="3.500"/>' +
  '<circle class="o" cx="50.500" cy="32.500" r="4.200"/>';
I.ball_joint =
  '<rect class="o" x="28.500" y="5" width="7" height="11"/><path class="d" d="M28.500 8.500h7M28.500 12h7"/><path class="o" d="M27.500 16h9l2 10h-13z"/>' +
  '<path class="o t" d="M22.500 26h19c2.500 5 2.500 9.500 0 14h-19c-2.500-4.500-2.500-9 0-14z"/>' +
  '<path class="o t" d="M15 40h34v6c0 8-8 12.500-17 12.500S15 54 15 46z"/><circle class="d l2" cx="32" cy="47.500" r="6"/>';
I.stab_link =
  '<path class="o" d="M38.500 12H51M25.500 52H13"/><rect class="o" x="29.800" y="17" width="4.400" height="30"/>' +
  '<circle class="o t" cx="32" cy="12" r="6.500"/><circle class="o t" cx="32" cy="52" r="6.500"/><path class="d" d="M51 9v6M13 49v6"/>';
I.steering_rack =
  '<path class="o" d="M8 34H2M56 34h6"/><path class="o t" d="M36 27l3.5-15h10L47 27"/>' +
  '<rect class="o t" x="19" y="27" width="26" height="14" rx="4"/>' +
  '<path class="o" d="M19 28.5l-4 2v7l4 2M15 30.5l-3.5 1.2v4.600l3.5 1.200M11.500 31.700L8 32.500v3l3.500 0.800M45 28.500l4 2v7l-4 2M49 30.500l3.500 1.200v4.600l-3.500 1.200M52.500 31.700l3.500 0.800v3l-3.500 0.800"/>';
I.inner_tie_rod =
  '<circle class="o t" cx="12.500" cy="32" r="8"/><circle class="d l2" cx="12.500" cy="32" r="3.500"/><rect class="o" x="20.500" y="29.500" width="23" height="5" rx="1"/>' +
  '<rect class="o t" x="43.500" y="28.500" width="16" height="7" rx="1"/><path class="d" d="M47 28.500v7M50.500 28.500v7M54 28.500v7M57.500 28.500v7"/>';
I.rear_shocks =
  '<circle class="o t" cx="32" cy="9" r="5"/><path class="o" d="M32 14v8"/><rect class="o" x="25" y="20" width="14" height="14" rx="2.500"/>' +
  '<rect class="o t" x="26.500" y="34" width="11" height="18" rx="2.500"/><circle class="o t" cx="32" cy="56.500" r="5"/><path class="d l2" d="M25 25h14M25 29.500h14"/>';
I.rear_arm =
  '<path class="o t" d="M18 27.500h28v9H18z"/><circle class="o t" cx="12" cy="32" r="8.500"/><circle class="o t" cx="52" cy="32" r="8.500"/>' +
  '<circle class="d" cx="12" cy="32" r="3.500"/><circle class="d" cx="52" cy="32" r="3.500"/>';
I.wheel_bearing =
  '<circle class="o t" cx="32" cy="32" r="23"/><circle class="o" cx="32" cy="32" r="10"/>' + dots(32, 32, 16.500, 9, 3.400, 'd', 0);
// — الفرامل —
I.front_pads =
  '<path class="o" d="M55 22v-6"/><path class="o t" d="M5 19h54v8.500l-4 3V45a3.500 3.500 0 0 1-3.500 3.500h-39A3.500 3.500 0 0 1 9 45V30.500l-4-3z"/>' +
  '<path class="d" d="M14 26h36v17H14zM32 26v17"/>';
I.rear_pads =
  '<path class="o t" d="M10 23h44v7l-3.500 2.500V42a3.500 3.500 0 0 1-3.500 3.500H17a3.500 3.500 0 0 1-3.500-3.500v-9.500L10 30z"/>' +
  '<path class="d" d="M18 29h28v11.500H18z"/><path class="o l2" d="M14 23v-5M50 23v-5"/>';
I.brake_disc =
  '<circle class="o t" cx="32" cy="32" r="26"/><circle class="d" cx="32" cy="32" r="21.500"/><circle class="o" cx="32" cy="32" r="11.500"/>' +
  '<circle class="d" cx="32" cy="32" r="4"/>' + dots(32, 32, 7.800, 5, 1.300, 'd l2', -Math.PI / 2);
I.brake_misc =
  '<rect class="o" x="22" y="6.500" width="14" height="5.500" rx="2"/><path class="o t" d="M16 12h26a3 3 0 0 1 3 3v14H13V15a3 3 0 0 1 3-3z"/>' +
  '<path class="d" d="M13 21h32"/><rect class="o t" x="7" y="30" width="41" height="13.500" rx="3.500"/>' +
  '<rect class="o" x="48" y="24" width="5" height="25.500" rx="1"/><path class="o" d="M53 36.800h8M16 43.500v6.500M30 43.500v6.500"/>';
// — الوقود والعادم —
I.fuel_pump =
  '<path class="o" d="M26 8V3M38 8V3"/><ellipse class="o t" cx="32" cy="12" rx="18" ry="5"/><path class="d" d="M22 16.500V31M42 16.500V31"/>' +
  '<rect class="o t" x="20" y="30" width="24" height="22" rx="4.500"/><rect class="o" x="24" y="52" width="16" height="5.500" rx="1.500"/>' +
  '<path class="o" d="M44 37h7l5.500 10"/><ellipse class="o t" cx="57.500" cy="50" rx="3.800" ry="2.800"/>';
I.fuel_filter =
  '<path class="o" d="M13 32H3M51 32h10"/><rect class="o t" x="13" y="20" width="38" height="24" rx="9"/><path class="d" d="M22 20v24M42 20v24"/>' +
  '<path class="d l2" d="M27 32h10M34 29l3 3-3 3"/>';
I.catalytic =
  '<path class="o" d="M46 21.500V15h6"/><rect class="o" x="2" y="28.500" width="7" height="7"/><rect class="o" x="55" y="28.500" width="7" height="7"/>' +
  '<path class="o t" d="M17 21.500h30l8 7.500v6l-8 7.500H17L9 35v-6z"/><path class="d" d="M23 21.500v21M29 21.500v21M35 21.500v21M41 21.500v21"/>';
I.exhaust =
  '<rect class="o" x="2" y="28.500" width="10" height="7"/><rect class="o" x="49" y="33" width="12" height="7.500" rx="1.500"/>' +
  '<rect class="o t" x="12" y="19" width="37" height="26" rx="11"/><path class="d" d="M21 19v26M40 19v26"/>';

// الأرقام الثلاثية (.500) كُتبت كاملة للقراءة؛ نطبّعها هنا
for (const key of Object.keys(I)) I[key] = I[key].replace(/(\d)\.(\d)00\b/g, "$1.$2");

/** شكل كل قطعة لها موضع مرسوم في المخطط */
export const PART_ICONS: Readonly<Record<string, string>> = I;

/** مفتاح غير معروف (ومنه أسماء خصائص الكائن مثل constructor) يرجع null */
export function partIcon(glyph: string | null | undefined): string | null {
  return glyph && Object.hasOwn(PART_ICONS, glyph) ? PART_ICONS[glyph] : null;
}
