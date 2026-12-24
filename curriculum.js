// 12-week (84-day) speaking plan. Each week: 5 topic days, 1 camera day, 1 review day.
// Each topic day: title, a real-life scenario for role-play, and target words.

export const WEEKS = [
  {
    title: 'About me and my day',
    grammar: 'Present simple (I work, she works), questions with do/does',
    days: [
      ['Introducing yourself', 'You meet a new neighbour in your apartment building.', ['introduce', 'originally', 'neighbour', 'nice to meet you', 'live in']],
      ['My daily routine', 'Tell a friend what a normal weekday looks like for you.', ['wake up', 'commute', 'usually', 'after that', 'get home']],
      ['Family and friends', 'Show a friend a photo and talk about your family.', ['older brother', 'relatives', 'get along', 'grow up', 'close to']],
      ['Likes and hobbies', 'Chat with a coworker at lunch about free time.', ['enjoy', 'be into', 'free time', 'once a week', 'favourite']],
      ['Where I live', 'Describe your town and home to someone online.', ['quiet', 'crowded', 'nearby', 'convenient', 'neighbourhood']],
    ],
  },
  {
    title: 'Things around me',
    grammar: 'There is / there are, prepositions of place (on, in, under, next to)',
    days: [
      ['My room', 'Describe your room to a friend who is visiting next week.', ['shelf', 'drawer', 'next to', 'in the corner', 'messy']],
      ['In the kitchen', 'Cook something simple and explain each step.', ['cut', 'boil', 'fry', 'pour', 'stir']],
      ['Clothes and colours', 'Help a friend choose what to wear for a party.', ['fit', 'too tight', 'match', 'dark blue', 'try on']],
      ['At the office', 'Show a new staff member around the office.', ['printer', 'meeting room', 'desk', 'supplies', 'this way']],
      ['Describing objects', 'Describe a lost item to a lost-and-found clerk.', ['made of', 'shaped like', 'size', 'handle', 'brand']],
    ],
  },
  {
    title: 'Yesterday and last week',
    grammar: 'Past simple: regular (worked) and irregular verbs (went, saw, ate)',
    days: [
      ['What I did yesterday', 'A coworker asks about your evening.', ['went', 'ate', 'watched', 'stayed home', 'after work']],
      ['My last weekend', 'Tell a friend about your weekend on Monday morning.', ['relaxed', 'went out', 'met up', 'spent', 'took']],
      ['A trip I took', 'Talk about a trip you remember well.', ['travelled', 'booked', 'stayed at', 'view', 'memorable']],
      ['Childhood memories', 'Tell a story about when you were a child in Nepal.', ['used to', 'when I was', 'village', 'remember', 'grew up']],
      ['A problem I had', 'Explain to a friend something that went wrong last week.', ['broke', 'lost', 'missed', 'fixed', 'luckily']],
    ],
  },
  {
    title: 'Food and shopping',
    grammar: 'Countable/uncountable (some, any, much, many), would like, how much',
    days: [
      ['At a restaurant', 'Order dinner for two people and ask about the menu.', ['order', 'recommend', 'spicy', 'the bill', 'for here']],
      ['At the supermarket', 'Ask a staff member where to find things.', ['aisle', 'on sale', 'out of stock', 'a pack of', 'checkout']],
      ['Buying clothes', 'Ask for a different size and about returns.', ['size', 'fitting room', 'refund', 'receipt', 'exchange']],
      ['Cooking and recipes', 'Explain how to make your favourite Nepali dish.', ['ingredients', 'mix', 'add', 'until', 'serve']],
      ['Healthy eating', 'Talk with a friend about what you eat in a week.', ['vegetables', 'snack', 'skip breakfast', 'too much', 'balanced']],
    ],
  },
  {
    title: 'Work and jobs',
    grammar: 'Present continuous vs present simple (I am working / I work)',
    days: [
      ['My job', 'Explain your job to someone at a party.', ['responsible for', 'handle', 'schedule', 'client', 'department']],
      ['What I am doing now', 'Call a coworker and tell them what you are working on.', ['right now', 'at the moment', 'working on', 'almost done', 'deadline']],
      ['Meetings', 'Join a short team meeting and give an update.', ['agenda', 'update', 'on track', 'follow up', 'action item']],
      ['Emails and requests', 'Ask a coworker politely to do something for you.', ['could you', 'would you mind', 'by Friday', 'attached', 'request']],
      ['A job interview', 'Answer common job interview questions.', ['experience', 'strength', 'skill', 'team player', 'goal']],
    ],
  },
  {
    title: 'Plans and the future',
    grammar: 'Going to, will, present continuous for plans',
    days: [
      ['Weekend plans', 'Make plans with a friend for Saturday.', ['going to', 'free', 'how about', 'sounds good', 'let\'s']],
      ['Making appointments', 'Call a clinic to make an appointment.', ['available', 'appointment', 'reschedule', 'Tuesday afternoon', 'confirm']],
      ['Future goals', 'Talk about where you want to be in five years.', ['plan to', 'hope to', 'achieve', 'someday', 'career']],
      ['Promises and offers', 'Offer help to a coworker who is busy.', ['I\'ll', 'shall I', 'don\'t worry', 'take care of', 'help out']],
      ['Predictions', 'Talk about the weather and the next few days.', ['probably', 'might', 'forecast', 'chance of rain', 'it looks like']],
    ],
  },
  {
    title: 'Travel and directions',
    grammar: 'Imperatives (turn left), prepositions of movement, polite questions',
    days: [
      ['Asking for directions', 'You are lost in a new city and ask a stranger.', ['excuse me', 'turn left', 'go straight', 'across from', 'block']],
      ['At the station', 'Buy a ticket and ask about the train.', ['platform', 'one-way', 'transfer', 'delayed', 'next train']],
      ['At the hotel', 'Check in and ask about the room.', ['check in', 'reservation', 'wifi password', 'breakfast included', 'checkout time']],
      ['At the airport', 'Check in for a flight and go through security.', ['boarding pass', 'carry-on', 'gate', 'window seat', 'liquids']],
      ['Holiday plans', 'Plan a short trip with a friend.', ['itinerary', 'sightseeing', 'budget', 'book in advance', 'worth it']],
    ],
  },
  {
    title: 'My experiences',
    grammar: 'Present perfect (have you ever, I have been), for and since',
    days: [
      ['Have you ever...?', 'Swap life experiences with a new friend.', ['have you ever', 'never', 'once', 'twice', 'tried']],
      ['Life in Japan', 'Tell someone how long you have lived in Japan and what changed.', ['since', 'for three years', 'got used to', 'culture', 'still']],
      ['Achievements', 'Talk about something you are proud of.', ['managed to', 'finally', 'proud of', 'hard work', 'succeed']],
      ['Recent news', 'Share what has happened in your life recently.', ['just', 'already', 'yet', 'lately', 'recently']],
      ['Learning new things', 'Talk about skills you have learned and are learning.', ['picked up', 'improved', 'practice', 'progress', 'so far']],
    ],
  },
  {
    title: 'Opinions and comparing',
    grammar: 'Comparatives and superlatives, giving reasons (because, so)',
    days: [
      ['City or countryside', 'Compare life in Kathmandu and in Japan.', ['better than', 'more expensive', 'the best', 'less', 'compared to']],
      ['Giving opinions', 'Discuss a popular app or phone with a friend.', ['in my opinion', 'I think', 'I agree', 'I disagree', 'the point is']],
      ['Recommending things', 'Recommend a film, place or food to someone.', ['you should', 'highly recommend', 'worth', 'definitely', 'not my thing']],
      ['Pros and cons', 'Talk about the good and bad sides of working from home.', ['advantage', 'disadvantage', 'on the other hand', 'however', 'overall']],
      ['Choosing a product', 'Help a friend choose between two products.', ['cheaper', 'lighter', 'battery life', 'quality', 'go for']],
    ],
  },
  {
    title: 'Problems and solutions',
    grammar: 'Modals: should, could, have to, must, need to',
    days: [
      ['At the doctor', 'Describe how you feel to a doctor.', ['symptom', 'sore throat', 'headache', 'since yesterday', 'prescription']],
      ['Complaining politely', 'Return a broken item to a shop.', ['doesn\'t work', 'I\'m afraid', 'replace', 'manager', 'warranty']],
      ['Giving advice', 'A friend is stressed. Give advice.', ['you should', 'why don\'t you', 'it might help', 'take a break', 'calm down']],
      ['Rules and duties', 'Explain the rules at your workplace to a new staff member.', ['have to', 'must not', 'allowed to', 'on time', 'safety']],
      ['Fixing a problem at work', 'Your computer stops working before a deadline. Call IT.', ['crashed', 'restart', 'error message', 'urgent', 'back up']],
    ],
  },
  {
    title: 'Telling stories',
    grammar: 'Past continuous (I was walking when...), linking words (then, after that, finally)',
    days: [
      ['A funny story', 'Tell a friend something funny that happened to you.', ['was walking', 'suddenly', 'laughed', 'embarrassed', 'it turned out']],
      ['A scary moment', 'Talk about a time you were afraid.', ['was driving', 'all of a sudden', 'terrified', 'luckily', 'relieved']],
      ['Telling a film plot', 'Explain the story of a film or series you like.', ['it\'s about', 'main character', 'at first', 'in the end', 'twist']],
      ['A special day', 'Describe a festival day like Dashain or Tihar.', ['celebrate', 'tradition', 'relatives', 'blessing', 'decorate']],
      ['A big decision', 'Tell the story of how you decided to come to Japan.', ['decided', 'because of', 'difficult', 'looking back', 'worth it']],
    ],
  },
  {
    title: 'Real conversations',
    grammar: 'Phrasal verbs, follow-up questions, keeping a conversation going',
    days: [
      ['Small talk', 'Make small talk with someone at an event.', ['how\'s it going', 'what do you do', 'by the way', 'anyway', 'catch up']],
      ['Phone calls', 'Call a company to ask about a service.', ['calling about', 'hold on', 'could you repeat', 'speak up', 'call back']],
      ['Agreeing and disagreeing', 'Discuss a plan with a coworker and suggest changes.', ['good point', 'I see what you mean', 'not sure about', 'what if', 'fair enough']],
      ['Telling about your business', 'Explain your business idea to a possible partner.', ['the idea is', 'customers', 'problem', 'solution', 'grow']],
      ['Free conversation', 'Have a long, natural conversation about anything.', ['actually', 'to be honest', 'I mean', 'you know what', 'that reminds me']],
    ],
  },
];

export const TOTAL_DAYS = WEEKS.length * 7; // 84

export function getDay(dayNumber) {
  const n = Math.max(1, Math.min(TOTAL_DAYS, dayNumber));
  const w = Math.floor((n - 1) / 7);
  const d = (n - 1) % 7;
  const week = WEEKS[w];
  const base = { day: n, week: w + 1, weekTitle: week.title, grammar: week.grammar };
  if (d < 5) {
    const [title, scenario, words] = week.days[d];
    return { ...base, kind: 'topic', title, scenario, words };
  }
  if (d === 5) {
    return {
      ...base, kind: 'camera',
      title: 'Camera challenge',
      scenario: `Turn on your camera. Show things around you and describe them using this week's English: ${week.grammar}.`,
      words: week.days.flatMap((x) => x[2]).slice(0, 8),
    };
  }
  return {
    ...base, kind: 'review',
    title: 'Weekly review and speaking test',
    scenario: `Review week ${w + 1} (${week.title}). The tutor tests your speaking with short questions and checks your repeated mistakes.`,
    words: week.days.flatMap((x) => x[2]),
  };
}
