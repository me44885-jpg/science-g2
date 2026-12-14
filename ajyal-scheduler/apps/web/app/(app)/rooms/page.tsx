import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";
import { getProfile } from "@/lib/auth";
import { ROOM_TYPES, getRooms, getStages, getSubjects, roomTypeLabel } from "@/lib/data";
import { NewRoom, RoomActions } from "./rooms-client";

export default async function RoomsPage() {
  const [profile, rooms, stages, subjects] = await Promise.all([getProfile(), getRooms(), getStages(), getSubjects()]);
  const stageOpts = stages.map((s) => ({ value: s.id, label: s.name }));
  return (
    <>
      <PageHeader title="الغرف والمرافق"
        description="المختبرات والمسبح والقاعات: لا تُستخدم الغرفة لحصتين متداخلتين زمنيًا حتى لو كانتا من مرحلتين مختلفتين"
        actions={profile.can_write ? <NewRoom types={ROOM_TYPES} stages={stageOpts} /> : null} />
      <Card>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>الغرفة</TH><TH>النوع</TH><TH>المراحل</TH><TH>المواد التي تتطلبها</TH><TH>الحالة</TH><TH /></TR></THead>
            <TBody>
              {rooms.map((r) => {
                const subj = subjects.filter((s) => s.required_room_type === r.room_type && (!r.stage_ids.length || r.stage_ids.includes(s.stage_id)));
                return (
                  <TR key={r.id}>
                    <TD className="font-medium">{r.name}{r.capacity ? <span className="text-muted-foreground"> · {r.capacity} طالب</span> : null}</TD>
                    <TD>{roomTypeLabel(r.room_type)}</TD>
                    <TD className="space-x-1 space-x-reverse">{r.stage_ids.length ? r.stage_ids.map((id) => <Badge key={id} variant="navy">{stages.find((s) => s.id === id)?.name}</Badge>) : <Badge variant="muted">جميع المراحل</Badge>}</TD>
                    <TD className="text-muted-foreground">{[...new Set(subj.map((s) => s.name))].join("، ") || "—"}</TD>
                    <TD>{r.is_active ? <Badge variant="success">متاحة</Badge> : <Badge variant="muted">غير متاحة</Badge>}</TD>
                    <TD><RoomActions room={r} types={ROOM_TYPES} stages={stageOpts} canEdit={profile.can_write} /></TD>
                  </TR>
                );
              })}
              {!rooms.length ? <TR><TD colSpan={6} className="p-8 text-center text-muted-foreground">لا توجد غرف</TD></TR> : null}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
