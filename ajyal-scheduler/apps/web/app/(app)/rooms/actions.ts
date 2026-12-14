"use server";
import { z } from "zod";
import { mutate, must, type ActionResult } from "@/lib/actions";
import { zBool, zId, zIds, zText } from "@/lib/zod-helpers";

const R = ["/rooms"];
const schema = z.object({
  id: z.string().optional(),
  name: zText("اسم الغرفة مطلوب"),
  room_type: zText("نوع الغرفة مطلوب"),
  capacity: z.coerce.number().int().min(0).max(500).optional().or(z.literal("").transform(() => undefined)),
  stage_ids: zIds,
  is_active: zBool,
});

export async function saveRoom(_: ActionResult, fd: FormData) {
  return mutate(fd, schema, async ({ id, capacity, ...row }, sb) => {
    const data = { ...row, capacity: capacity ?? null };
    if (id) must(await sb.from("rooms").update(data).eq("id", id));
    else must(await sb.from("rooms").insert(data));
  }, { arrays: ["stage_ids"], revalidate: R, success: "تم حفظ الغرفة" });
}

export async function deleteRoom(id: string) {
  return mutate({ id }, z.object({ id: zId }), async ({ id }, sb) => {
    must(await sb.from("rooms").delete().eq("id", id));
  }, { revalidate: R, success: "تم حذف الغرفة" });
}
