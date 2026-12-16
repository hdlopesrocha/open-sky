export interface StarNote {
  aliases?: string[];
  note: string;
}

/** Curated notes for the most recognisable stars. Keys match HYG proper names. */
export const STAR_NOTES: Record<string, StarNote> = {
  Sirius: {
    aliases: ['Dog Star'],
    note: 'The brightest star in Earth’s night sky, a hot blue-white binary only 8.6 light-years away. Its white-dwarf companion, Sirius B, was the first ever discovered.',
  },
  Canopus: {
    note: 'The second-brightest star in the night sky, a luminous white supergiant in Carina. Spacecraft have long used it as a navigation reference.',
  },
  Arcturus: {
    note: 'A luminous orange giant in Boötes and the brightest star in the northern celestial hemisphere. Its light began its journey toward Earth around the time of the pyramids.',
  },
  'Rigil Kentaurus': {
    aliases: ['Alpha Centauri', 'Alpha Centauri A'],
    note: 'The closest naked-eye star system to the Sun at 4.3 light-years. It is a triple system: two Sun-like stars and the faint red dwarf Proxima Centauri, which hosts a planet in its habitable zone.',
  },
  Vega: {
    note: 'A brilliant blue-white star in Lyra and one of the closest bright stars at 25 light-years. It was the northern pole star around 12,000 BCE and will be again in 13,700 CE.',
  },
  Capella: {
    note: 'Actually two yellow giant stars orbiting each other every 104 days. It is the sixth-brightest star in the night sky and the brightest in Auriga.',
  },
  Rigel: {
    note: 'A blue supergiant marking the left foot of Orion. It shines roughly 120,000 times brighter than the Sun and lies about 860 light-years away.',
  },
  Procyon: {
    aliases: ['Little Dog Star'],
    note: 'The brightest star in Canis Minor and one of our nearest stellar neighbours at 11.5 light-years. Like Sirius, it has a faint white-dwarf companion.',
  },
  Achernar: {
    note: 'The brightest star in Eridanus and the flattest known star, spinning so rapidly that its equator bulges far beyond its poles.',
  },
  Betelgeuse: {
    note: 'A red supergiant marking Orion’s shoulder. If placed at the centre of our Solar System, its outer layers would reach past the orbit of Mars. It will one day explode as a supernova.',
  },
  Hadar: {
    aliases: ['Beta Centauri', 'Agena'],
    note: 'A triple system of hot blue stars about 390 light-years away, and the eleventh-brightest star in the night sky.',
  },
  Altair: {
    note: 'A fast-spinning white star in Aquila, only 16.7 light-years away. It rotates once every 9 hours, flattening it noticeably at the poles.',
  },
  Acrux: {
    note: 'The brightest star in the Southern Cross (Crux) and the southernmost first-magnitude star. It is a multiple system of hot blue stars.',
  },
  Aldebaran: {
    note: 'The fiery orange eye of Taurus the bull, an aging giant about 65 light-years away. The Pioneer 10 probe is drifting toward it.',
  },
  Spica: {
    note: 'A close pair of blue stars in Virgo, orbiting each other every four days. Together they are one of the hottest and most massive nearby binaries.',
  },
  Antares: {
    aliases: ['Heart of the Scorpion'],
    note: 'A red supergiant at the heart of Scorpius, often called the rival of Mars because of its colour. Its name literally means “not Ares”.',
  },
  Pollux: {
    note: 'An orange giant in Gemini and the closest giant star to Earth, about 34 light-years away. A confirmed exoplanet, Pollux b, orbits it.',
  },
  Fomalhaut: {
    note: 'The “Lonely Star of Autumn”, a young white star in Piscis Austrinus surrounded by a dusty debris disc imaged by Hubble and JWST.',
  },
  Mimosa: {
    aliases: ['Beta Crucis'],
    note: 'A hot blue giant in the Southern Cross, one of the brightest stars in the southern sky.',
  },
  Deneb: {
    note: 'A white supergiant in Cygnus and one of the most luminous stars visible to the naked eye, roughly 2,600 light-years away. It forms the Summer Triangle with Vega and Altair.',
  },
  Regulus: {
    aliases: ['Little King'],
    note: 'A rapidly rotating blue-white star at the heart of Leo. It spins so fast that it is strongly flattened, and lies almost exactly on the ecliptic.',
  },
  Castor: {
    note: 'A remarkable six-star system in Gemini, with two bright blue stars accompanied by four faint red dwarfs.',
  },
  Adhara: {
    note: 'A brilliant blue giant in Canis Major. About 4.7 million years ago it passed within 34 light-years of the Sun and was the brightest star in Earth’s sky.',
  },
  Shaula: {
    note: 'The “stinger” of Scorpius, a triple system of hot blue stars about 570 light-years away.',
  },
  Bellatrix: {
    aliases: ['Amazon Star'],
    note: 'The “female warrior” marking Orion’s western shoulder, a hot blue giant about 250 light-years away.',
  },
  Alnilam: {
    note: 'The middle star of Orion’s Belt, a blue supergiant roughly 2,000 light-years away and one of the most luminous stars known.',
  },
  Alnitak: {
    note: 'The eastern star of Orion’s Belt, a triple system of hot blue stars. The Flame Nebula and Horsehead Nebula lie close to it in the sky.',
  },
  Alioth: {
    note: 'The brightest star of the Big Dipper, in Ursa Major. It is a peculiar blue-white star with a strong magnetic field.',
  },
  Dubhe: {
    note: 'The northern pointer star of the Big Dipper: a line from Dubhe through Merak leads to Polaris. It is an orange giant about 123 light-years away.',
  },
  Mirfak: {
    note: 'The brightest star in Perseus, a yellow-white supergiant around 510 light-years away.',
  },
  Polaris: {
    aliases: ['North Star', 'Pole Star'],
    note: 'The North Star sits less than one degree from the north celestial pole, making it a fixed anchor for northern navigators. It is a yellow supergiant about 430 light-years away.',
  },
  Mizar: {
    note: 'The middle star of the Big Dipper’s handle, the first telescopic double star ever discovered and actually a system of at least four stars.',
  },
  Alcor: {
    note: 'The faint companion to Mizar in the Big Dipper’s handle, together known as the “horse and rider”.',
  },
  Algol: {
    aliases: ['Demon Star'],
    note: 'The prototype of eclipsing binaries: every 2.87 days a dimmer orange star passes in front of a blue-white star and Algol fades noticeably to the naked eye.',
  },
  Alphard: {
    note: 'The brightest star in Hydra, the largest constellation. Its name comes from Arabic for “the solitary one”.',
  },
  Alpheratz: {
    note: 'The brightest star in Andromeda, shared with the Great Square of Pegasus. It is a blue-white star with unusually strong mercury and manganese lines.',
  },
  Mirach: {
    note: 'A red giant in Andromeda, famous as the star-hopper used to find the Andromeda Galaxy.',
  },
  Hamal: {
    note: 'An orange giant in Aries and the brightest star of the constellation. It lies about 66 light-years away.',
  },
  Diphda: {
    aliases: ['Deneb Kaitos'],
    note: 'The brightest star in Cetus, an orange giant marking the tail of the sea monster.',
  },
  Menkalinan: {
    note: 'A pair of white subgiant stars in Auriga that eclipse each other every two days.',
  },
  Alhena: {
    note: 'A brilliant white star marking the foot of Pollux in Gemini, about 109 light-years away.',
  },
  Peacock: {
    note: 'The brightest star in Pavo, a hot blue-white subgiant about 180 light-years away.',
  },
  'Kaus Australis': {
    note: 'The brightest star in Sagittarius and the “southern bow” of the Archer, a blue-white giant about 143 light-years away.',
  },
  Nunki: {
    note: 'A hot blue star in the handle of the Teapot asterism in Sagittarius and one of the oldest named stars.',
  },
  Atria: {
    note: 'An orange giant in Triangulum Australe, the brightest star in the far-southern constellation.',
  },
  Sargas: {
    note: 'A yellow-white giant in Scorpius, marking the scorpion’s tail.',
  },
};

