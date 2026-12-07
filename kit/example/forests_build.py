"""Forests – premium lesson (Chapter 4 Lesson 2, pages 43–50). Writes pages/forests_white.html."""
import pathlib
R = pathlib.Path(__file__).parent
IMG = '../assets/img/'
OWL, ALEX = 'Ollie the Owl', 'Explorer Alex'
BASE = 'https://me44885-jpg.github.io/science-g2/forests/listen/'
LT, CH = 'Forests', 'Chapter 4 · Lesson 2'

def top(theme='hot'):
    icon = 'trees' if theme == 'hot' else 'cloud-rain'
    return f'''<div class="topbar"><img class="logo" src="{IMG}logo.png" alt="Ajyal Al-Mawaheb School logo"><span class="school">Ajyal Al-Mawaheb School</span>
    <div class="chips"><span class="chip navy">{CH}</span><span class="chip theme"><i data-icon="{icon}"></i>{LT}</span></div></div>
  <div class="stripe"><i></i><i></i><i></i><i></i></div>'''
def foot(n): return f'<div class="foot">{LT} · Chapter 4 – Lesson 2<span class="pn">{n}</span></div>'
def page(n, body, theme='hot'):
    return f'<section class="page {theme}" id="p{n}">\n  {top(theme)}\n  {body}\n  {foot(n)}\n</section>'
def listen(i, title):
    return f'<a class="listen" href="{BASE}qr{i}.html"><img src="{IMG}qr_f{i}.png" alt="QR code: listen to {title}"><div><div class="k"><i data-icon="headphones"></i>Scan or click</div><div class="t">{title}</div><small>Click or scan to listen</small></div></a>'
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
# ------------------------------------------------------------ 43 introduction
P.append(page(43, f'''<div class="hero">
    <img src="{IMG}forest_hero.jpg" alt="A woodland forest on the left that turns into a green rain forest on the right"><div class="shade"></div>
    <span class="side l"><i data-icon="trees"></i>Woodland forest</span><span class="side r"><i data-icon="cloud-rain"></i>Rain forest</span>
    <div class="ttl"><span class="k">Lesson 2 · Let's explore!</span><h1>Forests</h1></div></div>
  <div class="dlg">
    <div class="row r"><div class="bubble right owl"><span class="who">{OWL}</span>All forests are the same. They all have lots of trees. Right?</div><img class="char" src="{IMG}char_guide.png" alt="{OWL}" style="height:25mm"></div>
    <div class="row l"><img class="char" src="{IMG}char_explorer.png" alt="{ALEX}" style="height:33mm"><div class="bubble left alex"><span class="who">{ALEX}</span>Forests have <b>many trees</b>. But some forests get <b>enough rain</b>, and some forests get rain <b>almost every day</b>!</div></div>
    <div class="row r"><div class="bubble right owl"><span class="who">{OWL}</span>Two kinds of forests? Wow! Let's go and explore them!</div><img class="char" src="{IMG}char_guide.png" alt="{OWL}" style="height:25mm"></div>
  </div>
  <div class="bottom">
    <div class="qcard"><div class="k"><i data-icon="bulb"></i>Predict first</div><div class="q">Do all forests get the same rain?</div>
      <span class="tick"><i></i>Yes</span><span class="tick"><i></i>No</span><span class="tick"><i></i>Not sure</span>
      <div class="because">I think so because…</div><div class="writeline"></div>
      <div class="find"><i data-icon="cloud-rain"></i>Find the answer on the rain forest page!</div></div>
    <div class="mission"><div class="k">Your mission today</div><h3>Become a Junior Forest Scientist</h3><ol>
      <li><span class="ib" style="background:var(--school-teal)"><i data-icon="book"></i></span>Learn the lesson words</li>
      <li><span class="ib" style="background:var(--hot-1)"><i data-icon="trees"></i></span>Explore a woodland forest</li>
      <li><span class="ib" style="background:#D9822B"><i data-icon="leaf"></i></span>See how leaves change</li>
      <li><span class="ib" style="background:#8B5A2B"><i data-icon="paw"></i></span>Meet forest animals</li>
      <li><span class="ib" style="background:var(--cold-2)"><i data-icon="cloud-rain"></i></span>Visit the rain forest</li>
      <li><span class="ib" style="background:#9A3FB5"><i data-icon="clipboard-check"></i></span>Finish the worksheet</li></ol></div>
  </div>'''))

