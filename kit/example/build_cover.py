"""Chapter 4 cover: ChatGPT-designed cover image + real school logo overlay. Writes pages/opener.html."""
import pathlib
R = pathlib.Path(__file__).parent
html = '''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Chapter 4 – Kinds of Habitats</title>
<link rel="stylesheet" href="../css/premium.css"><style>@font-face{font-family:"Naskh";src:url(../assets/fonts/naskh-700.woff2) format("woff2");font-weight:700}
.cv{padding:0 !important;overflow:hidden;background:#fff !important}
.cv .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:fill}
.cv .brand{position:absolute;left:7mm;top:5.5mm;display:flex;align-items:center;gap:3mm}
.cv .brand img{height:17mm}
.cv .brand .en{font:800 13.5pt/1.05 var(--display);color:var(--school-navy)}
.cv .brand .ar{font:700 12pt/1.3 "Naskh",serif;color:var(--school-navy);direction:rtl;text-align:left;margin-top:.6mm}
</style></head><body>
<section class="page cv" id="p33">
  <img class="bg" src="../assets/img/ch4_cover.jpg" alt="Chapter 4 Kinds of Habitats cover: a polar bear on ice in front of a desert, the Arctic and forests">
  <div class="brand"><img src="../assets/img/logo.png" alt="Ajyal Al-Mawaheb School logo"><div><div class="en">Ajyal Al-Mawaheb School</div><div class="ar">مدارس أجيال المواهب</div></div></div>
</section></body></html>'''
(R/'pages/opener.html').write_text(html); print('ok')