export const CONSTELLATION_NOTES: Record<string, string> = {
  Andromeda: 'Home to the Andromeda Galaxy (M31), the nearest large spiral to our own. Its stars were once shared with Pegasus.',
  Orion: 'The Hunter is the most recognisable winter constellation, straddling the celestial equator. Its belt of three stars and the Orion Nebula make it a favourite for beginners.',
  'Ursa Major': 'The Great Bear contains the Big Dipper asterism, whose pointer stars lead to Polaris. It wheels around the north celestial pole all year from mid-northern latitudes.',
  Cassiopeia: 'The Queen sits opposite the Big Dipper across Polaris, tracing a distinctive W (or M) shape in the northern Milky Way.',
  Crux: 'The Southern Cross is the smallest constellation and a navigation icon of the southern hemisphere. Its long axis points toward the south celestial pole.',
  Scorpius: 'A dramatic J-shaped constellation whose heart is the red supergiant Antares. The Milky Way passes through its rich star fields and nebulae.',
  Sagittarius: 'The Archer’s “Teapot” asterism points toward the centre of the Milky Way, making this region one of the most rewarding for binoculars.',
  Taurus: 'The Bull features the orange eye Aldebaran, the Hyades cluster and the Pleiades (M45) on its shoulder.',
  Leo: 'The Lion is a prominent spring constellation whose “sickle” asterism resembles a backwards question mark, with Regulus at its base.',
  Cygnus: 'The Swan flies along the Milky Way, its bright star Deneb marking the tail. Also known as the Northern Cross.',
  Lyra: 'A small but brilliant constellation dominated by Vega, one of the brightest stars in the night sky.',
  'Canis Major': 'The Great Dog contains Sirius, the brightest star in the night sky, and lies at the feet of Orion.',
  Carina: 'The Keel of the ancient ship Argo Navis, home to Canopus and the spectacular Carina Nebula in the southern Milky Way.',
  Pegasus: 'The Winged Horse is marked by the Great Square of Pegasus, a landmark of the autumn sky.',
  Perseus: 'A hero of Greek myth depicted holding the severed head of Medusa (the star Algol). The Perseid meteor shower radiates from here every August.',
  Gemini: 'The Twins are marked by two bright stars, Castor and Pollux, near the feet of the Gemini figures.',
  'Ursa Minor': 'The Little Bear contains the Little Dipper, with Polaris at the tip of its handle — the North Star.',
  Aries: 'A small zodiac constellation of the ram, once home to the vernal equinox point.',
  Pisces: 'Two fish tied together by a ribbon, spanning a large, faint region of the autumn sky. The vernal equinox currently lies here.',
  Aquarius: 'The Water Bearer is a large, faint zodiac constellation in a region rich in galaxies and nebulae.',
  Aquila: 'The Eagle, flying beside the Milky Way, is led by the bright star Altair — one corner of the Summer Triangle.',
  'Bootes': 'The Herdsman is kite-shaped and anchored by Arcturus, the brightest star in the northern celestial hemisphere.',
  Virgo: 'The Maiden is the largest zodiac constellation, anchored by Spica and containing the rich Virgo Cluster of galaxies.',
  Centaurus: 'A sprawling southern constellation containing Alpha Centauri and Omega Centauri, the Milky Way’s largest globular cluster.',
  Canes: 'The Hunting Dogs — Canes Venatici — lie beneath the Big Dipper’s handle and contain several famous galaxies, including M51 and M94.',
  'Canes Venatici': 'The Hunting Dogs lie beneath the Big Dipper’s handle and contain several famous galaxies, including M51 and M94.',
  Libra: 'The Scales balance the seasons and contain the green-hued star Zubeneschamali.',
  Ophiuchus: 'The Serpent Bearer is a large constellation along the ecliptic, rich in globular clusters.',
  Serpens: 'The only constellation split into two separate parts: Serpens Caput (the head) and Serpens Cauda (the tail), held by Ophiuchus.',
  Cepheus: 'The King, a house-shaped constellation near Polaris, home to the red supergiant Garnet Star and the Fireworks Galaxy.',
  Draco: 'The Dragon winds between Ursa Major and Ursa Minor, with its head formed by a compact trapezoid of stars.',
  'Coma Berenices': 'Berenice’s Hair is a faint constellation beneath the Big Dipper’s handle that looks toward the north galactic pole and the Virgo Cluster.',
  'Corona Borealis': 'The Northern Crown is a delicate semicircle of stars, anchored by the gem-like Alphecca.',
  Auriga: 'The Charioteer is a pentagon-shaped constellation high in winter skies, led by bright Capella.',
  Eridanus: 'The River winds from near Orion far into the southern sky, ending at the brilliant star Achernar.',
  Cetus: 'The Sea Monster is a large autumn constellation whose head is marked by the variable star Mira — “the Wonderful”.',
  Hydra: 'The Water Snake is the largest constellation by area, stretching across a quarter of the sky, with Alphard as its solitary bright star.',
  Grus: 'The Crane is a graceful southern constellation whose brightest star, Alnair, shines in the autumn sky.',
  Pavo: 'The Peacock is a southern constellation whose brightest star, Peacock, marks the bird’s body.',
  Phoenix: 'The Phoenix is a southern constellation associated with the legendary firebird, anchored by the orange giant Ankaa.',
  'Triangulum Australe': 'The Southern Triangle is a small, bright constellation framed by three stars, including Atria.',
  Tucana: 'The Toucan hosts the Small Magellanic Cloud and the spectacular 47 Tucanae globular cluster.',
  Octans: 'The Octant contains the south celestial pole, but lacks a bright pole star like Polaris.',
  Mensa: 'The Table Mountain is a faint southern constellation containing part of the Large Magellanic Cloud.',
  Dorado: 'The Swordfish contains most of the Large Magellanic Cloud and the Tarantula Nebula, a vast star-forming region.',
  Volans: 'The Flying Fish is a small southern constellation near the Magellanic Clouds.',
  Chamaeleon: 'The Chameleon is a faint southern constellation close to the south celestial pole.',
  Apus: 'The Bird of Paradise is a small southern constellation near Octans.',
  Musca: 'The Fly is a small southern constellation in the rich Milky Way fields near Crux.',
  Circinus: 'The Compass is a faint southern constellation adjacent to Alpha Centauri.',
  Triangulum: 'The Triangle is a small northern constellation containing the Triangulum Galaxy (M33).',
};