# ------------------------------------------------------------ 44 vocabulary + woodland forest
def wp(word, img): return f'<div class="wp"><div class="pic"><img src="{IMG}{img}" alt="{word}"></div><div><div class="word">{word}</div><div class="w4"><span>{word}</span><span>{word}</span><span></span><span></span></div></div></div>'
P.append(page(44, f'''<div class="sec" style="margin-top:5mm"><span class="ib"><i data-icon="book"></i></span><h2>Lesson vocabulary</h2></div>
  <div style="display:grid;grid-template-columns:1fr 70mm;gap:4mm;margin-bottom:3mm">
    <div class="card" style="padding:3mm 4mm;font-size:15pt;line-height:1.35;display:flex;align-items:center"><span><b style="font-family:var(--display);color:var(--c1)">Tip:</b> Trace the grey word two times. Then write it two times on your own.</span></div>
    {listen(1, 'Lesson vocabulary')}</div>
  <div class="card tint" style="display:grid;gap:3mm;padding:3.5mm 4mm">{wp('Woodland forest', 'forest.jpg')}<div class="cold">{wp('Rain forest', 'rainforest.jpg')}</div></div>
  <div class="sec" style="margin-top:6mm"><span class="ib"><i data-icon="trees"></i></span><h2>What is a woodland forest like?</h2></div>
  <div class="photo" style="height:60mm"><img src="{IMG}forest.jpg" alt="A woodland forest with tall trees and green grass"><span class="tag">A woodland forest</span></div>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:5mm;margin-top:4mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="book"></i></span><p style="font-size:17pt">A <span class="hl">woodland forest</span> is a habitat that gets <b>enough rain</b> and <b>sunlight</b> for trees to <b>grow well</b>.</p></div>
    {listen(2, 'What is a woodland forest like?')}</div>'''))

# ------------------------------------------------------------ 45 trees and leaves
P.append(page(45, f'''<div class="eyebrow" style="margin-top:5mm"><i data-icon="leaf"></i>Woodland trees</div>
  <h1 class="title" style="font-size:28pt">What happens to the leaves?</h1>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:4mm;margin-top:2mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="leaf"></i></span><p>Most trees in the woodland forest have leaves that <b>change color</b> and <b>fall</b> in <b>autumn</b>.<br>Some trees <b>stay green</b> all year.</p></div>
    {listen(3, 'Trees in the woodland forest')}</div>
  <div class="photo" style="height:92mm;margin-top:4mm"><img src="{IMG}autumn.jpg" alt="Woodland trees in autumn with orange leaves falling, next to evergreen trees"><span class="tag">Leaves change color and fall in autumn</span></div>
  <div style="margin-top:5mm">{complete(['A woodland forest is a habitat that gets enough {b} and sunlight for trees to {b} well.', 'Most trees have leaves that change color and {b} in autumn.', 'Some trees stay {b} all year.'])}</div>'''))

# ------------------------------------------------------------ 46 life in the woodland forest
AN = [('Owl', 'owl.jpg', 'The owl has <b>big eyes</b>. It hunts at <b>night</b>.'),
      ('Woodpecker', 'woodpecker.jpg', 'The woodpecker has a <b>long, sharp beak</b>. It pecks trees to find <b>insects</b> to eat.'),
      ('Squirrel', 'squirrel.jpg', 'The squirrel has <b>large cheeks</b>. They help it carry many <b>nuts</b>.'),
      ('Deer', 'deer.jpg', 'The deer\'s <b>spotted skin</b> helps it <b>hide</b> in the forest.')]
