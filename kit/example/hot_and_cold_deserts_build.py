"""Hot and Cold Deserts – premium lesson (pages 34–42). Writes pages/lesson.html and pages/lesson_white.html."""
import pathlib
R = pathlib.Path(__file__).parent
IMG = '../assets/img/'
OWL, ALEX = 'Ollie the Owl', 'Explorer Alex'

def top(theme='hot'):
    icon = 'sun' if theme == 'hot' else 'snowflake'
    return f'''<div class="topbar"><img class="logo" src="{IMG}logo.png" alt="Ajyal Al-Mawaheb School logo"><span class="school">Ajyal Al-Mawaheb School</span>
    <div class="hd"><span class="k">Chapter 4 · Lesson 1</span><span class="t">Hot and Cold Deserts</span></div></div>
  <div class="stripe"><i></i><i></i><i></i><i></i></div>'''
def foot(n): return f'<div class="foot{" ev" if n%2==0 else ""}"><span class="ft">Hot and Cold Deserts</span><span class="fm">Chapter 4 · Lesson 1</span><span class="pn">{n}</span></div>'
def page(n, cls, body, theme='hot'):
    t = top(theme)
    if n == 34: t = t.replace('<span class="k">Chapter 4 · Lesson 1</span><span class="t">Hot and Cold Deserts</span>', '<span class="k">Chapter 4 · Lessons 1 &amp; 2</span><span class="t">Hot and Cold Deserts · Forests</span>')
    return f'<section class="page {theme} {cls}" id="p{n}">\n  {t}\n  {body}\n  {foot(n)}\n</section>'
def listen(i, title):
    url = f'https://me44885-jpg.github.io/science-g2/listen/qr{i}.html'
    return f'<a class="listen" href="{url}"><img src="{IMG}qr_a{i}.png" alt="QR code: listen to {title}"><div><div class="k"><i data-icon="headphones"></i>Scan or click</div><div class="t">{title}</div><small>Click or scan to listen</small></div></a>'
def blank(s): return s.replace('{b}', '<span class="blank"></span>')
def exhead(qn, icon, title):
    badge = f'<span class="qn">{qn}</span>' if qn else f'<span class="ib"><i data-icon="{icon}"></i></span>'
    return f'<div class="ex"><div class="ex-head">{badge}<b>{title}</b></div>'
def choose(items):
    qs = ''.join(f'<div class="qi"><span class="n">{i}</span><div><div class="stem">{blank(t)}</div><div class="opts"><div class="opt"><i>A</i>{a}</div><div class="opt"><i>B</i>{b}</div></div></div></div>' for i, (t, a, b) in enumerate(items, 1))
    return exhead(None, 'list-check', 'Choose the correct answer.') + f'<div class="ex-body">{qs}</div></div>'
def complete(items):
    qs = ''.join(f'<div class="qi"><span class="n">{i}</span><div class="stem">{blank(t)}</div></div>' for i, t in enumerate(items, 1))
    return exhead(None, 'pencil', 'Complete the following sentences.') + f'<div class="ex-body">{qs}</div></div>'

P = []
# ------------------------------------------------------------ 34 chapter vocabulary
V = [('Desert', 'desert.jpg', 'var(--hot-1)'), ('Arctic', 'arctic.jpg', 'var(--cold-2)'), ('Forest', 'forest.jpg', '#2F7D4F'), ('Rain forest', 'rainforest.jpg', '#0B6E63')]
vc = ''.join(f'<div class="vcard"><div class="pic"><img src="{IMG}{f}" alt="{w}"></div><div class="w" style="background:{c}">{w}</div></div>' for w, f, c in V)
P.append(page(34, 'sky-hot', f'''<div class="eyebrow" style="margin-top:6mm"><i data-icon="book"></i>Chapter 4</div>
  <h1 class="title" style="font-size:36pt">Chapter Vocabulary</h1>
  <div class="talk" style="margin:1mm 0 5mm"><img class="char" src="{IMG}char_guide.png" alt="{OWL}" style="height:34mm">
    <div class="bubble left owl" style="flex:1"><span class="who">{OWL}</span>Look at the pictures. Say each word out loud. You will meet these places in this chapter!</div></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6mm">{vc}</div>'''))

