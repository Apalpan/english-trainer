// 5 escenarios de conversación guiada para el profesional hispanohablante.
// Datos tipados (mock estructurado): cada turno trae la línea del tutor, el
// objetivo comunicativo, ayuda, 2-3 respuestas modelo con keywords de cobertura
// y vocabulario objetivo. La dificultad crece dentro de cada escenario.

import type { Scenario } from './types';

export const SCENARIOS: Scenario[] = [
  {
    id: 'daily',
    title: 'Conocer a alguien',
    situationEs: 'Estás en un evento profesional y alguien se acerca a conversar. Preséntate, cuenta de ti y cierra con naturalidad.',
    level: 'A1',
    turns: [
      {
        tutorEn: "Hi there! I don't think we have met before. What's your name?",
        tutorEs: '¡Hola! Creo que no nos conocemos. ¿Cómo te llamas?',
        objectiveEs: 'Saludar y decir tu nombre',
        hintEs: "Empieza con 'Hello, my name is…' y cierra con 'nice to meet you'.",
        expected: [
          { text: 'Hello, my name is Alejandro, nice to meet you.', keywords: ['name', 'nice', 'meet'] },
          { text: 'Hi, I am Alejandro, nice to meet you too.', keywords: ['nice', 'meet'] },
        ],
        targetVocab: ['name', 'nice', 'meet'],
      },
      {
        tutorEn: 'Nice to meet you too! So, where are you from?',
        tutorEs: '¡Un gusto también! ¿De dónde eres?',
        objectiveEs: 'Decir tu país y tu ciudad',
        hintEs: "Usa 'I am from…' con tu país, y agrega tu ciudad con 'I live in…'.",
        expected: [
          { text: 'I am from Peru, I live in Lima.', keywords: ['from', 'peru', 'lima'] },
          { text: 'I come from Lima, the capital of Peru.', keywords: ['from', 'lima', 'peru'] },
        ],
        targetVocab: ['from', 'live', 'capital'],
      },
      {
        tutorEn: 'Peru, that is wonderful! And what do you do for work?',
        tutorEs: '¡Perú, qué maravilla! ¿Y a qué te dedicas?',
        objectiveEs: 'Decir tu profesión o tu trabajo',
        hintEs: "Di 'I am a…' con tu profesión, o 'I work in…' con tu industria.",
        expected: [
          { text: 'I am an engineer, I work in construction.', keywords: ['work', 'construction'] },
          { text: 'I work in construction, I have my own company.', keywords: ['work', 'company'] },
          { text: 'I am the manager of a construction company.', keywords: ['manager', 'company'] },
        ],
        targetVocab: ['work', 'company', 'construction'],
      },
      {
        tutorEn: 'That sounds like a big job! Do you have family here with you?',
        tutorEs: '¡Suena a un gran trabajo! ¿Tienes familia aquí contigo?',
        objectiveEs: 'Hablar de tu familia',
        hintEs: "Responde 'Yes, I have…' o 'No, my family is…' y da un detalle.",
        expected: [
          { text: 'Yes, I have a wife and two kids.', keywords: ['wife', 'kids'] },
          { text: 'No, my family is back home in Peru.', keywords: ['family', 'home'] },
        ],
        targetVocab: ['family', 'wife', 'kids'],
      },
      {
        tutorEn: 'Lovely! And what do you like to do in your free time?',
        tutorEs: '¡Qué lindo! ¿Y qué te gusta hacer en tu tiempo libre?',
        objectiveEs: 'Contar dos actividades que disfrutas',
        hintEs: "Usa 'I like to…' y une dos actividades con 'and'.",
        expected: [
          { text: 'I like to play soccer and spend time with my family.', keywords: ['like', 'play', 'family'] },
          { text: 'In my free time I like to read and watch movies.', keywords: ['free', 'time', 'like'] },
        ],
        targetVocab: ['free', 'time', 'play'],
      },
      {
        tutorEn: 'It was great talking with you! Can we exchange contact information?',
        tutorEs: '¡Fue un gusto conversar contigo! ¿Intercambiamos contactos?',
        objectiveEs: 'Aceptar y cerrar la conversación',
        hintEs: "Acepta con 'Sure' u 'Of course' y ofrece tu tarjeta o correo. Cierra con 'let's keep in touch'.",
        expected: [
          { text: 'Sure, here is my card, let us keep in touch.', keywords: ['sure', 'card', 'touch'] },
          { text: 'Of course, you can write to my email any time.', keywords: ['course', 'email'] },
        ],
        targetVocab: ['card', 'touch', 'email'],
      },
    ],
  },
  {
    id: 'travel',
    title: 'Hotel en viaje de trabajo',
    situationEs: 'Llegas de noche a un hotel en Estados Unidos por un viaje de trabajo. Haz el check-in, resuelve un problema con la habitación y organiza tu salida.',
    level: 'A2',
    turns: [
      {
        tutorEn: 'Good evening, welcome to the Grand Hotel. How can I help you?',
        tutorEs: 'Buenas noches, bienvenido al Grand Hotel. ¿En qué puedo ayudarle?',
        objectiveEs: 'Hacer el check-in con tu reserva',
        hintEs: "Di 'I have a reservation under the name…' o 'I would like to check in'.",
        expected: [
          { text: 'Good evening, I have a reservation under the name Palpan.', keywords: ['reservation', 'name'] },
          { text: 'Hello, I would like to check in, I booked a room online.', keywords: ['check', 'room'] },
        ],
        targetVocab: ['reservation', 'check', 'room'],
      },
      {
        tutorEn: 'Perfect, I found your booking. Could I see your passport, please?',
        tutorEs: 'Perfecto, encontré su reserva. ¿Me permite su pasaporte, por favor?',
        objectiveEs: 'Entregar tu documento con cortesía',
        hintEs: "Responde con 'Sure, here is my passport' o 'Of course, here you go'.",
        expected: [
          { text: 'Sure, here is my passport.', keywords: ['here', 'passport'] },
          { text: 'Of course, one moment please, here you go.', keywords: ['course', 'here'] },
        ],
        targetVocab: ['passport', 'here', 'moment'],
      },
      {
        tutorEn: 'Thank you. You are in room five oh seven. Is there anything else you need?',
        tutorEs: 'Gracias. Su habitación es la 507. ¿Necesita algo más?',
        objectiveEs: 'Preguntar por un servicio del hotel',
        hintEs: "Pregunta por el desayuno con 'What time is breakfast?' o por el wifi.",
        expected: [
          { text: 'Yes, what time is breakfast served?', keywords: ['time', 'breakfast'] },
          { text: 'Yes, is the wifi included in the room?', keywords: ['wifi', 'included'] },
        ],
        targetVocab: ['breakfast', 'wifi', 'included'],
      },
      {
        tutorEn: 'Front desk, good evening. How can I help you?',
        tutorEs: 'Recepción, buenas noches. ¿En qué puedo ayudarle?',
        objectiveEs: 'Reportar que el aire acondicionado no funciona',
        hintEs: "Explica el problema: 'The air conditioning in my room is not working'.",
        expected: [
          { text: 'Hello, the air conditioning in my room is not working.', keywords: ['air', 'room', 'working'] },
          { text: 'Hi, I have a problem, the air conditioning is broken.', keywords: ['problem', 'air', 'broken'] },
        ],
        targetVocab: ['air', 'conditioning', 'broken'],
      },
      {
        tutorEn: 'I am so sorry about that. We can send a technician, or change your room. What do you prefer?',
        tutorEs: 'Lo siento mucho. Podemos enviar un técnico o cambiarle de habitación. ¿Qué prefiere?',
        objectiveEs: 'Elegir una opción y pedirla con claridad',
        hintEs: "Usa 'I prefer to…' con la opción que elijas.",
        expected: [
          { text: 'I prefer to change my room, please.', keywords: ['prefer', 'change', 'room'] },
          { text: 'Please send the technician, I will wait here.', keywords: ['send', 'technician', 'wait'] },
        ],
        targetVocab: ['prefer', 'change', 'technician'],
      },
      {
        tutorEn: 'Done! One last thing, you check out tomorrow. How would you like to pay?',
        tutorEs: '¡Listo! Una última cosa: mañana hace el check-out. ¿Cómo desea pagar?',
        objectiveEs: 'Decir tu forma de pago',
        hintEs: "Di 'I will pay with my credit card' o pregunta si puedes pagar 'in cash'.",
        expected: [
          { text: 'I will pay with my credit card, thank you.', keywords: ['pay', 'credit', 'card'] },
          { text: 'Can I pay in cash at the front desk?', keywords: ['pay', 'cash'] },
        ],
        targetVocab: ['pay', 'credit', 'cash'],
      },
    ],
  },
  {
    id: 'meeting',
    title: 'Reunión de obra',
    situationEs: 'Un cliente extranjero visita tu proyecto de construcción. Reporta el avance, explica un retraso con honestidad y acuerda los siguientes pasos.',
    level: 'A2',
    turns: [
      {
        tutorEn: 'Good morning! Thanks for receiving me at the site. How is the project going?',
        tutorEs: '¡Buenos días! Gracias por recibirme en la obra. ¿Cómo va el proyecto?',
        objectiveEs: 'Dar un resumen positivo del avance',
        hintEs: "Responde con 'The project is going well' y menciona el cronograma: 'we are on schedule'.",
        expected: [
          { text: 'Good morning! The project is going well, we are on schedule.', keywords: ['project', 'schedule'] },
          { text: 'The project is moving forward, the team is working hard.', keywords: ['project', 'team'] },
        ],
        targetVocab: ['project', 'schedule', 'team'],
      },
      {
        tutorEn: 'Great to hear. What is the team working on this week?',
        tutorEs: 'Qué bueno. ¿En qué está trabajando el equipo esta semana?',
        objectiveEs: 'Describir el trabajo actual de la obra',
        hintEs: "Usa presente continuo: 'This week we are pouring the concrete…'.",
        expected: [
          { text: 'This week we are pouring the concrete for the second floor.', keywords: ['week', 'concrete', 'floor'] },
          { text: 'The team is finishing the structure of the building this week.', keywords: ['team', 'structure', 'week'] },
        ],
        targetVocab: ['concrete', 'structure', 'floor'],
      },
      {
        tutorEn: 'I see. I heard there was a problem last week. What happened exactly?',
        tutorEs: 'Ya veo. Supe que hubo un problema la semana pasada. ¿Qué pasó exactamente?',
        objectiveEs: 'Explicar el retraso con honestidad',
        hintEs: "Usa pasado: 'We had a delay because of…' y di la causa.",
        expected: [
          { text: 'Yes, we had a delay because of the heavy rain.', keywords: ['delay', 'rain'] },
          { text: 'We had a small delay with the steel delivery.', keywords: ['delay', 'delivery'] },
        ],
        targetVocab: ['delay', 'rain', 'delivery'],
      },
      {
        tutorEn: 'That is not good news. How will this delay affect the schedule?',
        tutorEs: 'Esa no es buena noticia. ¿Cómo afectará este retraso al cronograma?',
        objectiveEs: 'Proponer cómo recuperar el tiempo',
        hintEs: "Tranquiliza con un plan: 'It is only three days, we can recover the time'.",
        expected: [
          { text: 'The delay is only three days, we can recover the time.', keywords: ['days', 'recover', 'time'] },
          { text: 'It will not affect the final date, we will work extra hours.', keywords: ['affect', 'date', 'extra'] },
        ],
        targetVocab: ['recover', 'affect', 'extra'],
      },
      {
        tutorEn: 'Okay, that sounds reasonable. And what about the budget? Are we still on track?',
        tutorEs: 'Bien, suena razonable. ¿Y el presupuesto? ¿Seguimos en línea?',
        objectiveEs: 'Reportar el estado del presupuesto',
        hintEs: "Responde sobre el presupuesto: 'The budget is under control' y ofrece un reporte.",
        expected: [
          { text: 'Yes, the budget is under control, there are no extra costs.', keywords: ['budget', 'control', 'costs'] },
          { text: 'We are on budget, I will send you the report tomorrow.', keywords: ['budget', 'report', 'tomorrow'] },
        ],
        targetVocab: ['budget', 'costs', 'report'],
      },
      {
        tutorEn: 'Excellent work, really. When can we have our next meeting?',
        tutorEs: 'Excelente trabajo, de verdad. ¿Cuándo tenemos la próxima reunión?',
        objectiveEs: 'Proponer fecha y lugar del siguiente encuentro',
        hintEs: "Propón algo concreto: 'We can meet next Friday at the site'.",
        expected: [
          { text: 'We can meet next Friday here at the site.', keywords: ['meet', 'friday', 'site'] },
          { text: 'How about next week, same time and same place?', keywords: ['next', 'week', 'time'] },
        ],
        targetVocab: ['meet', 'friday', 'next'],
      },
    ],
  },
  {
    id: 'interview',
    title: 'Entrevista de trabajo',
    situationEs: 'Entrevista en inglés para un rol senior. Preséntate con seguridad, demuestra tu experiencia con ejemplos y haz preguntas inteligentes.',
    level: 'B1',
    turns: [
      {
        tutorEn: 'Thanks for coming in today. To start, could you tell me a little about yourself?',
        tutorEs: 'Gracias por venir hoy. Para empezar, ¿me cuentas un poco de ti?',
        objectiveEs: 'Presentarte profesionalmente en dos frases',
        hintEs: "Profesión + experiencia: 'I am a… with ten years of experience in…'.",
        expected: [
          { text: 'I am a civil engineer with ten years of experience in construction.', keywords: ['engineer', 'years', 'experience'] },
          { text: 'I lead construction projects and I love applying technology to my work.', keywords: ['projects', 'technology', 'work'] },
        ],
        targetVocab: ['experience', 'engineer', 'projects'],
      },
      {
        tutorEn: 'Interesting profile. What would you say is your greatest strength?',
        tutorEs: 'Perfil interesante. ¿Cuál dirías que es tu mayor fortaleza?',
        objectiveEs: 'Nombrar una fortaleza con un porqué',
        hintEs: "Usa 'My greatest strength is…' con un gerundio: 'leading teams'.",
        expected: [
          { text: 'My greatest strength is leading teams under pressure.', keywords: ['strength', 'leading', 'teams'] },
          { text: 'I am very organized and I never miss a deadline.', keywords: ['organized', 'deadline'] },
        ],
        targetVocab: ['strength', 'leading', 'organized'],
      },
      {
        tutorEn: 'Can you give me a concrete example of a difficult problem you solved?',
        tutorEs: '¿Me das un ejemplo concreto de un problema difícil que resolviste?',
        objectiveEs: 'Contar un logro real en pasado',
        hintEs: "Estructura problema → acción → resultado: 'We had…, so I…, and we recovered…'.",
        expected: [
          { text: 'We had a big delay on site, so I reorganized the team and we recovered two weeks.', keywords: ['delay', 'team', 'recovered'] },
          { text: 'A client wanted changes at the last minute, and I negotiated a new schedule.', keywords: ['client', 'changes', 'schedule'] },
        ],
        targetVocab: ['recovered', 'reorganized', 'negotiated'],
      },
      {
        tutorEn: 'Impressive. And why do you want to work with our company?',
        tutorEs: 'Impresionante. ¿Y por qué quieres trabajar con nuestra empresa?',
        objectiveEs: 'Conectar tu motivación con la empresa',
        hintEs: "Une tu interés con lo que hace la empresa: 'Because your company…, and that is my passion'.",
        expected: [
          { text: 'Because your company works with new technology, and that is my passion.', keywords: ['company', 'technology', 'passion'] },
          { text: 'I want to grow professionally, and your projects are the best in the region.', keywords: ['grow', 'projects', 'best'] },
        ],
        targetVocab: ['company', 'grow', 'passion'],
      },
      {
        tutorEn: 'Good answer. Where do you see yourself in five years?',
        tutorEs: 'Buena respuesta. ¿Dónde te ves en cinco años?',
        objectiveEs: 'Proyectar tu futuro con ambición concreta',
        hintEs: "Usa futuro: 'In five years, I see myself leading…'.",
        expected: [
          { text: 'In five years, I see myself leading bigger projects in this company.', keywords: ['years', 'leading', 'projects'] },
          { text: 'I want to be a project director and build my own team.', keywords: ['director', 'team'] },
        ],
        targetVocab: ['years', 'leading', 'director'],
      },
      {
        tutorEn: 'Those were great answers. Do you have any questions for me?',
        tutorEs: 'Excelentes respuestas. ¿Tienes alguna pregunta para mí?',
        objectiveEs: 'Hacer una pregunta inteligente al entrevistador',
        hintEs: "Pregunta por el día a día o los siguientes pasos: 'What does a normal day look like…?'.",
        expected: [
          { text: 'Yes, what does a normal day look like in this position?', keywords: ['day', 'position'] },
          { text: 'When can I expect to hear back about the next steps?', keywords: ['expect', 'next', 'steps'] },
        ],
        targetVocab: ['position', 'expect', 'steps'],
      },
    ],
  },
  {
    id: 'presentation',
    title: 'Pitch a inversionistas',
    situationEs: 'Presentas tu empresa de construcción con inteligencia artificial ante inversionistas. Abre fuerte, muestra cifras y defiende tu ventaja.',
    level: 'B1',
    turns: [
      {
        tutorEn: 'Welcome! The investors are ready for you. Please, open your presentation.',
        tutorEs: '¡Bienvenido! Los inversionistas están listos. Por favor, abre tu presentación.',
        objectiveEs: 'Abrir la presentación con energía',
        hintEs: "Agradece y presenta el tema: 'Thank you for the opportunity to present my company'.",
        expected: [
          { text: 'Good morning everyone, thank you for the opportunity to present my company.', keywords: ['thank', 'opportunity', 'company'] },
          { text: 'Hello everyone, today I want to show you the future of construction.', keywords: ['show', 'future', 'construction'] },
        ],
        targetVocab: ['opportunity', 'present', 'future'],
      },
      {
        tutorEn: 'Thank you. So tell us, what exactly does your company do?',
        tutorEs: 'Gracias. Cuéntanos, ¿qué hace exactamente tu empresa?',
        objectiveEs: 'Explicar tu empresa en una frase potente',
        hintEs: "Fórmula: 'We combine X with Y to…': construcción + inteligencia artificial.",
        expected: [
          { text: 'We combine construction with artificial intelligence to build faster and safer.', keywords: ['construction', 'intelligence', 'faster'] },
          { text: 'My company uses technology to manage construction projects better.', keywords: ['technology', 'construction', 'projects'] },
        ],
        targetVocab: ['combine', 'intelligence', 'safer'],
      },
      {
        tutorEn: 'Interesting. And what problem are you solving for the industry?',
        tutorEs: 'Interesante. ¿Y qué problema le resuelves a la industria?',
        objectiveEs: 'Nombrar el dolor del mercado con claridad',
        hintEs: "El dolor: 'Construction projects lose money because of delays and errors'.",
        expected: [
          { text: 'Construction projects lose money because of delays and errors.', keywords: ['projects', 'money', 'delays'] },
          { text: 'The industry wastes time and money with very old processes.', keywords: ['industry', 'time', 'money'] },
        ],
        targetVocab: ['money', 'delays', 'errors'],
      },
      {
        tutorEn: 'Okay, but do you have numbers? What traction do you have today?',
        tutorEs: 'Bien, ¿pero tienes números? ¿Qué tracción tienes hoy?',
        objectiveEs: 'Dar cifras concretas de tracción',
        hintEs: "Números simples y fuertes: 'We have twenty clients and our revenue grows every month'.",
        expected: [
          { text: 'We have twenty clients and our revenue grows every month.', keywords: ['clients', 'revenue', 'month'] },
          { text: 'Last year we doubled our sales and opened two new markets.', keywords: ['doubled', 'sales', 'markets'] },
        ],
        targetVocab: ['clients', 'revenue', 'sales'],
      },
      {
        tutorEn: 'Those are good numbers. So what are you asking from us today?',
        tutorEs: 'Buenos números. ¿Y qué nos estás pidiendo hoy?',
        objectiveEs: 'Pedir la inversión con monto y destino',
        hintEs: "El ask: 'We are looking for… to expand…'. Di el monto sin miedo.",
        expected: [
          { text: 'We are looking for one million dollars to expand the platform.', keywords: ['million', 'dollars', 'expand'] },
          { text: 'We need investment to grow the team and reach more cities.', keywords: ['investment', 'grow', 'team'] },
        ],
        targetVocab: ['investment', 'expand', 'million'],
      },
      {
        tutorEn: 'One hard question before we finish. What happens if a big company copies your idea?',
        tutorEs: 'Una pregunta difícil antes de terminar. ¿Qué pasa si una empresa grande copia tu idea?',
        objectiveEs: 'Defender tu ventaja competitiva',
        hintEs: "Tu foso: 'Our advantage is the data and the experience, that is hard to copy'.",
        expected: [
          { text: 'Our advantage is the data and the experience, that is hard to copy.', keywords: ['advantage', 'data', 'copy'] },
          { text: 'We move faster than big companies, and our clients trust us.', keywords: ['faster', 'clients', 'trust'] },
        ],
        targetVocab: ['advantage', 'data', 'trust'],
      },
    ],
  },
];

export const getScenario = (id: string): Scenario | undefined => SCENARIOS.find((scenario) => scenario.id === id);
