import { describe, expect, it } from "vitest";
import type { AccountVehicle } from "@/lib/actions/garage";
import { VEHICLE_GENERATIONS } from "@/data/vehicle-generations";
import { VEHICLES } from "@/data/vehicles";
import { accountVehicleToGaraged, mergeAccountGarage } from "./garage-account";
import type { GaragedVehicle } from "./garage";

const catalog = { vehicles: VEHICLES, generations: VEHICLE_GENERATIONS };

const acct = (over: Partial<AccountVehicle> = {}): AccountVehicle => ({
  id: "a1",
  vehicle_slug: "toyota-camry",
  generation_id: "toyota-camry-xv70",
  year: null,
  label: "تويوتا كامري 2017-2024",
  vin: null,
  plate: null,
  created_at: "2026-12-01T10:00:00Z",
  ...over,
});

const local = (over: Partial<GaragedVehicle> = {}): GaragedVehicle => ({
  id: "l1",
  make: "تويوتا",
  model: "كامري",
  year: 0,
  trim: "",
  vin: "",
  plate: "—",
  savedAt: "2026-12-02T10:00:00Z",
  ...over,
});

describe("كراجي بسيارات الحساب", () => {
  it("بيانات العرض من الكتالوج بـvehicle_slug وgeneration_id", () => {
    const v = accountVehicleToGaraged(acct({ plate: "ر ن ح 4729" }), catalog);
    expect(v).toMatchObject({ id: "a1", make: "تويوتا", model: "كامري", slug: "toyota-camry", generationId: "toyota-camry-xv70", plate: "ر ن ح 4729", vin: "" });
    expect(v.body).toBeTruthy();
    expect(v.generationLabel).toBe("2017-2024");
  });

  it("بلا موديل في الكتالوج: الاسم المحفوظ، وبلا لوحة «—»", () => {
    const v = accountVehicleToGaraged(acct({ vehicle_slug: null, generation_id: null, label: "بيجو 3008 2021", year: 2021 }), catalog);
    expect(v).toMatchObject({ make: "بيجو 3008 2021", model: "", year: 2021, plate: "—" });
    expect(v.slug).toBeUndefined();
  });

  it("الدمج: سيارة حساب من جهاز آخر تظهر، ونفس المعرّف أو الهيكل لا يتكرر، والحساب أولاً", () => {
    const vin = "JTMHV05J604123456";
    const merged = mergeAccountGarage(
      [local({ id: "a1" }), local({ id: "l2", vin }), local({ id: "l3" })],
      [acct({ id: "a1" }), acct({ id: "a2", vin, created_at: "2026-12-03T10:00:00Z" })],
      catalog,
    );
    expect(merged.map((v) => v.id)).toEqual(["a1", "a2", "l3"]);
  });

  it("بلا سيارات حساب: كراجي الجهاز كما هو", () => {
    const l = [local()];
    expect(mergeAccountGarage(l, [], catalog)).toEqual(l);
  });
});
