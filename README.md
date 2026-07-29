# Trainer English — AECODE

Entrenador de inglés conversacional para adultos profesionales hispanohablantes.
**2.0**: producto conversation-first con identidad AECODE (navy + violeta/índigo,
verde solo para progreso confirmado, Manrope) sobre el motor arcade heredado de
Trainer Math 3.0.

## El loop principal (2.0)

`nivel actual → elegir situación → conversar con el tutor → feedback por respuesta → reintentar → progreso por habilidad`

- **Home conversacional**: nivel estimado (A1/A2/B1), objetivo semanal, skill activa
  (la más débil), siguiente práctica recomendada y CTA único "Iniciar conversación".
- **5 escenarios guiados** (`src/conversation/scenarios.ts`): conocer a alguien (A1),
  hotel en viaje (A2), reunión de obra AEC (A2), entrevista (B1), pitch a inversionistas (B1).
  6 turnos cada uno, con respuestas modelo, keywords de cobertura y vocabulario objetivo.
- **Sesión con tutor**: TTS habla, tú respondes por micrófono (ASR) o escribiendo
  (fallback accesible). Estados explícitos: permiso de mic, escuchando, grabando con
  transcripción parcial, sin voz, procesando, feedback, reintento, pausa, errores de red/audio.
- **Feedback por respuesta** (`src/conversation/evaluator.ts`): 5 señales honestas —
  claridad (cobertura de keywords), pronunciación (alineamiento de voz), gramática
  (16 reglas de errores clásicos ES→EN), vocabulario objetivo y fluidez (wpm). Frase
  original vs versión modelo con audio, explicación breve, reintento.
- **Resumen**: habilidades practicadas, mejora vs tu promedio anterior, errores
  recurrentes y próxima práctica. "Progreso guardado" en verde solo al persistir.
- **Entrenamiento dirigido** (capa secundaria): los 6 drills de la 1.x siguen intactos.

**Puntos de conexión futuros** (marcados en código): evaluación LLM en
`evaluator.ts` (mismo shape `TurnFeedback`), sincronización backend en `progress.ts`
(clave `trainerenglish-v1:conversation`).

## Correr

```bash
npm install
npm run dev        # http://localhost:5175
npm run build      # typecheck + dist/
npm run sanity     # invariantes del motor (correr tras tocar motor o dataset)
npm run qa         # screenshots Edge headless (necesita npm run preview corriendo)
npm run dataset    # re-fusiona data/raw/*.json → src/data/*.json
```

**Voz**: TTS funciona en cualquier navegador (en Edge suenan las voces Natural).
**Micrófono (ASR)**: solo Chrome/Edge con internet. Sin ASR, Speaking Lab degrada a
modo eco (autoevaluación) y Pares Mínimos a solo-oído. Nunca rompe.

## Los 6 entrenadores

| Modo | Qué entrena | Mecánica clave |
|---|---|---|
| Arena de Vocabulario | Reconocimiento y producción EN↔ES | MCQ con distractores semánticos y de forma; fallar re-encola a +3 y muestra la frase de ejemplo |
| Speaking Lab | Inteligibilidad hablada | Shadowing: modelo TTS a 0.75-1×, mic, score palabra a palabra vs TODAS las alternativas del ASR |
| Pares Mínimos | Los fonemas que el español no tiene | 35 pares por familia de interferencia (ɪ/iː, æ/ʌ, b/v, θ/s…): oído 2AFC → boca con detección de la gemela |
| Listening | Decodificación auditiva | Palabra oída (distractores por sonido) y cloze auditivo de frases |
| Flash Cards | Memoria a largo plazo | Leitner 6 cajas (0, 1, 3, 7, 21, 60 días), autoevaluación J/K, TTS automático |
| Blitz | Fluidez de acceso léxico | 60/120/180s contrarreloj, cola infinita |

## Base pedagógica (research 2026-07, fuentes en el workflow)

- **Spaced repetition entre días** (Cepeda 2006/2008, Kim & Webb 2022): cajas 1-3-7-21-60.
- **Todo es retrieval** (Karpicke & Roediger 2008, Science): cero pantallas de estudio pasivo.
- **Production effect** (MacLeod 2010): decir en voz alta multiplica retención → Speaking Lab y TTS en todo.
- **85% rule** (Wilson 2019, Nat. Comms): el ELO adapta la dificultad hacia ~85% de acierto.
- **Interleaving híbrido** (Hwang 2025): nuevas en bloque corto, mezcla temática después; tope de 8 nuevas/sesión.
- **HVPT / percepción antes que producción**: pares mínimos primero al oído con voz variable, luego a la boca.
- **Anti-Duolingo**: combo baja UN tier al fallar (no a cero), bonus de velocidad capado, sin ansiedad de racha.
- **ASR como juez de inteligibilidad léxica, no de fonemas**: normalización (contracciones, números, homófonos) + alineamiento Needleman-Wunsch contra las 4 alternativas del motor; score = "un motor entrenado en inglés nativo te entendió".

## Dataset

877 palabras (311 A1 · 316 A2 · 224 B1 · 26 B2) en 9 temas NGSL/Oxford-3000, con IPA
GenAm, español latino (Perú) y frase de ejemplo hablable. +130 frases de shadowing con
reto fonético etiquetado. +35 pares mínimos con explicación articulatoria.
Fuente: `data/raw/*.json` → `npm run dataset` → `src/data/*.json`.

## Decisiones que no revertir

- Marca AECODE verificada (vault `Deck-Maestro-AECODE-Startup/brand/DESIGN.md`): navy
  `#0E1121`, acción `#4A3AC1` + gradiente `#4465EE→#6D12E3`, lavanda `#A6A7FF` para foco,
  **verde `#17B14E` SOLO progreso confirmado**. Manrope display+UI. Nada de teal ni naranja.
- `choices` de Arena/Blitz memoizados SOLO por `index` (la reinserción por fallo muta la cola).
- Evaluador conversacional: keywords de claridad son palabras sueltas en minúsculas; todo
  `targetVocab` debe aparecer en alguna respuesta modelo (el sanity lo verifica).
- En el home, la columna de texto del héroe lleva `min-w-[13rem]`: sin él, `flex-1` la
  aplasta a una palabra por línea en 375px.
- El ELO es la única métrica de habilidad; XP es feedback y no gatea nada.
- `choices` de la Arena se memoiza SOLO por `index`: la reinserción por fallo muta `queue`
  en pleno feedback y un recompute rebarajaría las opciones mostradas.
- Contracciones: el regex es `/n't\b/` sin `\b` inicial (dentro de "don't" no hay frontera o-n).
- El fallo en SRS regresa a caja 0 y el costo es re-aprender, nunca perder puntos.
- Claves localStorage versionadas `trainerenglish-v1:*`.

## Roadmap v1.1 (del red-team Grok, 2026-07-28)

1. **Modo Misión (producción libre)**: prompt situacional (obra, reunión, pitch) → hablar
   30-60s → rúbrica; la producción debe pesar más que el reconocimiento.
2. **Más frases por escenario**: subir de 130 a 400+ chunks profesionales ("change order",
   "as-built", "let's align") anclando cada palabra clave a una frase con audio.
3. **Racha flexible**: meta semanal 5/7 con "día de obra" que pausa sin resetear.
4. **Proficiency separado del arcade**: rango cosmético vs competencia (solo producción +
   listening sin opciones); Blitz no debería subir proficiency.
5. **Score fonético honesto**: complementar el ASR con comparación acústica local
   (Whisper/DTW) cuando haya hardware.