# ------------------------------------------------------------ 35 introduction
P.append(page(35, 'intro', f'''<div class="hero">
    <img src="{IMG}hero_split.jpg" alt="A hot sandy desert on the left that turns into the snowy Arctic on the right"><div class="shade"></div>
    <span class="side l"><i data-icon="sun"></i>Hot desert</span><span class="side r"><i data-icon="snowflake"></i>Cold desert</span>
    <div class="ttl"><span class="k">Lesson 1 · Let's explore!</span><h1>Hot and Cold Deserts</h1></div></div>
  <div class="dlg">
    <div class="row r"><div class="bubble right owl"><span class="who">{OWL}</span>A desert is always hot and full of sand. Right?</div><img class="char" src="{IMG}char_guide.png" alt="{OWL}" style="height:25mm"></div>
    <div class="row l"><img class="char" src="{IMG}char_explorer.png" alt="{ALEX}" style="height:33mm"><div class="bubble left alex"><span class="who">{ALEX}</span>Not always! A desert is a <b>dry place</b> that gets <b>very little rain</b>. Some deserts are hot. Some deserts are very cold!</div></div>
    <div class="row r"><div class="bubble right owl"><span class="who">{OWL}</span>A cold desert? Wow! Let's go and find out!</div><img class="char" src="{IMG}char_guide.png" alt="{OWL}" style="height:25mm"></div>
  </div>
  <div class="bottom">
    <div class="qcard"><div class="k"><i data-icon="bulb"></i>Predict first</div><div class="q">Can a desert be very cold?</div>
      <span class="tick"><i></i>Yes</span><span class="tick"><i></i>No</span><span class="tick"><i></i>Not sure</span>
      <div class="because">I think so because…</div><div class="writeline"></div>
      <div class="find"><i data-icon="snowflake"></i>Find the answer on the Arctic pages!</div></div>
    <div class="mission"><div class="k">Your mission today</div><h3>Become a Junior Desert Scientist</h3><ol>
      <li><span class="ib" style="background:var(--school-teal)"><i data-icon="book"></i></span>Learn the lesson words</li>
      <li><span class="ib" style="background:var(--hot-1)"><i data-icon="sun-high"></i></span>Explore a hot desert</li>
      <li><span class="ib" style="background:#4F9A4A"><i data-icon="cactus"></i></span>See how plants store water</li>
      <li><span class="ib" style="background:var(--hot-2)"><i data-icon="paw"></i></span>Meet desert animals</li>
      <li><span class="ib" style="background:var(--cold-2)"><i data-icon="snowflake"></i></span>Visit the cold Arctic</li>
      <li><span class="ib" style="background:#9A3FB5"><i data-icon="clipboard-check"></i></span>Finish the worksheet</li></ol></div>
  </div>'''))

# ------------------------------------------------------------ 36 lesson vocabulary + hot desert
def wp(word, img): return f'<div class="wp"><div class="pic"><img src="{IMG}{img}" alt="{word}"></div><div><div class="word">{word}</div><div class="w4"><span>{word}</span><span>{word}</span><span></span><span></span></div></div></div>'
P.append(page(36, '', f'''<div class="sec" style="margin-top:5mm"><span class="ib"><i data-icon="book"></i></span><h2>Lesson vocabulary</h2></div>
  <div style="display:grid;grid-template-columns:1fr 70mm;gap:4mm;margin-bottom:3mm">
    <div class="card" style="padding:3mm 4mm;font-size:15pt;line-height:1.35;display:flex;align-items:center"><span><b style="font-family:var(--display);color:var(--c1)">Tip:</b> Trace the grey word two times. Then write it two times on your own.</span></div>
    {listen(1, 'Lesson vocabulary')}</div>
  <div class="card tint" style="display:grid;gap:3mm;padding:3.5mm 4mm">{wp('Desert', 'desert.jpg')}<div class="cold">{wp('Arctic', 'arctic.jpg')}</div></div>
  <div class="sec" style="margin-top:6mm"><span class="ib"><i data-icon="sun-high"></i></span><h2>What is a hot desert like?</h2></div>
  <div class="photo" style="height:74mm"><img src="{IMG}desert_hero2.jpg" alt="A hot sandy desert with dunes and flowering shrubs"><span class="tag">A hot desert</span></div>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:5mm;margin-top:4mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="book"></i></span><p style="font-size:18pt">A <span class="hl">hot desert</span> is a <b>dry</b> habitat that gets <b>very little rain</b>.</p></div>
    {listen(2, 'What is a hot desert like?')}</div>'''))

