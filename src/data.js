/* Facts. Wording comes from the Cigar Lounge Mastery study guide unless an
   entry says src:"typical" (a common size the guide does not list). */

export const VITOLAS = [
  {id:"petit-corona",name:"Petit Corona",fam:"Parejo",len:4.5,rg:42,head:"round",time:"30–40 min",mins:35,note:"Short, classic, good for a quick smoke"},
  {id:"corona",name:"Corona",fam:"Parejo",len:5.5,rg:42,head:"round",time:"40–50 min",mins:45,note:"Traditional medium size"},
  {id:"panatela",name:"Panatela",fam:"Parejo",len:6,rg:38,head:"round",time:"30–45 min",mins:38,note:"Slim, elegant, can run hot"},
  {id:"lancero",name:"Lancero",fam:"Parejo",len:7.5,rg:38,head:"round",time:"45–60 min",mins:52,note:"Very thin; concentrated flavor"},
  {id:"robusto",name:"Robusto",fam:"Parejo",len:5,rg:50,head:"round",time:"45–60 min",mins:52,note:"Best seller; best default for a new smoker"},
  {id:"toro",name:"Toro",fam:"Parejo",len:6,rg:50,head:"round",time:"60–90 min",mins:75,note:"Robusto girth with more length"},
  {id:"churchill",name:"Churchill",fam:"Parejo",len:7,rg:47,head:"round",time:"75–100 min",mins:88,note:"Long and cool-burning"},
  {id:"gordo",name:"Gordo",fam:"Parejo",len:6,rg:60,head:"round",time:"90–120 min",mins:105,note:"Also called Gigante. Wide and mellow; for a long sit"},
  {id:"torpedo",name:"Torpedo",fam:"Figurado",len:6.125,rg:52,head:"torpedo",time:"60–90 min",mins:75,note:"Pointed head, focused draw"},
  {id:"pyramid",name:"Pyramid",fam:"Figurado",len:6.125,rg:52,head:"pyramid",time:"",mins:75,note:"Pointed tip, wider base",src:"typical"},
  {id:"belicoso",name:"Belicoso",fam:"Figurado",len:5,rg:52,head:"belicoso",time:"",mins:55,note:"Robusto length, rounded taper",src:"typical"},
  {id:"perfecto",name:"Perfecto",fam:"Figurado",len:5,rg:48,head:"perfecto",time:"",mins:50,note:"Tapered at both ends",src:"typical"}
];

export const HEADS = [
  {id:"round",name:"Round"},{id:"torpedo",name:"Torpedo"},{id:"belicoso",name:"Belicoso"},
  {id:"pyramid",name:"Pyramid"},{id:"perfecto",name:"Perfecto"}
];

export const WRAPPERS = [
  {id:"candela",name:"Candela",shade:"Light",hex:"#6d7740",rough:.74,grown:"A curing style, not a place",what:"Sun-cured and green",flavor:"Mild and grassy"},
  {id:"ct-shade",name:"Connecticut Shade",shade:"Light",hex:"#c49a68",rough:.62,grown:"Connecticut River Valley, USA",what:"Shade-grown in the Connecticut River Valley",flavor:"Light, creamy, silky; the classic mild wrapper"},
  {id:"ec-ct",name:"Ecuador Connecticut",shade:"Light",hex:"#b98b57",rough:.62,grown:"Ecuador",what:"Connecticut-seed leaf grown in Ecuador",flavor:"Similar to Connecticut Shade, often a bit richer"},
  {id:"cameroon",name:"Cameroon",shade:"Medium",hex:"#80532f",rough:.86,tooth:true,grown:"Cameroon, West Africa",what:"West African leaf",flavor:"Sweet, nutty, light spice; toothy texture"},
  {id:"sumatra",name:"Sumatra",shade:"Medium",hex:"#754b2b",rough:.7,grown:"Sumatra, Indonesia",what:"Leaf grown on Sumatra in Indonesia",flavor:"Medium-bodied, earthy, slightly sweet"},
  {id:"colorado",name:"Colorado",shade:"Medium",hex:"#8f5c36",rough:.66,grown:"A color shade, not a place",what:"Medium brown shades between Claro and Maduro",flavor:"Balanced and mellow"},
  {id:"habano",name:"Habano",shade:"Medium",hex:"#834c2e",rough:.64,grown:"Ecuador or Nicaragua (Cuban seed)",what:"Cuban-seed leaf, often grown in Ecuador",flavor:"Reddish-brown, spicy, earthy; medium to full"},
  {id:"criollo",name:"Criollo",shade:"Medium",hex:"#85552f",rough:.68,grown:"Several countries (Cuban-origin seed)",what:"Cuban-origin seed, grown in several countries",flavor:"Aromatic, lightly sweet, earthy"},
  {id:"corojo",name:"Corojo",shade:"Medium",hex:"#7a4528",rough:.66,grown:"Now grown outside Cuba (original Cuban variety)",what:"Original Cuban variety; now grown elsewhere",flavor:"Bold, peppery, leathery and woody finish"},
  {id:"rosado",name:"Rosado",shade:"Medium",hex:"#914b32",rough:.64,grown:"A color, not a place",what:"Reddish-brown color (“rosé”)",flavor:"Medium, spicy, slightly sweet"},
  {id:"mata-fina",name:"Brazilian Mata Fina",shade:"Dark",hex:"#4e301c",rough:.6,grown:"Brazil",what:"Grown in Brazil, often used as binder or maduro wrapper",flavor:"Sweet, earthy, with some tang"},
  {id:"san-andres",name:"Mexican San Andrés",shade:"Dark",hex:"#41291a",rough:.58,grown:"San Andrés valley, Mexico",what:"Dark leaf from the San Andrés valley",flavor:"Sweet, earthy, often maduro"},
  {id:"broadleaf",name:"Connecticut Broadleaf",shade:"Dark",hex:"#372313",rough:.5,grown:"Connecticut, USA (sun-grown)",what:"Sun-grown, thick leaf; used for Maduro",flavor:"Dark, oily, sweet and earthy"},
  {id:"maduro",name:"Maduro",shade:"Dark",hex:"#3c2515",rough:.52,grown:"A color and process, not a country",what:"Extra fermentation darkens the leaf",flavor:"Dark, rich, sweeter"},
  {id:"oscuro",name:"Oscuro",shade:"Dark",hex:"#23160c",rough:.5,grown:"A color, not a place",what:"The darkest, heaviest shade",flavor:"Coffee and dark chocolate notes"}
];

