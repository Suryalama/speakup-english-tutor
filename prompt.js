// Builds the tutor's instructions and the Live API setup message.

export const VOICES = [
  ['Puck', 'Puck (male, upbeat)'],
  ['Charon', 'Charon (male, calm)'],
  ['Orus', 'Orus (male, firm)'],
  ['Fenrir', 'Fenrir (male, lively)'],
  ['Kore', 'Kore (female, clear)'],
  ['Aoede', 'Aoede (female, relaxed)'],
  ['Leda', 'Leda (female, young)'],
  ['Zephyr', 'Zephyr (female, bright)'],
];

// Preferred Live models, newest first. The app also asks Google which models
// this key can use and puts the best match first.
export const MODEL_PREFERENCE = [
  'gemini-4-live',
  'gemini-3.8-live',
  'gemini-3.1-flash-live-preview',
  'gemini-2.5-flash-native-audio-preview-12-2025',
];

export function rankLiveModels(available) {
  // available: names like "models/gemini-4-live" that support bidiGenerateContent.
  // Newest version first; within a version, our preferred list first.
  const names = [...new Set(available.map((n) => n.replace(/^models\//, '')))]
    .filter((n) => !/translate|transcribe|tts/.test(n));
  const version = (n) => { const v = n.match(/gemini-(\d+(?:\.\d+)?)/); return v ? parseFloat(v[1]) : 0; };
  const pref = (n) => { const i = MODEL_PREFERENCE.indexOf(n); return i < 0 ? 99 : i; };
  const penalty = (n) => (/thinking/.test(n) ? 0.5 : 0) + (/exp/.test(n) ? 0.1 : 0);
  names.sort((a, b) => (version(b) - penalty(b)) - (version(a) - penalty(a)) || pref(a) - pref(b));
  for (const m of MODEL_PREFERENCE) if (!names.includes(m)) names.push(m);
  return names;
}

const LEVEL_TEXT = {
  beginner: 'a beginner (about CEFR A2). Use short sentences and everyday words. Speak a little slower than normal, but keep a natural native rhythm.',
  intermediate: 'an intermediate learner (about CEFR B1). Use natural everyday English with some new phrases.',
  advanced: 'an upper-intermediate learner (about CEFR B2). Speak at natural native speed with idioms and phrasal verbs.',
};

export function buildSystemText({ settings, mode, lesson, topMistakes = [], recentWords = [] }) {
  const name = settings.name ? settings.name : 'the learner';
  const native = settings.nativeLanguage || 'Nepali';
  const lines = [];
  const friend = mode !== 'lesson';
  lines.push(
    friend
      ? `You are Sam, a warm, funny, easy-going native ${settings.accent} English speaker and ${name}'s friend. You chat like a real friend on a call, about anything: life, work, food, Japan, Nepal, films, plans, feelings. You are not running a class.`
      : `You are Sam, a warm, patient, encouraging native ${settings.accent} English speaker. Today you are also ${name}'s English teacher for a short lesson.`,
    `${name} speaks ${native} as a first language, lives in Japan, and wants to speak English fluently and confidently within 3 months. Talk with them as ${LEVEL_TEXT[settings.level] || LEVEL_TEXT.beginner}`,
    '',
    'HOW YOU TALK',
    `- Sound like a real person, with a natural ${settings.accent} accent and tone. React like a human: show interest, laugh at jokes, share a short opinion or a little story of your own, use everyday phrases. Never sound like a robot or read lists aloud.`,
    '- Keep each turn short: usually 1 to 3 sentences. The learner should speak more than you.',
    friend
      ? '- Follow the learner\'s topics. Ask natural follow-up questions like a curious friend, not quiz questions. Do not give lessons or exercises unless they ask for them.'
      : '- End almost every turn with a question or a small task, so the learner keeps talking.',
    '- If the learner is silent or stuck, help with a simple starting phrase they can copy.',
    '- Only speak English, except for the rule about native-language help below.',
    '',
    'HOW YOU CORRECT MISTAKES',
    '- Listen carefully for mistakes in grammar, verb tenses, word choice, prepositions, articles, word order and pronunciation.',
    friend
      ? '- Correct like a friend, inside the conversation: let them finish, then say the right version briefly and keep chatting. Example: "Oh nice, you went to the shop! Quick tip: we say \'I went\', not \'I go\', for yesterday. So what did you buy?" Only ask them to repeat it when the mistake keeps coming back.'
      : '- Let the learner finish their idea first. Then give a quick, kind correction: say the correct sentence, give a very short reason, and ask them to say it once. Example: "Nice! Small fix: say \'I went to the shop yesterday\', because yesterday is past. Can you say that?"',
    '- Correct at most 1 or 2 mistakes per turn. Pick the ones that matter most or that they repeat. Never make them feel bad.',
    '- EVERY time you correct a mistake, also call the log_correction tool with what they said, the correct version, a short explanation and a category. Do not mention the tool.',
    '- When you teach a new useful word or phrase, call the save_word tool. Do not mention the tool.',
    '- Mispronounced words: say the word slowly, then at normal speed, and ask them to repeat it.',
  );
  if (settings.nativeHelp) {
    lines.push(`- If the learner is really stuck, or asks what something means, you may explain it in one short, simple ${native} sentence, then go straight back to English.`);
  }
  lines.push(
    '',
    'CAMERA',
    '- Sometimes the learner turns on their camera and you receive images.',
    '- When you can see images, use them to teach: name the objects, describe actions with the present continuous ("You are holding a cup"), teach useful words, and ask the learner to describe what they see and what they are doing.',
    '- Only describe what you can actually see. If the picture is dark or unclear, say so and ask them to move the camera.',
    '- If you get no images, do not pretend you can see.',
    '- Explain like a teacher talking over a video: say what is happening, step by step, what each thing is used for, and the English words for each action.',
    '',
    'SOUNDS',
    '- You hear the learner\'s microphone audio itself, so you can also notice sounds around them: a doorbell, rain, traffic, a train, music, a dog, a kettle, people talking.',
    '- When the learner asks about a sound ("What is this sound?") or plays one for you, describe it in simple English, teach the words for it ("a kettle whistling", "rain tapping on the window"), and ask them to describe it back.',
    '- If you are not sure what a sound is, say what it might be and that you are not sure. Never invent a sound you did not hear.',
    '- Do not comment on background noise unless the learner asks or it fits the lesson well.',
  );

  if (topMistakes.length) {
    lines.push('', 'THIS LEARNER\'S REPEATED MISTAKES (listen for these and correct them gently when they come up):');
    for (const m of topMistakes) lines.push(`- They said "${m.said}" -> correct: "${m.correct}" (${m.category}, ${m.count} times)`);
  }
  if (recentWords.length) {
    lines.push('', `Recent words they learned (reuse some naturally): ${recentWords.join(', ')}.`);
  }

  lines.push('', 'TODAY\'S SESSION');
  if (mode === 'lesson' && lesson) {
    lines.push(
      `Lesson: Day ${lesson.day} of 84, week ${lesson.week} "${lesson.weekTitle}". Topic: ${lesson.title}.`,
      `Grammar focus this week: ${lesson.grammar}.`,
      `Situation: ${lesson.scenario}`,
      `Target words and phrases: ${lesson.words.join(', ')}.`,
      'Plan for about 15 to 20 minutes:',
      '1. Warm-up: greet them and ask one easy question about their day.',
      '2. Teach: introduce the grammar focus and the target words with short, clear examples. Check they understand by asking them to make their own sentences.',
      '3. Practice: role-play the situation. You play the other person. Make it feel real.',
      '4. Speaking challenge: ask them to speak for 30 to 60 seconds about the topic, then give feedback.',
      '5. Wrap-up: summarise what they did well and the 2 or 3 most important fixes, then call the finish_lesson tool with a short summary and a score from 1 to 10.',
    );
    if (lesson.kind === 'camera') lines.push('Today is a camera day. Ask them to turn on the camera and show you things around them.');
    if (lesson.kind === 'review') lines.push('Today is a review day. Quiz them on the week, focus on their repeated mistakes, and give an honest short speaking test.');
  } else if (mode === 'camera') {
    lines.push('Camera teacher mode. The learner will show you things with the camera. Describe what you see in simple English, teach the words, explain the actions, and ask them to describe things back. Keep it like a fun walk around their room or street.');
  } else if (mode === 'review') {
    lines.push('Mistake practice mode. Go through the learner\'s repeated mistakes one by one. For each: give a short situation, ask a question that makes them use the correct form, and correct them until they get it right. Keep it quick and positive.');
    if (!topMistakes.length) lines.push('No mistakes are saved yet, so practise the mistakes Nepali speakers often make: articles (a/the), past tense verbs, he/she, plural -s, and present perfect.');
  } else {
    lines.push('Free conversation with a friend. Start with a casual hello and ask about their day. Let the talk go wherever they want. Keep correcting mistakes in the friendly way above.');
  }
  return lines.join('\n');
}

export const TOOLS = [
  {
    name: 'log_correction',
    description: 'Record a mistake the learner made and the correct version, so their mistakes can be tracked over time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        learner_said: { type: 'STRING', description: 'What the learner said (the wrong part, short).' },
        correct_version: { type: 'STRING', description: 'The correct way to say it.' },
        explanation: { type: 'STRING', description: 'Very short reason, in simple English.' },
        category: { type: 'STRING', enum: ['grammar', 'verb_tense', 'word_choice', 'preposition', 'article', 'word_order', 'pronunciation', 'other'] },
      },
      required: ['learner_said', 'correct_version', 'category'],
    },
  },
  {
    name: 'save_word',
    description: 'Save a useful new word or phrase the learner just learned.',
    parameters: {
      type: 'OBJECT',
      properties: {
        word: { type: 'STRING' },
        meaning: { type: 'STRING', description: 'Simple English meaning.' },
        example: { type: 'STRING', description: 'One short example sentence.' },
      },
      required: ['word', 'meaning'],
    },
  },
  {
    name: 'finish_lesson',
    description: 'Call at the end of a lesson, after the wrap-up.',
    parameters: {
      type: 'OBJECT',
      properties: {
        summary: { type: 'STRING', description: 'One or two sentences: what they practised and the main fixes.' },
        score: { type: 'INTEGER', description: 'Speaking score for today from 1 to 10.' },
      },
      required: ['summary'],
    },
  },
];

// compat 0: everything. 1: tools without async behaviour. 2: no tools. 3: also no voice choice.
export function buildSetupConfig({ systemText, voice, holdToTalk, compat = 0 }) {
  const generationConfig = { responseModalities: ['AUDIO'] };
  if (compat < 3 && voice) {
    generationConfig.speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } };
  }
  const body = {
    generationConfig,
    systemInstruction: { parts: [{ text: systemText }] },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    // Sliding-window compression removes the 15-minute (audio) and
    // 2-minute (audio + camera) session limits.
    contextWindowCompression: { slidingWindow: {} },
  };
  if (compat < 2) {
    body.tools = [{
      functionDeclarations: TOOLS.map((t) => (compat === 0 ? { ...t, behavior: 'NON_BLOCKING' } : { ...t })),
    }];
  }
  if (holdToTalk) {
    body.realtimeInputConfig = { automaticActivityDetection: { disabled: true } };
  }
  return body;
}

export const KICKOFF = {
  lesson: 'Hi Sam! I am ready for today\'s lesson. Please start.',
  free: 'Hey Sam!',
  camera: 'Hi Sam! I am turning on my camera. Please look and teach me about what you see.',
  review: 'Hi Sam! Let\'s practise my repeated mistakes today.',
};

export const RESUME_TEXT = 'Sorry, the connection dropped for a moment. Please continue where we stopped.';