# ------------------------------------------------------------ 37 desert plants (agave diagram)
IH = 120; FW = IH * 1448 / 1086; IX = (184 - FW) / 2
parts = [('leaves', 'Leaves', (0.40, 0.36)), ('roots', 'Roots', (0.66, 0.70))]
CW, CH = 43.5, 40; CT = IH + 9
calls = lines = ''
for i, (k, t, (fx, fy)) in enumerate(parts):
    x = [30, 110.5][i]
    calls += f'<div class="zc" style="left:{x}mm;top:{CT}mm"><div class="zt">{t}</div><img src="{IMG}zoom_{k}.jpg" alt="Close-up of the {t.lower()}"></div>'
    px, py = IX + fx * FW, fy * IH + 4; ex, ey = x + CW / 2, CT - .8
    lines += f'<line x1="{px:.1f}" y1="{py:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" class="halo"/><line x1="{px:.1f}" y1="{py:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" class="ar" marker-end="url(#ah)"/><circle cx="{px:.1f}" cy="{py:.1f}" r="2" class="dotp"/>'
DH = CT + CH + 3
P.append(page(37, 'sky-hot', f'''<div class="eyebrow" style="margin-top:4mm"><i data-icon="cactus"></i>Desert plants</div>
  <h1 class="title">How do desert plants stay alive?</h1>
  <div style="display:grid;grid-template-columns:1fr 33mm;gap:3mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="droplet"></i></span><p>Desert plants can <b>store water</b> in their <b>stems</b> and <b>leaves</b>. This helps them live when there is very little rain.</p></div>
    <a class="listen v" href="https://me44885-jpg.github.io/science-g2/listen/qr3.html"><img src="{IMG}qr_a3.png" alt="QR code: listen to Desert plants"><div class="k"><i data-icon="headphones"></i>Scan or click</div></a></div>
  <div class="zdiag" style="height:{DH:.0f}mm">
    <div class="zimg" style="left:{IX:.1f}mm;width:{FW:.1f}mm;height:{IH}mm"><img src="{IMG}agave.jpg" alt="A desert plant in the rain: water runs down its leaves to its roots"></div>
    <svg class="zsvg" viewBox="0 0 184 {DH:.0f}"><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#D95D27"/></marker></defs>{lines}</svg>
    {calls}</div>'''))

# ------------------------------------------------------------ 38 desert animals
A = [('Wild cat', 'wildcat.jpg'), ('Scorpion', 'scorpion.jpg'), ('Dabb', 'dabb.jpg'), ('Wolf', 'wolf.jpg')]
ac = ''.join(f'<div class="acard"><div class="pic"><img src="{IMG}{f}" alt="{n}"></div><div class="nm">{n}</div></div>' for n, f in A)
P.append(page(38, 'sky-hot', f'''<div class="eyebrow" style="margin-top:5mm"><i data-icon="paw"></i>Desert animals</div>
  <h1 class="title" style="font-size:26pt;margin-bottom:1mm">How do desert animals live?</h1>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:4mm;margin-top:3mm">
    <div class="fact"><span class="ib"><i data-icon="droplet"></i></span><p>Many desert animals get most of their water from <b>eating plants or other animals</b>. Many of them are active at <b>night</b>.</p></div>
    {listen(4, 'Desert animals')}</div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-top:4mm">{ac}</div>
  <div style="margin-top:5mm">{choose([('A hot {b} is a dry habitat that gets very little rain.', 'Arctic', 'Desert'), ('Desert plants can {b} water in their stems and leaves.', 'store', 'shed'), ('Many desert animals are active at {b}.', 'night', 'day')])}</div>'''))