export const BINDERS = [
  {id:"broadleaf",name:"Connecticut Broadleaf",country:"USA",hex:"#4a2f1b"},
  {id:"nicaragua",name:"Nicaraguan",country:"Nicaragua",hex:"#84572f"},
  {id:"honduras",name:"Honduran",country:"Honduras",hex:"#76502c"},
  {id:"mexico",name:"Mexican",country:"Mexico",hex:"#644225"}
];

export const COUNTRIES = [
  {id:"Cuba",known:"The original; all Cuban cigars are made for Habanos S.A.",profile:"Complex, earthy, spicy; not legally sold in the US",band:["#7a1420","#f3e6c6"]},
  {id:"Dominican Republic",known:"The largest premium producer; Fuente, Davidoff, Diamond Crown",profile:"Smooth, balanced, cedar and cream; often mild to medium",band:["#1b2a52","#f3e6c6"]},
  {id:"Nicaragua",known:"Volcanic soil and bold tobacco; Padrón, Oliva, Drew Estate",profile:"Rich, peppery, full-bodied; the fastest-growing origin",band:["#0f3d33","#f5eeda"]},
  {id:"Honduras",known:"Cuban-seed tobacco in the Jamastrán and Danlí valleys; Camacho, Alec Bradley",profile:"Robust, spicy, often medium to full",band:["#1a1714","#f1e4c4"]}
];

export const TOP50 = [
["Arturo Fuente Hemingway Short Story","Dominican Republic","Medium"],["Arturo Fuente Don Carlos","Dominican Republic","Medium"],["Arturo Fuente OpusX","Dominican Republic","Full"],["Ashton VSG","Dominican Republic","Full"],["Davidoff Signature","Dominican Republic","Mild"],["Diamond Crown Maximus","Dominican Republic","Medium-Full"],["Diamond Crown Julius Caeser","Dominican Republic","Medium"],["E.P. Carrillo La Historia","Dominican Republic","Medium-Full"],["La Flor Dominicana Double Ligero","Dominican Republic","Full"],["Macanudo Café","Dominican Republic","Mild"],["Montecristo White","Dominican Republic","Mild"],["Romeo y Julieta 1875","Dominican Republic","Medium"],["Cohiba Red Dot","Dominican Republic","Medium"],["Partagás Serie D No. 4","Dominican Republic","Medium-Full"],
["Davidoff Nicaragua","Nicaragua","Medium-Full"],["Padrón 1964 Anniversary","Nicaragua","Medium-Full"],["Padrón 1926 Serie","Nicaragua","Medium-Full"],["Padrón Damaso","Nicaragua","Medium"],["Oliva Connecticut Reserve","Nicaragua","Mild"],["Oliva Serie V Melanio","Nicaragua","Medium-Full"],["Oliva Serie G","Nicaragua","Medium"],["Nub Connecticut","Nicaragua","Mild-Medium"],["My Father Le Bijou 1922","Nicaragua","Full"],["My Father Flor de las Antillas","Nicaragua","Medium-Full"],["Liga Privada No. 9","Nicaragua","Full"],["Liga Privada T52","Nicaragua","Full"],["Undercrown Maduro","Nicaragua","Medium-Full"],["Nica Rustica","Nicaragua","Medium-Full"],["Acid Kuba Kuba","Nicaragua","Mild-Medium"],["Herrera Estelí","Nicaragua","Medium-Full"],["Tatuaje Havana VI","Nicaragua","Medium-Full"],["Foundation The Tabernacle","Nicaragua","Medium-Full"],["Perdomo Reserve Champagne","Nicaragua","Mild-Medium"],["Perdomo 20th Anniversary","Nicaragua","Medium"],["Joya de Nicaragua Antaño 1970","Nicaragua","Full"],["AJ Fernandez New World","Nicaragua","Medium"],["CAO Flathead","Nicaragua","Full"],["Brick House","Nicaragua","Medium"],
["Camacho Triple Maduro","Honduras","Full"],["Camacho Corojo","Honduras","Full"],["Alec Bradley Prensado","Honduras","Medium-Full"],["Alec Bradley Black Market","Honduras","Full"],["Rocky Patel Vintage 1999","Honduras / Nicaragua","Medium"],["Punch Rothschild","Honduras","Medium"],
["Cohiba Siglo VI","Cuba","Medium-Full"],["Montecristo No. 2","Cuba","Medium-Full"],["Romeo y Julieta Churchill","Cuba","Medium"],["Bolívar Belicosos Finos","Cuba","Full"],["H. Upmann Magnum 50","Cuba","Medium"],["Trinidad Fundadores","Cuba","Medium"]
];

