"""Chapter 4 opener page (full-bleed ChatGPT image + overlay). Writes pages/opener.html."""
import pathlib
R = pathlib.Path(__file__).parent
IMG = '../assets/img/'
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Chapter 4 – Kinds of Habitats</title>
<link rel="stylesheet" href="../css/premium.css"><link rel="stylesheet" href="../css/lesson_extra.css"><style>
.op{{padding:0 !important;overflow:hidden;background:#0D1A4A !important}}
.op .bg{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}}
.op .shade{{position:absolute;inset:0;background:linear-gradient(180deg,rgba(13,26,74,.78) 0%,rgba(13,26,74,.25) 30%,rgba(13,26,74,0) 45%,rgba(13,26,74,0) 68%,rgba(13,26,74,.72) 100%)}}
.op .stripe4{{position:absolute;left:0;right:0;top:0;height:2.2mm;display:flex}}.op .stripe4 i{{flex:1}}
.op .stripe4 i:nth-child(1){{background:var(--school-navy)}}.op .stripe4 i:nth-child(2){{background:var(--school-yellow)}}.op .stripe4 i:nth-child(3){{background:var(--school-red)}}.op .stripe4 i:nth-child(4){{background:var(--school-green)}}
.op .brand{{position:absolute;top:9mm;right:12mm;display:flex;align-items:center;gap:2.5mm;background:rgba(255,255,255,.92);border-radius:99px;padding:1.6mm 4mm 1.6mm 1.8mm;font:700 10.5pt/1 var(--display);color:var(--school-navy)}}
.op .brand img{{height:9mm}}
.op .head{{position:absolute;top:12mm;left:12mm;color:#fff}}
.op .chap{{display:inline-flex;align-items:center;gap:2.5mm;background:var(--school-yellow);color:var(--school-navy);font:800 15pt/1 var(--display);letter-spacing:.18em;text-transform:uppercase;padding:2.6mm 5mm;border-radius:2.5mm}}
.op .chap svg{{width:6mm;height:6mm;stroke:var(--school-navy)}}
.op h1{{font:800 50pt/.95 var(--display);margin:4mm 0 0;text-shadow:0 1mm 4mm rgba(0,0,0,.45)}}
.op .logo{{position:absolute;top:8mm;right:11mm;height:25mm;filter:drop-shadow(0 0 .6mm #fff) drop-shadow(0 0 .6mm #fff) drop-shadow(0 0 1.2mm rgba(255,255,255,.9))}}
.op .lessons{{position:absolute;left:12mm;top:76mm;display:flex;flex-direction:column;gap:4mm;width:84mm}}
.op .ls{{display:flex;align-items:center;gap:3.5mm;background:rgba(255,255,255,.94);border-radius:4mm;padding:3.2mm 4mm;box-shadow:0 2mm 6mm rgba(0,0,0,.25);border-left:2.4mm solid var(--a)}}
.op .ls .ic{{width:12mm;height:12mm;border-radius:3mm;background:var(--a);display:grid;place-items:center;flex:none}}
.op .ls .ic svg{{width:7mm;height:7mm;stroke:#fff}}
.op .ls .k{{font:800 9pt/1 var(--display);letter-spacing:.16em;text-transform:uppercase;color:var(--a)}}
.op .ls .t{{font:800 16pt/1.1 var(--display);color:var(--school-navy);margin-top:1mm}}
.op .ls .p{{margin-left:auto;font:800 10pt/1 var(--display);color:#fff;background:var(--school-navy);border-radius:99px;padding:1.6mm 2.6mm;white-space:nowrap}}
.op .bottom{{position:absolute;left:12mm;right:12mm;bottom:12mm}}
.op .learn{{display:flex;gap:3mm;margin-bottom:4mm}}
.op .learn span{{flex:1;display:flex;align-items:center;justify-content:center;gap:2mm;background:rgba(255,255,255,.92);border-radius:99px;padding:2.4mm 2mm;font:800 11.5pt/1 var(--display);color:var(--school-navy)}}
.op .learn svg{{width:5mm;height:5mm;stroke:var(--a)}}
.op .lt{{display:inline-block;font:800 10.5pt/1 var(--display);letter-spacing:.16em;text-transform:uppercase;color:#fff;background:var(--school-navy);border:.8mm solid var(--school-yellow);border-radius:99px;padding:2mm 4.5mm;margin:0 0 2.5mm 0}}
.op .big{{display:flex;align-items:center;gap:5mm;background:#fff;border-radius:5mm;padding:4mm 5mm;box-shadow:0 3mm 8mm rgba(0,0,0,.3);border:1.2mm solid var(--school-yellow)}}
.op .badge{{flex:none;width:28mm;height:28mm;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FF6B4A,#D9381E);display:grid;place-items:center;text-align:center;color:#FFE34D;font:800 11pt/1.02 var(--display);box-shadow:inset 0 -1.5mm 0 rgba(0,0,0,.18)}}
.op .badge b{{display:block;font-size:20pt;color:#fff}}
.op .big .q{{font:800 22pt/1.15 var(--display);color:var(--school-navy)}}
.op .big .s{{font:400 12.5pt/1.3 var(--read);color:#4B5563;margin-top:1.5mm}}
</style></head><body>
<section class="page op" id="p33">
  <img class="bg" src="{IMG}ch4_opener.jpg" alt="A polar bear on sea ice in front of a desert, an Arctic sea, a woodland forest and a rain forest">
  <div class="shade"></div>
  <img class="logo" src="{IMG}logo.png" alt="Ajyal Al-Mawaheb School logo">
  <div class="head"><span class="chap"><i data-icon="book"></i>Chapter 4</span><h1>Kinds of<br>Habitats</h1></div>
  <div class="lessons">
    <div class="ls" style="--a:#D95D27"><span class="ic"><i data-icon="sun"></i></span><div><div class="k">Lesson 1</div><div class="t">Hot and Cold Deserts</div></div><span class="p">p. 34</span></div>
    <div class="ls" style="--a:#3E7D2A"><span class="ic"><i data-icon="trees"></i></span><div><div class="k">Lesson 2</div><div class="t">Forests</div></div><span class="p">p. 43</span></div>
  </div>
  <div class="bottom">
    <div class="lt">In this chapter you will explore</div>
    <div class="learn">
      <span style="--a:#D95D27"><i data-icon="sun"></i>Hot deserts</span>
      <span style="--a:#4D9DB8"><i data-icon="snowflake"></i>The Arctic</span>
      <span style="--a:#3E7D2A"><i data-icon="trees"></i>Woodland forests</span>
      <span style="--a:#0B5E55"><i data-icon="cloud-rain"></i>Rain forests</span>
    </div>
    <div class="big"><div class="badge"><div>The<b>Big</b>Idea</div></div>
      <div><div class="q">What are different kinds of habitats?</div><div class="s">Find out where plants and animals live, and how they stay alive there.</div></div></div>
  </div>
</section>
</body></html>'''
(R/'pages/opener.html').write_text(html)
print('ok')
