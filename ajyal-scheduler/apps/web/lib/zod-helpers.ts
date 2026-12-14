import { z } from "zod";

// رسائل التحقق الافتراضية بالعربية لأي حقل لا يحدد رسالة خاصة
z.config(z.locales.ar());

export const zId = z.uuid("معرّف غير صالح");
export const zOptId = z.union([z.uuid(), z.literal(""), z.null()]).optional().transform((v) => (v ? v : null));
export const zText = (msg = "هذا الحقل مطلوب") => z.string().trim().min(1, msg);
export const zOptText = z.string().trim().optional().transform((v) => (v ? v : null));
export const zInt = (min: number, max: number, label: string) =>
  z.coerce.number({ message: `${label}: أدخل رقمًا` }).int(`${label}: رقم صحيح`).min(min, `${label}: الحد الأدنى ${min}`).max(max, `${label}: الحد الأعلى ${max}`);
/** مربع الاختيار غير المحدد لا يُرسل أصلًا في FormData، لذلك الغياب = false */
export const zBool = z.unknown().optional().transform((v) => v === "on" || v === "true" || v === true);
export const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "صيغة الوقت HH:MM");
export const zColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "لون غير صالح");
export const zIds = z.array(z.uuid()).default([]);