/* Leaf positions on the plant, bottom to top. */
export const PRIMINGS = [
  {id:"volado",name:"Volado",where:"Bottom leaves",hex:"#cda46e",text:"Mild, burns well; used for even combustion."},
  {id:"seco",name:"Seco",where:"Middle leaves",hex:"#9c6b3c",text:"Balanced flavor and aroma."},
  {id:"viso",name:"Viso",where:"Upper-middle leaves",hex:"#683d20",text:"Richer and stronger."},
  {id:"ligero",name:"Ligero",where:"Top leaves",hex:"#351d10",text:"The strongest and slowest to burn; adds power to a blend."}
];

export const PARTS = {
  head:{name:"Head",text:["The end you smoke from, closed by the cap. The shoulder is where the head starts to curve."]},
  cap:{name:"Cap",text:["A small round of wrapper leaf glued over the head to seal it. Many premium cigars use a triple cap.","Cut about 1/16 to 1/8 inch above the shoulder of the cap. Too deep and the wrapper unravels."]},
  band:{name:"Band",text:["The paper ring with the maker's mark. The band on this model shows the size and the country it was rolled in."]},
  wrapper:{name:"Wrapper",text:["The outer leaf: the biggest contributor to visible flavor and color.","It is wound on in a spiral from foot to head. Pull the cigar apart to watch it come off as one long strip."]},
  binder:{name:"Binder",text:["Holds the filler together and affects how the cigar burns.","Common binder tobaccos include Connecticut Broadleaf, Nicaraguan, Honduran, and Mexican."]},
  filler:{name:"Filler",text:["Inner tobacco leaves; drives most of the flavor. A blend of leaves from different priming positions, ages, and farms.","Premium cigars use long filler: whole leaves that run the cigar's length, folded accordion-style so air can flow."]},
  foot:{name:"Foot",text:["The end you light. Hold the foot an inch from the flame and rotate it to toast the edge evenly."]}
};

export const STAGES = [
  {at:0,name:"Whole cigar",hint:"Slide to take it apart"},
  {at:.22,name:"Band and cap off",hint:"The cap seals the head"},
  {at:.5,name:"Wrapper unwound",hint:"One long strip of leaf"},
  {at:.76,name:"Binder unwound",hint:"The leaf that holds the bunch"},
  {at:1,name:"Filler fanned out",hint:"Long filler, by leaf position"}
];

export const CUTS = [
  {id:"none",name:"Uncut",text:"The cap is still sealed. Nothing can draw through it yet."},
  {id:"straight",name:"Straight",text:"The default for most cigars. Take only the cap, about 1/16 to 1/8 inch above the shoulder."},
  {id:"v",name:"V-cut",text:"A wedge cut into the cap. Suits thicker cigars."},
  {id:"punch",name:"Punch",text:"A small round hole in the cap. Suits torpedoes, tapered heads, or a tight draw."}
];

export const THIRDS = [
  {name:"First third",text:"The introduction."},
  {name:"Second third",text:"The heart."},
  {name:"Final third",text:"The finish."}
];

export const SMOKE_FACTS = [
  "Take a puff every 30 to 60 seconds. Puffing faster makes it hot and bitter.",
  "Don't inhale; draw the smoke into your mouth and enjoy it.",
  "Let the ash grow and tap it off when it's about an inch long.",
  "A firm, light-gray ash that holds is often a sign of good construction.",
  "If it goes out, tap off the ash, clear it with a soft puff, and relight.",
  "Canoeing, where one side burns faster, comes from an uneven light or a drafty room. Touch up the long side with a flame."
];
