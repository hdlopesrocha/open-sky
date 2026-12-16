#!/usr/bin/env python3
"""Rebuild the bundled Open Sky star, constellation and deep-sky catalogues.

Inputs (place in RAW_DIR, default ./scripts/raw):
  hyg.csv                       HYG Database v4.1 — https://github.com/astronexus/HYG-Database (CC BY-SA 4.0)
  d3_constellations.json        d3-celestial — https://github.com/ofrohn/d3-celestial (BSD-3-Clause)
  d3_constellations.lines.json  d3-celestial
  d3_messier.json               d3-celestial

Usage:
  python3 scripts/build-data.py [RAW_DIR] [OUT_DIR]

The raw catalogue files are not committed; the processed JSON in src/data is what the app imports.
Friendly Messier names, curated descriptions and distances live in this script.
"""
import csv, json, math, re, os, sys

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'raw')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'src', 'data')
os.makedirs(OUT, exist_ok=True)

# ---------- constellations lookup ----------
cons_raw=json.load(open(f'{SRC}/d3_constellations.json'))
cons_names={f['properties']['desig']: f['properties']['name'] for f in cons_raw['features']}

# ---------- stars ----------
stars=[]
seen=[]
with open(f'{SRC}/hyg.csv', newline='', encoding='utf-8') as f:
    for r in csv.DictReader(f):
        try:
            mag=float(r['mag']); ra=float(r['ra'])*15.0; dec=float(r['dec'])
        except Exception:
            continue
        if mag>6.0 or r['proper']=='Sol': continue
        comp=int(r['comp'] or 0)
        if comp>1: continue
        # dedupe very close duplicates
        dup=False
        for (sra,sdec) in seen:
            dra=((ra-sra+180)%360-180)*math.cos(math.radians(dec))
            ddec=dec-sdec
            if dra*dra+ddec*ddec < 0.035**2:
                dup=True; break
        if dup: continue
        seen.append((ra,dec))
        proper=(r['proper'] or '').strip()
        con=(r['con'] or '').strip()
        bayer=(r['bayer'] or '').strip()
        flam=(r['flam'] or '').strip()
        dist=None
        try:
            d=float(r['dist'])
            if 0<d<9000: dist=round(d*3.26156,2)
        except Exception: pass
        ci=None
        try: ci=round(float(r['ci']),3)
        except Exception: pass
        absmag=None
        try: absmag=round(float(r['absmag']),2)
        except Exception: pass
        desig=''
        if bayer: desig=bayer+' '+con
        elif flam: desig=flam+' '+con
        greek={'alf':'α','bet':'β','gam':'γ','del':'δ','eps':'ε','zet':'ζ','eta':'η','the':'θ','iot':'ι','kap':'κ','lam':'λ','mu':'μ','nu':'ν','xi':'ξ','omi':'ο','pi':'π','rho':'ρ','sig':'σ','tau':'τ','ups':'υ','phi':'φ','chi':'χ','psi':'ψ','ome':'ω'}
        # HYG bayer is like 'Alp' or 'Alp1'; convert leading 3 letters
        if bayer:
            m=re.match(r'([A-Za-z]{3})(.*)', r['bayer'].strip())
            if m:
                key=m.group(1).lower()
                # HYG uses 3-letter abbrev w/ first capital: Alp, Bet...
                if key in greek: desig=greek[key]+m.group(2).strip()+' '+con
                else: desig=r['bayer'].strip()+' '+con
        ident=('hip'+r['hip']) if r['hip'] else ('hyg'+r['id'])
        s={'id':ident,'ra':round(ra,5),'dec':round(dec,5),'mag':round(mag,3)}
        if proper: s['name']=proper
        if desig: s['desig']=desig
        if con: s['con']=con; s['constellation']=cons_names.get(con,con)
        if dist is not None: s['dist']=dist
        if absmag is not None: s['absmag']=absmag
        if ci is not None: s['ci']=ci
        spec=(r['spect'] or '').strip()
        if spec: s['spect']=spec
        if dist is not None: s['lum']=round(float(r['lum']),2) if r['lum'] else None
        stars.append(s)