# ------------------------------------------------------------ 39 the Arctic
globe = f'''<div class="gcard"><span class="garc">Arctic</span><div class="gbox"><img src="{IMG}globe.png" alt="Planet Earth seen from above the North Pole, with the white Arctic ice">
  <span class="gpin" style="left:47%;top:27%"></span><span class="glab" style="left:47%;top:27%">North Pole</span></div></div>'''
P.append(page(39, 'sky-cold', f'''<div class="eyebrow" style="margin-top:5mm"><i data-icon="snowflake"></i>Cold deserts</div>
  <h1 class="title" style="font-size:28pt">What is the Arctic like?</h1>
  <div class="fact" style="margin-top:2mm"><span class="ib"><i data-icon="book"></i></span><p>There are cold deserts, too. The <span class="hl">Arctic</span> is a <b>cold desert</b> near the <b>North Pole</b>.<br>Polar bears, Arctic foxes, seals and reindeer live in the Arctic.<br>Polar bears and Arctic foxes have <b>thick white fur</b> to keep <b>warm</b> and <b>hide</b>.</p></div>
  <div style="display:grid;grid-template-columns:1fr 56mm;gap:4mm;margin-top:4mm">
    <div class="photo" style="height:55mm"><img src="{IMG}arctic.jpg" alt="The snowy, icy Arctic"><span class="tag">The Arctic</span></div>{globe}</div>
  <div style="display:grid;grid-template-columns:1fr 66mm;gap:4mm;margin-top:4mm;align-items:center">
    <div class="talk" style="gap:3mm"><img class="char" src="{IMG}char_explorer.png" alt="{ALEX}" style="height:28mm">
      <div class="bubble left alex" style="flex:1"><span class="who">{ALEX} · Remember your prediction?</span>Yes! A desert can be very cold. It is a desert because it gets very little rain or snow.</div></div>
    {listen(5, 'What is the Arctic like?')}</div>
  <div style="margin-top:4mm">{complete(['The {b} is a cold desert near the North Pole.', 'Polar bears, Arctic {b}, seals and {b} live in the Arctic.', 'Polar bears and Arctic foxes have thick white fur to keep {b} and {b}.'])}</div>''', 'cold'))

# ------------------------------------------------------------ 40 Arctic animals
AN = [('Polar bear', 'polarbear.jpg'), ('Arctic fox', 'polarfox.jpg'), ('Seal', 'seal.jpg'), ('Reindeer', 'reindeer.jpg')]
an = ''.join(f'<div class="animal"><div class="pic" style="height:86mm"><img src="{IMG}{f}" alt="{n}"></div><div class="body"><div class="nm">{n}</div></div></div>' for n, f in AN)
P.append(page(40, 'sky-cold', f'''<div class="eyebrow" style="margin-top:4mm"><i data-icon="paw"></i>Arctic animals</div>
  <h1 class="title" style="font-size:26pt;margin:1mm 0 1.5mm">What animals live in the Arctic?</h1>
  <div class="fact" style="padding:3mm 5mm 3mm 4.5mm;align-items:center"><span class="ib"><i data-icon="snowflake"></i></span><p style="font-size:14pt">Polar bears, Arctic foxes, seals and reindeer live in the Arctic.</p></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:5mm">{an}</div>''', 'cold'))

