"""Chapter 4 cover: original ChatGPT picture + all text as sharp vector HTML (design follows the ChatGPT mock-up). Writes pages/opener.html."""
import pathlib
R = pathlib.Path(__file__).parent
IMG = '../assets/img/'
NAVY, YEL = 'var(--school-navy)', 'var(--school-yellow)'
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Chapter 4 – Kinds of Habitats</title>
<link rel="stylesheet" href="../css/premium.css"><style>
.cv{{padding:0 !important;overflow:hidden;background:#fff !important}}
.cv .bg{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 40%}}
.cv .wave{{position:absolute;left:0;top:0;width:118mm;height:40mm}}
.cv .logo{{position:absolute;left:6mm;top:2.5mm;height:19mm}}
.cv .subj{{position:absolute;right:10mm;top:8mm;display:flex;flex-direction:column;align-items:center}}
.cv .subj .s{{display:flex;align-items:center;gap:2.5mm;background:{NAVY};color:#fff;font:800 22pt/1 var(--display);padding:2.6mm 7mm 3mm;border-radius:99px;border:1mm solid #fff;box-shadow:0 1.5mm 4mm rgba(0,0,0,.25)}}
.cv .subj .s svg{{width:8mm;height:8mm;stroke:#7DDA58;stroke-width:2.4}}
.cv .subj .g{{margin-top:-2.5mm;background:{YEL};color:{NAVY};font:800 16pt/1 var(--display);padding:2.2mm 8mm;border-radius:99px;border:.9mm solid #fff;box-shadow:0 1mm 3mm rgba(0,0,0,.2)}}
.cv .chap{{position:absolute;left:11mm;top:40mm;display:inline-flex;align-items:center;gap:3mm;background:{YEL};color:{NAVY};font:800 21pt/1 var(--display);padding:2.6mm 6mm 3mm 4.5mm;border-radius:4mm;border:1mm solid #fff;box-shadow:0 1.5mm 4mm rgba(0,0,0,.25)}}
.cv .chap svg{{width:9mm;height:9mm;stroke:{NAVY};stroke-width:2}}
.cv .title{{position:absolute;left:9mm;top:57mm;font:800 64pt/.88 var(--display);color:{NAVY};paint-order:stroke fill;-webkit-text-stroke:3.2mm #fff;letter-spacing:-.5pt;filter:drop-shadow(0 1.5mm 2.5mm rgba(0,0,0,.25))}}
.cv .leaf{{position:absolute;left:var(--lx,92mm);top:52mm;width:14mm;height:14mm;transform:rotate(-10deg)}}
.cv .swoosh{{position:absolute;left:12mm;top:101mm;width:92mm;height:11mm}}
.cv .lessons{{position:absolute;right:10mm;top:43mm;width:84mm;display:flex;flex-direction:column;gap:3.5mm}}
.cv .ls{{display:flex;align-items:center;gap:3mm;background:#fff;border-radius:4.5mm;padding:3mm 3.5mm;box-shadow:0 2mm 5mm rgba(0,0,0,.25)}}
.cv .ls .ic{{width:15mm;height:15mm;border-radius:3.5mm;background:var(--a);display:grid;place-items:center;flex:none;box-shadow:inset 0 -1mm 0 rgba(0,0,0,.15)}}
.cv .ls .ic svg{{width:9mm;height:9mm;stroke:#fff;stroke-width:2.2}}
.cv .ls .tx{{border-left:.5mm solid #E3E6EC;padding-left:3mm;flex:1}}
.cv .ls .k{{font:800 13pt/1 var(--display);color:var(--a)}}
.cv .ls .t{{font:800 17pt/1.05 var(--display);color:{NAVY};margin-top:1mm}}
.cv .ls .p{{align-self:flex-end;font:800 10.5pt/1 var(--display);color:{NAVY};background:var(--pb);border-radius:99px;padding:1.6mm 3mm}}
.cv .explore{{position:absolute;left:8mm;right:8mm;bottom:36mm}}
.cv .tab{{position:relative;z-index:2;width:max-content;margin:0 auto -4mm;background:{NAVY};color:#fff;font:800 14pt/1 var(--display);padding:2.6mm 9mm 3mm;border-radius:99px;border:1mm solid {YEL}}}
.cv .bar{{display:flex;background:#fff;border:1.2mm solid {YEL};border-radius:5mm;padding:6mm 2mm 3mm;box-shadow:0 2mm 5mm rgba(0,0,0,.25)}}
.cv .bar span{{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:1.5mm;font:800 12.5pt/1.05 var(--display);color:{NAVY};text-align:center;border-left:.4mm solid #D6DCE5}}
.cv .bar span:first-child{{border-left:0}}
.cv .bar svg{{width:11mm;height:11mm;stroke:var(--a);stroke-width:2}}
.cv .big{{position:absolute;left:8mm;right:8mm;bottom:9mm;display:flex;align-items:center;gap:4mm;background:#fff;border:1.2mm solid {YEL};border-radius:5mm;padding:3mm 4mm;box-shadow:0 2mm 5mm rgba(0,0,0,.25)}}
.cv .badge{{flex:none;display:flex;align-items:center;gap:1.5mm;background:linear-gradient(180deg,#F59A2A,#E2701A);color:#fff;border-radius:99px;padding:2mm 4.5mm 2mm 2.5mm;font:800 14pt/.95 var(--display)}}
.cv .badge svg{{width:10mm;height:10mm;stroke:#FFE34D;stroke-width:2}}
.cv .big .tx{{border-left:.5mm solid #E3E6EC;padding-left:4mm}}
.cv .big .q{{font:800 17.5pt/1.1 var(--display);color:{NAVY}}}
.cv .big .s{{font:400 11.5pt/1.3 var(--read);color:#4B5563;margin-top:1mm}}
</style></head><body>
<section class="page cv" id="p33">
  <img class="bg" src="{IMG}ch4_opener.jpg" alt="A polar bear on ice in front of a desert, the Arctic, a woodland forest and a rain forest">
  <svg class="wave" viewBox="0 0 118 40" preserveAspectRatio="none">
    <path d="M0 0H118C104 14 88 24 58 27C34 29 14 31 0 37Z" fill="#fff"/>
    <path d="M118 0C104 14 88 24 58 27C34 29 14 31 0 37" fill="none" stroke="#F2D500" stroke-width="2.2"/>
    <path d="M114 3.5C101 16.5 86 26 58 29.3C34 31.3 14 33.5 0 39.5" fill="none" stroke="#0D1A4A" stroke-width="1.4"/></svg>
  <img class="logo" src="{IMG}logo.png" alt="Ajyal Al-Mawaheb School logo">
  <div class="subj"><span class="s"><i data-icon="plant"></i>Science</span><span class="g">Grade 2</span></div>
  <div class="chap"><i data-icon="book"></i>Chapter 4</div>
  <div class="title">Kinds of<br>Habitats</div>
  <svg class="leaf" viewBox="0 0 24 24"><path d="M4 20C4 9 11 3 21 3C21 13 15 20 4 20Z" fill="#3FA535" stroke="#fff" stroke-width="1.4"/><path d="M5 19C10 13 14 10 18 7" stroke="#C8F0B0" stroke-width="1.2" fill="none"/></svg>
  <svg class="swoosh" viewBox="0 0 90 12" preserveAspectRatio="none"><path d="M2 10C25 2 60 0 88 2C60 3 30 6 2 10Z" fill="#3FA535"/><path d="M14 11C36 6 62 4 86 5C62 7 38 9 14 11Z" fill="#F2D500"/></svg>
  <div class="lessons">
    <div class="ls" style="--a:#F07A1A;--pb:#FDE1CC"><span class="ic"><i data-icon="sun"></i></span><div class="tx"><div class="k">Lesson 1</div><div class="t">Hot and Cold<br>Deserts</div></div><span class="p">p. 34</span></div>
    <div class="ls" style="--a:#2E9A3A;--pb:#D7F2CF"><span class="ic"><i data-icon="tree"></i></span><div class="tx"><div class="k">Lesson 2</div><div class="t">Forests</div></div><span class="p">p. 43</span></div>
  </div>
  <div class="explore"><div class="tab">In This Chapter You Will Explore</div>
    <div class="bar">
      <span style="--a:#F07A1A"><i data-icon="sun"></i>Hot deserts</span>
      <span style="--a:#1E73D8"><i data-icon="snowflake"></i>The Arctic</span>
      <span style="--a:#2E9A3A"><i data-icon="trees"></i>Woodland<br>forests</span>
      <span style="--a:#1593A0"><i data-icon="cloud-rain"></i>Rain forests</span>
    </div></div>
  <div class="big"><div class="badge"><i data-icon="bulb"></i><div>The<br>Big Idea</div></div>
    <div class="tx"><div class="q">What are different kinds of habitats?</div><div class="s">Find out where plants and animals live, and how they stay alive there.</div></div></div>
</section></body></html>'''
(R/'pages/opener.html').write_text(html); print('ok')
