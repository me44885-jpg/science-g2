import { createElement, type ComponentType, type SVGProps } from "react";
import { Atom, BookMarked, BookOpen, BookOpenText, Calculator, Earth, FlaskConical, Languages, Laptop,
  MessagesSquare, Palette, Sprout, Waves } from "lucide-react";

type Icon = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number }>;

/** كرة قدم بأسلوب الأيقونات الخطية نفسه (للتربية البدنية) */
function SoccerBall({ strokeWidth = 2, ...p }: SVGProps<SVGSVGElement> & { strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8.5l3.33 2.42-1.27 3.91H9.94l-1.27-3.91Z" fill="currentColor" fillOpacity=".25" />
      <path d="M12 8.5V2M15.33 10.92l6.18-2M14.06 14.83l3.82 5.26M9.94 14.83l-3.82 5.26M8.67 10.92l-6.18-2" />
    </svg>
  );
}

/** رمز موحّد لكل مادة (أيقونات خطية متناسقة تُطبع بوضوح) — يُختار من اسم المادة أو رمزها */
const RULES: [RegExp, Icon][] = [
  [/تكنولوج|تقني|STC|STEM/i, Atom],
  [/رياضي|math|MT[HE]/i, Calculator],
  [/علوم|science|SC[IE]/i, FlaskConical],
  [/conversation|محادثة|CON/i, MessagesSquare],
  [/english|إنجليزي|انجليزي|ENG/i, Languages],
  [/العربية|لغتي|عربي|ARB/i, BookOpenText],
  [/إسلامي|اسلامي|قرآن|توحيد|فقه|ISL/i, BookMarked],
  [/سباحة|SWM/i, Waves],
  [/بدنية|رياضة|PE\b/i, SoccerBall],
  [/فنية|رسم|فنون|ART/i, Palette],
  [/رقمية|حاسب|حاسوب|DIG/i, Laptop],
  [/حياتية|أسرية|LIF/i, Sprout],
  [/اجتماع|جغراف|تاريخ|وطنية|SOC/i, Earth],
];
export function iconFor(name = "", code = ""): Icon {
  return RULES.find(([re]) => re.test(name) || re.test(code))?.[1] ?? BookOpen;
}
export function SubjectIcon({ name, code, color, size = 12 }: { name?: string; code?: string | null; color?: string | null; size?: number }) {
  return createElement(iconFor(name, code ?? ""), {
    "aria-hidden": true, className: "sicon", style: { color: color ?? "#00876d", width: size, height: size }, strokeWidth: 2.2,
  });
}