stars.sort(key=lambda s:s['mag'])
for s in stars:
    if s.get('lum') is None: s.pop('lum',None)
print('stars',len(stars),'named',sum(1 for s in stars if s.get('name')))
json.dump({'_source':'HYG Database v4.1 (CC BY-SA 4.0) · stars to mag 6.0','stars':stars}, open(f'{OUT}/stars.json','w'), ensure_ascii=False, separators=(',',':'))

# ---------- constellations ----------
lines_raw=json.load(open(f'{SRC}/d3_constellations.lines.json'))
out=[]
for f in lines_raw['features']:
    abbr=f['id']
    c=next(x for x in cons_raw['features'] if x['properties']['desig']==abbr)
    props=c['properties']; disp=props.get('display',[0,0])
    ra=disp[0]%360; dec=disp[1]
    lines=[]
    for line in f['geometry']['coordinates']:
        lines.append([[round(p[0]%360,3), round(p[1],3)] for p in line])
    out.append({'abbr':abbr,'name':props['name'],'ra':round(ra,3),'dec':round(dec,3),'rank':int(props.get('rank',3)),'lines':lines})
out.sort(key=lambda x:x['name'])
# d3-celestial splits Serpens into two features sharing the abbreviation "Ser"; merge them into one IAU constellation.
merged = {}
final = []
for c in out:
    if c['abbr'] == 'Ser' and 'Ser' in merged:
        merged['Ser']['lines'] += c['lines']
        merged['Ser']['name'] = 'Serpens'
        merged['Ser']['ra'] = 265.0
        merged['Ser']['dec'] = -2.0
    else:
        if c['abbr'] == 'Ser':
            c['name'] = 'Serpens'
            merged['Ser'] = c
        final.append(c)
out = final
print('constellations',len(out))
json.dump({'_source':'d3-celestial constellation lines & names (BSD-3-Clause)','constellations':out}, open(f'{OUT}/constellations.json','w'), ensure_ascii=False, separators=(',',':'))