# ------------------------------------------------------------ 41 Arctic plants + comparison
def th(names): return '<div class="thumbs">' + ''.join(f'<img src="{IMG}{n}.jpg" alt="">' for n in names) + '</div>'
cmp = f'''<div class="cmp2">
  <div></div><div class="h hot"><i data-icon="sun"></i>Hot desert</div><div class="h cold"><i data-icon="snowflake"></i>Arctic</div>
  <div class="k"><i data-icon="cloud-rain"></i>Rain</div><div class="v both"><i data-icon="droplet" style="stroke:#4D9DB8"></i>Very little rain</div>
  <div class="k"><i data-icon="temperature"></i>Weather</div><div class="v hot"><i data-icon="sun-high"></i>Very hot</div><div class="v cold"><i data-icon="snowflake"></i>Very cold</div>
  <div class="k"><i data-icon="plant-2"></i>Plants</div><div class="v hot"><i data-icon="droplet"></i>Store water</div><div class="v cold"><i data-icon="leaf"></i>Small and low</div>
  <div class="k"><i data-icon="paw"></i>Animals</div><div class="v hot">{th(['wildcat', 'scorpion', 'dabb', 'wolf'])}</div><div class="v cold">{th(['polarbear', 'polarfox', 'seal', 'reindeer'])}</div>
</div>'''
P.append(page(41, '', f'''<div class="eyebrow" style="margin-top:5mm"><i data-icon="plant-2"></i>Arctic plants</div>
  <h1 class="title" style="font-size:28pt">What plants grow in the Arctic?</h1>
  <div class="photo" style="height:50mm;margin-top:2mm"><img src="{IMG}arcticplants.jpg" alt="Small, low plants growing close to the ground in the Arctic"><span class="tag">Small, low Arctic plants</span></div>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:4mm;margin-top:3mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="leaf"></i></span><p>In the Arctic, there are many <b>small, low</b> plants.</p></div>
    {listen(6, 'Arctic plants')}</div>
  <div style="margin-top:3mm">{choose([('Plants in the Arctic are {b}.', 'small', 'tall')])}</div>
  <div class="sec" style="margin-top:4mm"><span class="ib" style="background:var(--school-navy)"><i data-icon="arrows-exchange"></i></span><h2>Hot desert or cold desert?</h2></div>
  {cmp}''', 'cold'))

# ------------------------------------------------------------ 42 worksheet
lw = ''.join(f'<div class="cell"><div class="pic"><img src="{IMG}{f}" alt="picture {i}"></div><div class="ln"></div></div>' for i, f in enumerate(['desert.jpg', 'arctic.jpg'], 1))
AB = [('polar bear', 'polarbear.jpg'), ('scorpion', 'scorpion.jpg'), ('seal', 'seal.jpg'), ('wild cat', 'wildcat.jpg'), ('reindeer', 'reindeer.jpg'), ('dabb', 'dabb.jpg')]
abank = ''.join(f'<div class="an"><img src="{IMG}{f}" alt="{n}"><span>{n}</span></div>' for n, f in AB)
cols = ''.join(f'<div class="col"><b style="background:{bg}"><img src="{IMG}{im}" alt="{t}">{t}</b>' + '<div class="l"></div>' * 3 + '<div style="height:3mm"></div></div>' for t, im, bg in [('Hot desert', 'desert.jpg', 'var(--hot-1)'), ('Arctic', 'arctic.jpg', 'var(--cold-1)')])
P.append(page(42, '', f'''<div class="wsb"><span class="ib" style="background:rgba(255,255,255,.22);width:12mm;height:12mm"><i data-icon="clipboard-check"></i></span>
    <div><div class="k">Chapter 4 · Lesson 1</div><div class="t">Hot and Cold Deserts – Worksheet</div></div></div>
  <div style="margin-top:4mm">{exhead(1, '', 'Look at the pictures and write the correct word.')}<div class="ex-body"><div class="bank"><span>Arctic</span><span>Desert</span></div><div class="lw2">{lw}</div></div></div></div>
  <div class="cold" style="margin-top:4mm">{exhead(2, '', 'Sort the animals: hot desert or Arctic?')}<div class="ex-body"><div class="abank">{abank}</div><div class="sort">{cols}</div></div></div></div>'''))

