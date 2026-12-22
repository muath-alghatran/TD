/**
 * الطباعة المباشرة بالبلوتوث (Web Bluetooth، كروم على أندرويد والكمبيوتر): خيار يظهر حين يوجد
 * navigator.bluetooth فقط. نوصل بطابعة حرارية، ونجد خاصية كتابة، ونرسل مهمة ESC/POS قطعاً صغيرة.
 * الواجهة هنا أدنى نوع لا يعتمد على مكتبة أنواع (Web Bluetooth غير موجود في lib.dom).
 */
import { chunkBytes } from "./escpos";

interface GattCharacteristic {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValueWithResponse?(value: BufferSource): Promise<void>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
  writeValue(value: BufferSource): Promise<void>;
}
interface GattService {
  getCharacteristics(): Promise<GattCharacteristic[]>;
}
interface GattServer {
  connected: boolean;
  disconnect(): void;
  getPrimaryServices(): Promise<GattService[]>;
}
interface BluetoothDeviceLike {
  name?: string;
  gatt?: { connect(): Promise<GattServer> };
}
interface BluetoothLike {
  requestDevice(options: { acceptAllDevices: true; optionalServices: string[] }): Promise<BluetoothDeviceLike>;
}

/** خدمات الطابعات الحرارية الشائعة (ESC/POS عبر BLE) */
export const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
];

function bluetoothOf(): BluetoothLike | null {
  if (typeof navigator === "undefined") return null;
  const candidate = (navigator as unknown as { bluetooth?: BluetoothLike }).bluetooth;
  return candidate ?? null;
}

/** هل الخيار متاح في هذا المتصفح؟ (آيباد وسفاري لا يدعمانه: يبقى AirPrint) */
export function bluetoothPrintSupported(): boolean {
  return bluetoothOf() !== null && (typeof window === "undefined" || window.isSecureContext);
}

/** يرسل المهمة إلى الطابعة التي يختارها الموظف. يرجع اسم الطابعة، أو يرمي خطأً بنص عربي */
export async function printViaBluetooth(job: Uint8Array): Promise<string> {
  const bt = bluetoothOf();
  if (!bt) throw new Error("هذا المتصفح ما يدعم الطباعة بالبلوتوث: استعمل «اطبع إيصال 80 مم»");
  let device: BluetoothDeviceLike;
  try {
    device = await bt.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICES });
  } catch {
    throw new Error("ما اخترت طابعة");
  }
  if (!device.gatt) throw new Error("هذي الطابعة ما تدعم الاتصال المباشر");
  let server: GattServer | null = null;
  try {
    server = await device.gatt.connect();
    let target: GattCharacteristic | null = null;
    for (const service of await server.getPrimaryServices()) {
      for (const c of await service.getCharacteristics()) {
        if (c.properties.write || c.properties.writeWithoutResponse) {
          target = c;
          break;
        }
      }
      if (target) break;
    }
    if (!target) throw new Error("ما لقينا قناة كتابة في الطابعة");
    for (const part of chunkBytes(job, 100)) {
      // نص نسخة الذاكرة: BufferSource يطلب ArrayBuffer لا مجرد مشاهدة
      const copy = part.slice().buffer;
      if (target.properties.writeWithoutResponse && target.writeValueWithoutResponse) await target.writeValueWithoutResponse(copy);
      else if (target.writeValueWithResponse) await target.writeValueWithResponse(copy);
      else await target.writeValue(copy);
      await new Promise((r) => setTimeout(r, 15));
    }
    return device.name ?? "الطابعة";
  } catch (error) {
    if (error instanceof Error && /[\u0600-\u06FF]/.test(error.message)) throw error;
    throw new Error("انقطع الاتصال بالطابعة قبل ما تكتمل الطباعة. قرّبها وجرّب مرة ثانية.");
  } finally {
    if (server?.connected) server.disconnect();
  }
}