an = ''.join(f'<div class="hcard"><img src="{IMG}{f}" alt="{n}"><div><div class="nm">{n}</div><p>{t}</p></div></div>' for n, f, t in AN)
P.append(page(46, f'''<div class="eyebrow" style="margin-top:4mm"><i data-icon="paw"></i>Forest animals</div>
  <h1 class="title" style="font-size:26pt;margin:1mm 0 1.5mm">How do animals live in the forest?</h1>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:4mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="paw"></i></span><p style="font-size:15pt"><b>Deer</b>, <b>bears</b>, <b>foxes</b>, birds, insects and worms live in the woodland forest.</p></div>
    {listen(4, 'Life in the woodland forest')}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-top:5mm">{an}</div>
  <div class="qline"><span class="ib"><i data-icon="eye"></i></span><div><b>Read the picture:</b> How does the woodpecker get its food?<div class="writeline"></div></div></div>'''))

# ------------------------------------------------------------ 47 rain forest
P.append(page(47, f'''<div class="eyebrow" style="margin-top:5mm"><i data-icon="cloud-rain"></i>Rain forests</div>
  <h1 class="title" style="font-size:28pt">What is a rain forest?</h1>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:4mm;margin-top:2mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="book"></i></span><p>A <span class="hl">rain forest</span> is a habitat where it rains <b>almost every day</b>. Trees grow <b>tall</b> and have <b>large leaves</b>. Many kinds of plants and animals live in the rain forest.</p></div>
    {listen(5, 'What is a rain forest?')}</div>
  <div class="photo" style="height:78mm;margin-top:4mm"><img src="{IMG}rainforest.jpg" alt="A green rain forest with tall trees and large leaves"><span class="tag">A rain forest</span></div>
  <div class="talk" style="gap:3mm;margin-top:4mm"><img class="char" src="{IMG}char_explorer.png" alt="{ALEX}" style="height:28mm">
    <div class="bubble left alex" style="flex:1"><span class="who">{ALEX} · Remember your prediction?</span>No! A woodland forest gets enough rain. A rain forest gets rain almost every day.</div></div>
  <div style="margin-top:4mm">{complete(['A {b} forest is a habitat where it rains almost every day.', 'Trees in the rain forest grow {b} and have {b} leaves.'])}</div>''', 'cold'))

# ------------------------------------------------------------ 48 rain forest animals
def zone(t, icon, items):
    cards = ''.join(f'<div class="acard"><div class="pic"><img src="{IMG}{f}" alt="{n}"></div><div class="nm">{n}</div></div>' for n, f in items)
    return f'<div class="zone"><div class="zh"><i data-icon="{icon}"></i>{t}</div><div class="zg">{cards}</div></div>'
P.append(page(48, f'''<div class="eyebrow" style="margin-top:4mm"><i data-icon="paw"></i>Rain forest animals</div>
  <h1 class="title" style="font-size:26pt;margin:1mm 0 1.5mm">Where do rain forest animals live?</h1>
  <div style="display:grid;grid-template-columns:1fr 62mm;gap:4mm">
    <div class="fact" style="align-items:center"><span class="ib"><i data-icon="paw"></i></span><p style="font-size:15pt">Bats, insects and colorful birds live in the <b>treetops</b>. This parrot eats <b>fruit</b> and <b>seeds</b> from tall trees. <b>Tigers</b> and <b>anteaters</b> live on the <b>ground</b>.</p></div>
    {listen(6, 'Rain forest animals')}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-top:4mm">
    {zone('In the treetops', 'trees', [('Parrot', 'parrot.jpg'), ('Bat', 'bat.jpg')])}
    {zone('On the ground', 'paw', [('Tiger', 'tiger.jpg'), ('Anteater', 'anteater.jpg')])}</div>
  <div style="margin-top:5mm">{choose([('Bats and colorful birds live in the {b}.', 'treetops', 'ground'), ('Tigers live on the {b}.', 'treetops', 'ground')])}</div>''', 'cold'))