# ---------- deep sky ----------
m=json.load(open(f'{SRC}/d3_messier.json'))
FRIENDLY={
'M1':'Crab Nebula','M6':'Butterfly Cluster','M7':'Ptolemy Cluster','M8':'Lagoon Nebula','M11':'Wild Duck Cluster',
'M13':'Hercules Cluster','M16':'Eagle Nebula','M17':'Omega Nebula','M20':'Trifid Nebula','M24':'Sagittarius Star Cloud',
'M27':'Dumbbell Nebula','M31':'Andromeda Galaxy','M33':'Triangulum Galaxy','M42':'Orion Nebula','M43':"De Mairan's Nebula",
'M44':'Beehive Cluster','M45':'Pleiades','M51':'Whirlpool Galaxy','M57':'Ring Nebula','M63':'Sunflower Galaxy',
'M64':'Black Eye Galaxy','M76':'Little Dumbbell Nebula','M77':'Cetus A','M81':"Bode's Galaxy",'M82':'Cigar Galaxy',
'M83':'Southern Pinwheel Galaxy','M87':'Virgo A','M94':"Cat's Eye Galaxy",'M97':'Owl Nebula','M101':'Pinwheel Galaxy',
'M102':'Spindle Galaxy','M104':'Sombrero Galaxy','M106':'M106','M110':'M110'
}
DIST={'M1':6500,'M8':4100,'M13':22200,'M16':7000,'M20':5200,'M27':1360,'M31':2530000,'M33':2730000,'M42':1344,'M44':577,
'M45':444,'M51':23000000,'M57':2570,'M63':27000000,'M64':17000000,'M74':32000000,'M77':47000000,'M81':12000000,'M82':12000000,
'M83':15000000,'M87':53000000,'M94':16000000,'M101':21000000,'M104':29000000,'M106':24000000}
DESC={
'M1':"The shattered remains of a supernova witnessed by Chinese and Arab astronomers in 1054 CE. A pulsar spinning 30 times a second sits at its heart.",
'M8':"A vast stellar nursery glowing around the young cluster NGC 6530. The dark 'lagoon' cutting through it is a dense lane of interstellar dust.",
'M13':"A grand swarm of roughly 300,000 ancient stars, orbiting the Milky Way's halo about 22,000 light-years away.",
'M16':"The Eagle Nebula houses the towering columns of gas and dust made famous by the Hubble Space Telescope's 'Pillars of Creation'.",
'M20':"A rare pairing: a reddish emission nebula, a blue reflection nebula and dark dust lanes dividing the glowing cloud into three lobes.",
'M27':"A dying Sun-like star has cast off its outer layers, creating this twin-lobed planetary nebula about 1,360 light-years away.",
'M31':"The nearest large spiral galaxy to our own, and the most distant object easily seen with the naked eye. It is on a slow collision course with the Milky Way.",
'M33':"A face-on spiral galaxy and the third-largest member of the Local Group, after Andromeda and the Milky Way.",
'M42':"The closest massive star-forming region to Earth and a naked-eye 'star' in Orion's sword — a busy nursery of newborn suns.",
'M44':"Also called the Beehive Cluster, this nearby open cluster in Cancer is one of the closest star clusters to our Solar System.",
'M45':"The Seven Sisters: a young open cluster of hot, blue stars about 444 light-years away, wrapped in faint blue reflection nebulosity.",
'M51':"A textbook grand-design spiral interacting with a smaller companion galaxy, NGC 5195. Its face-on arms are a favourite of astrophotographers.",
'M57':"The Ring Nebula: the glowing shell of a Sun-like star's final layers, surrounding a tiny white-dwarf ember.",
'M63':"A flocculent spiral galaxy with patchy, feathery arms, located in the constellation Canes Venatici.",
'M64':"A spiral galaxy with a striking dark band of dust across its bright core — likely the result of a past merger.",
'M74':"A large, face-on spiral galaxy in Pisces, sometimes called the Phantom Galaxy for its low surface brightness.",
'M77':"A Seyfert galaxy with an intensely bright active nucleus powered by a supermassive black hole.",
'M81':"A grand spiral galaxy in Ursa Major, paired across the sky with the starburst galaxy M82.",
'M82':"A starburst galaxy seen edge-on, with a disc exploding with star formation after a close encounter with M81.",
'M83':"A bright barred spiral in Hydra, sometimes called the Southern Pinwheel. Six supernovae have been recorded in it since 1923.",
'M87':"A giant elliptical galaxy at the heart of the Virgo Cluster. Its central black hole became the first ever imaged, in 2019.",
'M94':"A spiral galaxy in Canes Venatici with a bright inner ring and a remarkably smooth outer disc.",
'M101':"The Pinwheel Galaxy: a large, face-on spiral in Ursa Major, nearly twice the diameter of the Milky Way.",
'M104':"The Sombrero Galaxy: an edge-on spiral with a brilliant bulge and a dark dust lane, seen in the constellation Virgo.",
'M106':"A spiral galaxy in Canes Venatici with anomalous arms and a central supermassive black hole.",
'LMC':"The Large Magellanic Cloud is a satellite galaxy of the Milky Way and the site of Supernova 1987A. It spans about 14,000 light-years.",
'SMC':"The Small Magellanic Cloud is an irregular dwarf galaxy gravitationally bound to the Milky Way and the Large Magellanic Cloud.",
}
TYPE_LABEL={'snr':'Supernova remnant','gc':'Globular cluster','oc':'Open cluster','sfr':'Star-forming nebula','pn':'Planetary nebula','pos':'Asterism / star cloud','rn':'Reflection nebula','s':'Spiral galaxy','e':'Elliptical galaxy','i':'Irregular galaxy'}
TYPE_GROUP={'snr':'nebula','sfr':'nebula','pn':'nebula','rn':'nebula','gc':'cluster','oc':'cluster','pos':'cluster','s':'galaxy','e':'galaxy','i':'galaxy'}
GENERIC={
'gc':"A tightly bound, spherical swarm of ancient stars orbiting the Milky Way's halo. Its hundreds of thousands of suns formed early in the galaxy's history.",
'oc':"A loose family of young stars born together from the same cloud of gas and dust, still drifting through the Milky Way's disc.",
'sfr':"A glowing cloud of hydrogen where new stars are being born. Ultraviolet light from hot young stars makes the gas shine.",
'pn':"The expanding shell of gas shed by a dying Sun-like star, lit up by the hot white dwarf left behind at its centre.",
'snr':"The expanding debris of an exploded star, sweeping up surrounding gas and dust.",
'rn':"A cloud of dust that reflects the blue-white light of nearby young stars.",
's':"A vast rotating city of stars, gas and dust, held together by gravity and a central supermassive black hole.",
'e':"A galaxy with a smooth, ellipsoidal shape, dominated by older stars and little ongoing star formation.",
'i':"A galaxy with an irregular shape, often shaped by gravitational encounters with larger neighbours.",
'pos':"Not a true deep-sky object, but a rich patch of the Milky Way's star fields or an asterism — a chance alignment of stars."
}
FOCUS={'galaxy':26,'nebula':26,'cluster':28}
PRIO={'M31':90,'M42':88,'M45':86,'M13':82,'M51':80,'M81':78,'M101':76,'M104':74,'M33':74,'M1':72,'M8':71,'M44':70,'M57':70,'M27':68,'M83':70,'M87':69,'M82':68,'LMC':84,'SMC':80}
dsos=[]
for f in m['features']:
    p=f['properties']; mid=f['id']; typ=p['type']
    ra=round(f['geometry']['coordinates'][0]%360,4); dec=round(f['geometry']['coordinates'][1],4)
    alt=p.get('alt') or ''
    alt=alt.replace('´',"'").replace('’',"'").strip()
    if alt in ('Milky Way patch',): alt=''
    name=FRIENDLY.get(mid) or (alt if alt and mid in ('M6','M7','M11') else '') or mid
    client_type=TYPE_GROUP.get(typ,'other')
    d={'id':mid,'name':name,'catalog':(mid+(' · '+p['desig'] if p.get('desig') and p['desig']!='-' else '')),'alt':alt if alt!=name else '',
       'type':typ,'typeLabel':TYPE_LABEL.get(typ,'Deep-sky object'),'group':client_type,'mag':p.get('mag') if isinstance(p.get('mag'),(int,float)) else None,
       'dim':p.get('dim') or '','ra':ra,'dec':dec,
       'desc':DESC.get(mid) or GENERIC.get(typ,'A distant deep-sky object.'),
       'focusFov':FOCUS.get(client_type,28),'priority':PRIO.get(mid, 56 - (p.get('mag') if isinstance(p.get('mag'),(int,float)) else 7)*0.8)}
    if mid in DIST: d['distance']=DIST[mid]
    if mid in DESC: d['featured']=True
    dsos.append(d)
for eid,name,ra,dec,mag,dim,desc in [
 ('LMC','Large Magellanic Cloud',80.894,-69.756,0.9,'645x550',DESC['LMC']),
 ('SMC','Small Magellanic Cloud',13.187,-72.829,2.7,'320x185',DESC['SMC'])]:
    dsos.append({'id':eid,'name':name,'catalog':eid,'alt':'','type':'i','typeLabel':'Irregular galaxy','group':'galaxy','mag':mag,'dim':dim,'ra':ra,'dec':dec,'desc':desc,'focusFov':26,'priority':PRIO[eid],'distance':DIST.get(eid) or (163000 if eid=='LMC' else 200000),'featured':True})
print('dsos',len(dsos))
json.dump({'_source':'Messier catalogue via d3-celestial (BSD-3-Clause); descriptions curated','deepsky':dsos}, open(f'{OUT}/deepsky.json','w'), ensure_ascii=False, separators=(',',':'))

# ---------- summary ----------
for p in ['stars.json','constellations.json','deepsky.json']:
    print(p, round(os.path.getsize(f'{OUT}/{p}')/1024,1),'KB')
