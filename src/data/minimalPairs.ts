// Syllabus de pronunciación para hispanohablantes: 35 pares mínimos ordenados por
// familia de interferencia (el orden ES el plan de estudio, de mayor a menor carga
// funcional). Fuente: research fonético L1-español (contrastes que el español colapsa).

export interface MinimalPair {
  a: string;
  b: string;
  /** familia fonética, ej: "ɪ vs iː" */
  contrast: string;
  /** por qué confunde al hispanohablante + tip articulatorio */
  why: string;
}

export const MINIMAL_PAIRS: MinimalPair[] = [
  { a: 'ship', b: 'sheep', contrast: 'ɪ vs iː', why: 'El español solo tiene una /i/. La corta /ɪ/ es relajada (boca floja); la larga /iː/ es tensa y sonríe.' },
  { a: 'live', b: 'leave', contrast: 'ɪ vs iː', why: 'Verbos de altísima frecuencia: "I live tomorrow" no existe. Corta = vivir, larga = irse.' },
  { a: 'fill', b: 'feel', contrast: 'ɪ vs iː', why: 'Con L final oscura: llenar (corta) vs sentir (larga).' },
  { a: 'it', b: 'eat', contrast: 'ɪ vs iː', why: 'Monosílabos gramaticales: el hispanohablante pronuncia ambos [it].' },
  { a: 'chip', b: 'cheap', contrast: 'ɪ vs iː', why: 'Tras africada: papita (corta) vs barato (larga).' },
  { a: 'hit', b: 'heat', contrast: 'ɪ vs iː', why: 'Además obliga a producir la /h/ aspirada real, no muda ni como jota.' },
  { a: 'sin', b: 'seen', contrast: 'ɪ vs iː', why: '"Sin" suena idéntico a la preposición española: eso ancla el error.' },
  { a: 'full', b: 'fool', contrast: 'ʊ vs uː', why: 'Misma lógica corta/larga pero con /u/: lleno (corta y floja) vs tonto (larga).' },
  { a: 'pull', b: 'pool', contrast: 'ʊ vs uː', why: 'El hispanohablante fusiona ambos en [pul]: jalar vs piscina.' },
  { a: 'cat', b: 'cut', contrast: 'æ vs ʌ', why: 'Ambas suenan a "a" española. /æ/ abre y sonríe; /ʌ/ es central y corta.' },
  { a: 'cap', b: 'cup', contrast: 'æ vs ʌ', why: 'Gorra vs taza: vocal + consonante final que tiende a perderse.' },
  { a: 'bag', b: 'bug', contrast: 'æ vs ʌ', why: 'Bolsa vs bicho, con /g/ final sonora que el hispanohablante ensordece.' },
  { a: 'bad', b: 'bed', contrast: 'æ vs e', why: '"I feel bed" es el error clásico. /æ/ abre mucho más la boca que la /e/ española.' },
  { a: 'man', b: 'men', contrast: 'æ vs e', why: 'Singular vs plural: el error es gramatical además de fonético.' },
  { a: 'bat', b: 'vat', contrast: 'b vs v', why: 'En español /b/ y /v/ son el mismo sonido. La /v/ inglesa muerde el labio inferior.' },
  { a: 'berry', b: 'very', contrast: 'b vs v', why: 'Posición intervocálica, donde el español produce [β] para ambas.' },
  { a: 'boat', b: 'vote', contrast: 'b vs v', why: 'Bote vs votar, con diptongo /oʊ/ que el hispanohablante convierte en /o/.' },
  { a: 'yet', b: 'jet', contrast: 'j vs dʒ', why: 'El español alterna "y" entre ambos sonidos; en inglés cambian el significado.' },
  { a: 'use', b: 'juice', contrast: 'j vs dʒ', why: 'Usar vs jugo, palabras de altísima frecuencia.' },
  { a: 'share', b: 'chair', contrast: 'ʃ vs tʃ', why: 'El español latino no tiene /ʃ/ (sh): todo se convierte en "ch". Compartir vs silla.' },
  { a: 'wash', b: 'watch', contrast: 'ʃ vs tʃ', why: 'En posición final, donde la fricativa es doblemente difícil: lavar vs mirar.' },
  { a: 'think', b: 'sink', contrast: 'θ vs s', why: 'Con seseo latino /θ/ no existe: "I sink" = me hundo. La lengua toca los dientes.' },
  { a: 'mouth', b: 'mouse', contrast: 'θ vs s', why: 'Boca vs ratón: contraste léxico frecuente en final de palabra.' },
  { a: 'three', b: 'tree', contrast: 'θr vs tr', why: 'En cluster se sustituye /θ/ por /t/: tres vs árbol — error de números.' },
  { a: 'they', b: 'day', contrast: 'ð vs d', why: 'Afecta a las palabras más frecuentes del inglés: the, this, they.' },
  { a: 'price', b: 'prize', contrast: 's vs z', why: 'El español ensordece toda S final. La /z/ sonora vibra: precio vs premio.' },
  { a: 'ice', b: 'eyes', contrast: 's vs z', why: 'Separa singular de plural: el ensordecimiento borra gramática.' },
  { a: 'bus', b: 'buzz', contrast: 's vs z', why: 'Sonoridad final tras /ʌ/: combina dos dificultades.' },
  { a: 'cart', b: 'card', contrast: 't vs d final', why: 'El español no distingue sonoridad al final: carrito vs tarjeta.' },
  { a: 'back', b: 'bag', contrast: 'k vs g final', why: 'Misma neutralización, con tendencia a comerse la consonante final.' },
  { a: 'steam', b: 'esteem', contrast: 'epéntesis', why: 'El español prohíbe s+consonante inicial: decir "esteam" convierte vapor en autoestima.' },
  { a: 'state', b: 'estate', contrast: 'epéntesis', why: '"Estate" es literalmente lo que produce el hispanohablante al decir "state".' },
  { a: 'air', b: 'hair', contrast: 'h muda vs aspirada', why: 'La h española es muda: aire vs cabello desaparecen o suenan a jota.' },
  { a: 'thin', b: 'thing', contrast: 'n vs ŋ', why: 'La nasal velar final no existe como contraste en español: delgado vs cosa.' },
  { a: 'work', b: 'walk', contrast: 'ɜːr vs ɔːk', why: 'La vocal central con R no existe en español: "I walk at Google" es el clásico. Trabajar vs caminar.' },
];