# ------------------------------------------------------------ 49 comparison + Saudi forests
def th(names): return '<div class="thumbs">' + ''.join(f'<img src="{IMG}{n}.jpg" alt="">' for n in names) + '</div>'
cmp = f'''<div class="cmp2">
  <div></div><div class="h hot"><i data-icon="trees"></i>Woodland forest</div><div class="h cold"><i data-icon="cloud-rain"></i>Rain forest</div>
  <div class="k"><i data-icon="tree"></i>Trees</div><div class="v both"><i data-icon="trees" style="stroke:#3E7D2A"></i>Many trees</div>
  <div class="k"><i data-icon="cloud-rain"></i>Rain</div><div class="v hot"><i data-icon="droplet"></i>Enough rain</div><div class="v cold"><i data-icon="cloud-rain"></i>Almost every day</div>
  <div class="k"><i data-icon="leaf"></i>Leaves</div><div class="v hot"><i data-icon="leaf"></i>Fall in autumn</div><div class="v cold"><i data-icon="leaf-2"></i>Tall trees, large leaves</div>
  <div class="k"><i data-icon="paw"></i>Animals</div><div class="v hot">{th(['owl', 'woodpecker', 'squirrel', 'deer'])}</div><div class="v cold">{th(['parrot', 'bat', 'tiger', 'anteater'])}</div>
</div>'''
P.append(page(49, f'''<div class="sec" style="margin-top:5mm"><span class="ib" style="background:var(--school-navy)"><i data-icon="arrows-exchange"></i></span><h2>Woodland forest or rain forest?</h2></div>
  {cmp}
  <div class="sec" style="margin-top:6mm"><span class="ib" style="background:#9A3FB5"><i data-icon="message-circle"></i></span><h2>Think, talk and write</h2></div>
  <div class="talk" style="margin-bottom:3mm"><img class="char" src="{IMG}char_guide.png" alt="{OWL}" style="height:24mm">
    <div class="bubble left owl" style="flex:1"><span class="who">{OWL}</span>Look at the table. Talk with a friend, then write your answer.</div></div>
  <div class="ex"><div class="ex-body">
    <div class="qi"><span class="n">1</span><div class="stem"><b>Compare.</b> How are forests alike? How are they different?<div class="writeline"></div><div class="writeline"></div></div></div>
    <div class="qi"><span class="n">2</span><div class="stem">Name two animals that live in the woodland forest.<div class="writeline"></div></div></div>
    <div class="qi"><span class="n">3</span><div class="stem">How do living things live in the forest?<div class="writeline"></div></div></div>
  </div></div>'''))

# ------------------------------------------------------------ 50 worksheet
lw = ''.join(f'<div class="cell"><div class="pic"><img src="{IMG}{f}" alt="picture {i}"></div><div class="ln"></div></div>' for i, f in enumerate(['desert.jpg', 'forest.jpg', 'rainforest.jpg', 'arctic.jpg'], 1))
AB = [('deer', 'deer.jpg'), ('tiger', 'tiger.jpg'), ('squirrel', 'squirrel.jpg'), ('parrot', 'parrot.jpg'), ('owl', 'owl.jpg'), ('anteater', 'anteater.jpg')]
abank = ''.join(f'<div class="an"><img src="{IMG}{f}" alt="{n}"><span>{n}</span></div>' for n, f in AB)
cols = ''.join(f'<div class="col"><b style="background:{bg}"><img src="{IMG}{im}" alt="{t}">{t}</b>' + '<div class="l"></div>' * 3 + '<div style="height:3mm"></div></div>' for t, im, bg in [('Woodland forest', 'forest.jpg', 'var(--hot-1)'), ('Rain forest', 'rainforest.jpg', 'var(--cold-1)')])
P.append(page(50, f'''<div class="wsb"><span class="ib" style="background:rgba(255,255,255,.22);width:12mm;height:12mm"><i data-icon="clipboard-check"></i></span>
    <div><div class="k">{CH}</div><div class="t">{LT} – Worksheet</div></div></div>
  <div style="margin-top:4mm">{exhead(1, '', 'Look at the pictures and write the correct word.')}<div class="ex-body"><div class="bank"><span>Rain forest</span><span>Hot desert</span><span>Arctic</span><span>Woodland forest</span></div><div class="lw2 l4">{lw}</div></div></div></div>
  <div class="cold" style="margin-top:4mm">{exhead(2, '', 'Sort the animals: woodland forest or rain forest?')}<div class="ex-body"><div class="abank">{abank}</div><div class="sort">{cols}</div></div></div></div>
'''))