PAGE_CSS = '''
.hero{position:relative;height:69mm;border-radius:var(--r-l);overflow:hidden;margin-top:3mm;box-shadow:var(--shadow)}
.hero img{width:100%;height:100%;object-fit:cover;object-position:center 60%}
.hero .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,25,50,0) 35%,rgba(10,25,50,.55) 100%)}
.hero .ttl{position:absolute;left:7mm;bottom:5mm;color:#fff}
.hero .ttl .k{font:800 10.5pt/1 var(--display);letter-spacing:.14em;text-transform:uppercase;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.5);border-radius:99px;padding:1.8mm 3.5mm 1.4mm;display:inline-block}
.hero .ttl h1{font:800 36pt/1 var(--display);margin:2.5mm 0 0;text-shadow:0 2px 12px rgba(0,0,0,.35)}
.hero .side{position:absolute;top:5mm;font:800 10pt/1 var(--display);letter-spacing:.1em;text-transform:uppercase;color:#fff;padding:1.8mm 3.4mm 1.4mm;border-radius:99px;display:flex;gap:1.5mm;align-items:center}
.hero .side svg{width:4.4mm;height:4.4mm;stroke:#fff}
.hero .side.l{left:5mm;background:var(--hot-1)}.hero .side.r{right:5mm;background:var(--cold-1)}
.dlg{display:grid;gap:2.6mm;margin-top:4mm}
.dlg .row{display:flex;align-items:flex-end;gap:3mm}
.dlg .row.r{justify-content:flex-start;padding-left:10mm}
.dlg .row.l{padding-right:10mm}
.dlg .bubble{flex:1;padding:2.8mm 4.5mm 3.2mm;font-size:14.5pt}
.bottom{display:grid;grid-template-columns:1.1fr 1fr;gap:5mm;margin-top:5mm}
.qcard{border-radius:var(--r-l);padding:4mm 5mm;background:linear-gradient(135deg,var(--hot-4) 0%,var(--hot-4) 50%,var(--cold-4) 50%,var(--cold-4) 100%);border:1.6px solid #E9DCC7}
.qcard .k{font:800 9.5pt/1 var(--display);letter-spacing:.12em;text-transform:uppercase;color:var(--hot-1);display:flex;gap:1.6mm;align-items:center}
.qcard .k svg{width:4.4mm;height:4.4mm;stroke:var(--hot-1)}
.qcard .q{font:800 18pt/1.1 var(--display);margin:1.5mm 0 3mm}
.qcard .because{font-size:12.5pt;margin-top:3mm;color:var(--muted)}
.qcard .writeline{height:7mm}
.qcard .find{margin-top:2.5mm;font:700 10.5pt/1 var(--display);color:var(--cold-1);display:flex;align-items:center;gap:1.4mm}
.qcard .find svg{width:4mm;height:4mm;stroke:var(--cold-1)}
.mission{border-radius:var(--r-l);background:var(--school-navy);color:#fff;padding:4mm 5mm}
.mission .k{font:800 9.5pt/1 var(--display);letter-spacing:.12em;text-transform:uppercase;color:var(--school-yellow)}
.mission h3{font:800 15pt/1.1 var(--display);margin:1.2mm 0 2.2mm}
.mission ol{list-style:none;margin:0;padding:0;display:grid;gap:1.2mm}
.mission li{display:flex;gap:2.5mm;align-items:center;font-size:12pt;line-height:1.2}
.mission li .ib{width:7.4mm;height:7.4mm;border-radius:2.2mm}.mission li .ib svg{width:4.6mm;height:4.6mm}
.wsb{margin-top:5mm;border-radius:var(--r-l);background:linear-gradient(120deg,var(--hot-1),var(--hot-2) 48%,var(--cold-2) 52%,var(--cold-1));color:#fff;padding:4.5mm 6mm;display:flex;align-items:center;gap:4mm}
.wsb .k{font:800 9.5pt/1 var(--display);letter-spacing:.12em;text-transform:uppercase;opacity:.9}
.wsb .t{font:800 24pt/1.05 var(--display);margin-top:1mm}
'''
def html(extra=''):
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Hot and Cold Deserts – Chapter 4 Lesson 1</title>
<link rel="stylesheet" href="../css/premium.css"><link rel="stylesheet" href="../css/lesson_extra.css"><style>{PAGE_CSS}{extra}</style></head><body>
{chr(10).join(P)}
</body></html>'''
(R/'pages').mkdir(exist_ok=True)
(R/'pages/lesson.html').write_text(html())
(R/'pages/lesson_white.html').write_text(html('.page{background:#fff !important}'))
print('pages:', len(P))
