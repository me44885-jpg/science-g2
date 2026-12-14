import { ComingSoon } from "@/components/layout/coming-soon";

export default function Page() {
  return <ComingSoon title="المعلمون" phase={2} items={["إضافة وتعديل المعلمين", "الربط بأكثر من مرحلة بسجل واحد", "التخصصات والمواد المؤهل لها", "أوقات عدم التوفر والتفضيلات"]} />;
}