PAGE_CSS = (R/'build.py').read_text().split("PAGE_CSS = '''")[1].split("'''")[0] + '''
:root{--hot-1:#3E7D2A;--hot-2:#8BBF3F;--hot-3:#CFE5B0;--hot-4:#F3F9EA;--hot-5:#24401A;
      --cold-1:#0B5E55;--cold-2:#1FA38F;--cold-3:#AEE0D6;--cold-4:#EAF7F4;--cold-5:#0B3F39}
.page{background:#fff !important}
.cmp2 .h.hot{background:linear-gradient(135deg,#5A9A35,#2F6B20)}
.cmp2 .h.cold{background:linear-gradient(135deg,#17907E,#0B5E55)}
.cmp2 .v.hot{background:#E7F3D8;border:1.4px solid #B9D99A}.cmp2 .v.hot svg{stroke:#2F6B20}
.cmp2 .v.cold{background:#DDF3EE;border:1.4px solid #96D3C6}.cmp2 .v.cold svg{stroke:#0B5E55}
.cmp2 .v.both{background:linear-gradient(90deg,#E7F3D8,#DDF3EE)}
.animal .pic img{object-position:center 18%}
.animal .say{margin:1.6mm 0 0;font-size:13.5pt;line-height:1.3;text-align:center}
.qline{display:flex;gap:3mm;align-items:flex-start;margin-top:4mm;background:var(--c4);border:1.4px solid var(--c3);border-radius:var(--r-m);padding:3mm 4mm;font-size:15pt}
.qline b{font-family:var(--display);color:var(--c1)}
.qline .writeline{height:8mm;border-bottom:1.6px solid var(--c5);margin-top:1mm}
.zone{border:1.6px solid var(--c3);border-radius:var(--r-l);padding:2.5mm;background:var(--c4)}
.zone .zh{display:flex;align-items:center;justify-content:center;gap:2mm;font:800 15pt/1 var(--display);color:#fff;background:var(--c1);border-radius:99px;padding:2.4mm 3mm;margin-bottom:2.5mm}
.zone .zh svg{width:5mm;height:5mm;stroke:#fff}
.zone .zg{display:grid;grid-template-columns:1fr 1fr;gap:2.5mm}
.zone .acard .pic{height:auto;aspect-ratio:1/1}
.ex .writeline{height:9mm;border-bottom:1.6px solid #C9C4BA;margin-top:1mm}
.w4{grid-template-columns:1fr 1fr}.w4 span{font-size:17pt;height:12mm;line-height:12mm}.w4 span:nth-child(3){border-left:0}.w4 span:nth-child(n+3){border-top:1.2px solid var(--c3)}
.wp .pic{height:30mm}
.hcard{display:flex;gap:3mm;align-items:center;background:#fff;border-radius:var(--r-l);box-shadow:var(--shadow);padding:2.5mm;border:1.4px solid var(--c3)}
.hcard img{width:50mm;height:50mm;border-radius:var(--r-m);flex:none;display:block}
.hcard .nm{font:800 18pt/1 var(--display);color:var(--c5);margin-bottom:1.5mm}
.hcard p{margin:0;font-size:13pt;line-height:1.3}
.cmp2 .thumbs img{border-radius:2.5mm}
.lw2.l4{grid-template-columns:repeat(4,1fr);gap:4mm;padding:0}
.lw2.l4 .pic{height:34mm}
.lw2.l4 .ln{height:11mm}
'''
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Forests – Chapter 4 Lesson 2</title>
<link rel="stylesheet" href="../css/premium.css"><link rel="stylesheet" href="../css/lesson_extra.css"><style>{PAGE_CSS}</style></head><body>
{chr(10).join(P)}
</body></html>'''
(R/'pages/forests_white.html').write_text(html)
print('pages:', len(P))
