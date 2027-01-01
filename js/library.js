// Ready-made habits, tasks and goals, so nobody has to start from an empty box.
// Each line is "icon|text|extra": minutes for a task, "step; step" for a goal.
import { ICONS } from './icons.js';

const split = (s) => s.trim().split('\n').map((l) => l.trim().split('|'));
const WORK = ['work', 'meetings', 'coding'];
const cat = (id, name, icon, habits, tasks, goals) => ({
  id, name, icon, area: WORK.includes(id) ? 'work' : 'personal', must: id === 'must',
  habit: split(habits).map(([i, text]) => ({ icon: i, text })),
  task: split(tasks).map(([i, text, dur]) => ({ icon: i, text, dur: Number(dur) || 30 })),
  goal: split(goals).map(([i, text, steps]) => ({ icon: i, text, steps: steps.split(';').map((x) => x.trim()) })),
});

export const LIBRARY = [
  cat('must', 'Don’t miss', 'bell-ringing', `
    pill|Take my morning medicine
    pill|Take medicine after lunch
    pill|Take medicine after dinner
    heartbeat|Check my blood pressure
    drop|Check my sugar level
    orange|Take my vitamins
    fire|Turn off the gas at night
    house|Lock the doors at night`, `
    receipt|Pay the internet bill|10
    bank|Pay the EMI|10
    identification-card|Renew my insurance|30
    stethoscope|Go to my doctor’s appointment|60
    graduation-cap|Pay the school fees|15
    identification-card|Renew an ID or licence|45`, `
    pill|Never miss my medicines|List them with their times; Set a time for each in Ladder; Finish one full week; Finish one full month
    receipt|Pay every bill on time|List all bills and due dates; Set up auto-pay where I can; Finish one month with no late fee; Finish three months`),
  cat('fitness', 'Fitness', 'barbell', `
    person-simple-walk|Morning walk
    barbell|Gym workout
    person-simple-run|Go for a run
    heartbeat|30 minutes of cardio
    person-simple-tai-chi|Stretch for ten minutes
    footprints|Walk after dinner
    bicycle|Cycle
    person-simple-swim|Swim`, `
    barbell|Gym session|60
    person-simple-run|Run 5 km|45
    person-simple-walk|Take a long walk|45
    calendar-check|Plan this week’s workouts|15
    sneaker-move|Buy new running shoes|60
    soccer-ball|Play a game with friends|90`, `
    person-simple-run|Run 5 km without stopping|Walk and run for 15 minutes; Run 1 km; Run 2 km; Run 3 km; Run 5 km
    barbell|Build a gym routine|Choose my workout days; Make a simple plan; Finish the first week; Finish the first month
    mountains|Go on a trek|Pick a trek; Practise long walks; Get the gear ready; Book the trip; Do the trek`),
  cat('health', 'Health', 'heartbeat', `
    drop|Drink enough water
    pill|Take my medicine
    orange|Eat a fruit
    moon-stars|Sleep by 11 pm
    sun-horizon|Wake up early
    carrot|Eat vegetables with lunch
    tooth|Brush before bed
    sun|Get some sunlight`, `
    stethoscope|Book a doctor’s appointment|15
    tooth|Dentist visit|60
    eye|Get my eyes checked|60
    pill|Refill my medicines|30
    first-aid-kit|Collect my test reports|30
    syringe|Check my vaccinations|15`, `
    moon-stars|Sleep better|Set a fixed bedtime; Keep the phone out of bed; Sleep on time for one week; Sleep on time for one month
    heartbeat|Finish my health check-up|Choose a clinic; Book the tests; Do the tests; Show the reports to my doctor
    sun-horizon|Become an early riser|Sleep earlier for three days; Wake 15 minutes earlier; Plan my first hour; Keep it up for 21 days`),
  cat('care', 'Skin and hair', 'drop-half', `
    drop-half|Apply hair serum
    drop-half|Apply face serum
    sun|Put on sunscreen
    shower|Wash my face at night
    hand-soap|Moisturise
    scissors|Oil my hair
    sparkle|Evening skin care`, `
    scissors|Get a haircut|45
    drop-half|Order serum and moisturiser|15
    shower|Hair wash day|30
    sparkle|Face mask|20
    stethoscope|See a skin doctor|45`, `
    sparkle|Keep a skin care routine|Choose the products; Patch test them; Follow it for one week; Follow it for one month
    drop-half|Take better care of my hair|Talk to a doctor or expert; Set the routine; Keep it for a month; Compare photos`),
  cat('learning', 'Learning', 'book-open', `
    book-open|Read ten pages
    graduation-cap|Study for 30 minutes
    translate|Practise a language
    notebook|Write down what I learned
    guitar|Practise an instrument
    newspaper|Read the news`, `
    book-open|Finish one chapter|45
    notebook|Revise my notes|30
    graduation-cap|Complete one lesson|45
    books|Visit the library|60
    pencil-line|Do a practice test|60
    certificate|Register for an exam|20`, `
    books|Read 12 books this year|Make a reading list; Finish book 1; Finish book 3; Finish book 6; Finish book 12
    certificate|Pass a certification|Choose the exam; Make a study plan; Finish the course; Take two practice tests; Take the exam
    translate|Hold a conversation in a new language|Learn 100 words; Learn common phrases; Practise with a friend; Talk for ten minutes`),
  cat('coding', 'Coding', 'code', `
    code|Solve one coding problem
    terminal-window|Code for one hour
    notebook|Learn one new concept
    rocket-launch|Work on my side project
    file-text|Read technical articles`, `
    code|Solve a LeetCode problem|45
    wrench|Fix a bug|60
    rocket-launch|Ship a new feature|120
    file-text|Update the README|30
    laptop|Review my code|45
    terminal-window|Practise system design|60`, `
    rocket-launch|Launch my own app|Write down the idea; Build the first version; Test it with five people; Fix what they found; Launch it
    code|Solve 100 coding problems|Solve 10; Solve 25; Solve 50; Solve 75; Solve 100
    briefcase|Get ready for interviews|Update my resume; Revise the basics; Do five mock interviews; Apply to ten jobs`),
  cat('work', 'Work', 'briefcase', `
    list-checks|Plan my day
    target|One hour of deep work
    envelope|Clear my inbox
    check-circle|Finish the hardest task first
    calendar-check|Review tomorrow’s plan`, `
    envelope|Reply to emails|30
    phone-call|Team meeting|30
    presentation-chart|Prepare a presentation|90
    file-text|Write the report|60
    map-trifold|Make a project roadmap|60
    list-checks|Plan next week|30
    users-three|Follow up with a client|20`, `
    chart-line-up|Get promoted|List my achievements; Agree on goals with my manager; Lead one project; Ask for feedback; Have the conversation
    briefcase|Find a better job|Update my resume; Update my profile; Apply to ten jobs; Prepare for interviews; Accept an offer
    rocket-launch|Finish my big project|Write the plan; Finish the first half; Review it; Finish the second half; Deliver it`),
  cat('meetings', 'Meetings and team', 'users-three', `
    chat-circle|Reply to my team
    calendar-check|Prepare for today’s meetings
    notebook|Send meeting notes
    hand-heart|Thank a colleague`, `
    users-three|Daily stand-up|15
    chat-circle|One-to-one with my manager|30
    phone-call|Client call|45
    notebook|Write the meeting agenda|15
    envelope|Send the weekly update|20
    briefcase|Interview a candidate|45`, `
    users-three|Run better meetings|Write an agenda every time; Keep them under 30 minutes; Send notes the same day; Ask the team for feedback
    presentation-chart|Speak with confidence|Speak up in one meeting; Present to my team; Present to a bigger group; Lead a client meeting`),
  cat('money', 'Money', 'piggy-bank', `
    wallet|Write down what I spent
    piggy-bank|Save a little today
    prohibit|No impulse buying
    chart-line-up|Check my budget`, `
    receipt|Pay the electricity bill|10
    credit-card|Pay the credit card bill|10
    house|Pay the rent|10
    device-mobile-slash|Recharge my phone|5
    bank|Visit the bank|45
    receipt|File my taxes|90
    wallet|Review this month’s spending|30`, `
    piggy-bank|Save an emergency fund|Decide the amount; Open a separate account; Save one month of expenses; Save three months; Save six months
    credit-card|Clear a debt|List what I owe; Choose which to pay first; Pay the first part; Pay half; Pay it all
    money|Save for something special|Set the amount; Save a quarter; Save half; Save all of it; Buy it`),
  cat('home', 'Home', 'house', `
    bed|Make my bed
    broom|Ten-minute tidy up
    cooking-pot|Cook at home
    plant|Water the plants
    dog|Walk the dog`, `
    shopping-cart|Buy groceries|45
    washing-machine|Do the laundry|45
    broom|Clean my room|30
    cooking-pot|Cook dinner|60
    wrench|Get something repaired|45
    fire|Book a gas cylinder|10
    package|Return a parcel|20`, `
    house|Declutter my home|Clear my desk; Clear the wardrobe; Clear the kitchen; Give away what I don’t need
    cooking-pot|Learn to cook ten dishes|Pick the recipes; Cook the first three; Cook five; Cook ten; Cook for friends`),
  cat('mind', 'Mind', 'flower-lotus', `
    flower-lotus|Meditate
    hands-praying|Pray
    notebook|Write in my journal
    heart|Write three good things
    device-mobile-slash|No phone after 10 pm
    wind|Five minutes of deep breathing
    music-notes|Listen to calm music`, `
    flower-lotus|Take a proper break|30
    tree|Spend time in nature|60
    notebook|Write down my thoughts|20
    moon-stars|Have an early night|30
    coffee|Quiet time with tea or coffee|20`, `
    flower-lotus|Meditate for 30 days|Meditate once; Finish 7 days; Finish 14 days; Finish 21 days; Finish 30 days
    device-mobile-slash|Spend less time on my phone|Check my screen time; Turn off notifications; Keep the phone out of the bedroom; Cut my time by half`),
  cat('people', 'Family and friends', 'users-three', `
    phone-call|Call my parents
    chat-circle|Message a friend
    fork-knife|Eat together, no phones
    hand-heart|Do something kind
    baby|Play with the kids`, `
    phone-call|Call family|20
    gift|Buy a birthday gift|45
    fork-knife|Plan a dinner together|30
    users-three|Meet a friend|90
    heart|Plan a date|30`, `
    users-three|Spend more time with family|Call every week; Plan one outing; Take a trip together
    hand-heart|Volunteer|Find a cause; Contact them; Go for the first time; Go every month`),
  cat('create', 'Videos and art', 'video-camera', `
    pencil-line|Write for 20 minutes
    camera|Take one photo
    paint-brush|Draw something
    video-camera|Work on my channel`, `
    video-camera|Record a video|60
    scissors|Edit a video|90
    calendar-check|Schedule a post|15
    pencil-line|Write a script|45
    microphone|Record audio|30
    sparkle|Make a thumbnail|30`, `
    video-camera|Grow my channel|Post the first video; Post 5 videos; Post 10 videos; Reach 100 subscribers; Reach 1,000 subscribers
    pencil-line|Write a blog|Choose the topic; Write the first post; Publish it; Publish five posts`),
  cat('travel', 'Travel', 'airplane', `
    globe|Learn about a new place
    piggy-bank|Save for my trip`, `
    ticket|Book tickets|30
    suitcase-rolling|Pack my bags|45
    map-trifold|Plan the trip|60
    identification-card|Check my ID and documents|15
    train|Book a cab or train|15`, `
    airplane|Take my dream trip|Choose the place; Set a budget; Save the money; Book tickets and stay; Go
    map-trifold|Explore my own city|List ten places; Visit three; Visit six; Visit all ten`),
];

// Words that suggest a picture for anything typed by hand. The first match wins.
const WORDS = [
  ['drop-half', 'serum|moisturi|lotion|minoxidil|face wash'], ['pill', 'tablet|pill|medicine|capsule|vitamin|supplement|dose'],
  ['tooth', 'tooth|teeth|dentist|brush|floss'], ['syringe', 'inject|vaccin'], ['stethoscope', 'doctor|hospital|clinic|check-?up'],
  ['pint-glass', 'husk|isabgol|juice|shake|smoothie|protein'], ['drop', 'water|hydrat'],
  ['code', 'leet ?code|coding|code|program|algorithm|dsa'], ['video-camera', 'video|youtube|reel|vlog|record|shoot'],
  ['person-simple-run', 'run|running|jog|marathon'], ['person-simple-walk', 'walk|steps|stroll'], ['heartbeat', 'cardio|hiit|health'],
  ['barbell', 'gym|workout|exercise|lift|weights|push-?ups?'], ['bicycle', 'cycl\\w*|bike'], ['person-simple-swim', 'swim\\w*'],
  ['person-simple-tai-chi', 'yoga|stretch\\w*|surya'], ['flower-lotus', 'meditat\\w*|mindful\\w*|calm'], ['hands-praying', 'pray\\w*|temple|church|mosque|puja|pooja'],
  ['book-open', 'read|reading|book|chapter|pages?'], ['graduation-cap', 'study|exam|class|course|lesson|learn|homework|college|school'],
  ['money', 'bucks|money|salary|invest\\w*|expenses?|spend\\w*'], ['receipt', 'bills?|tax|taxes|invoice|rent|emi|insurance'], ['piggy-bank', 'sav(?:e|ing|ings)'], ['bank', 'bank|loan'],
  ['phone-call', 'call|phone|ring'], ['users-three', 'meeting|meet|stand-?up|sync|team|client|friends?|family'], ['envelope', 'e-?mails?|inbox|reply|letter'],
  ['presentation-chart', 'presentation|slides|deck|pitch'], ['map-trifold', 'road ?map|plan|planning|strategy'], ['wrench', 'fix|repair|mismatch\\w*|bugs?|service'],
  ['rocket-launch', 'launch|deploy|ship|release|project|app|website'], ['file-text', 'report|document|docs?|resume|cv|notes?|form'],
  ['shopping-cart', 'grocer\\w*|shop|shopping|buy|order|market'], ['washing-machine', 'laundry|wash|clothes'], ['broom', 'clean\\w*|tidy|sweep|declutter'],
  ['cooking-pot', 'cook|dinner|lunch|breakfast|recipe|meal'], ['plant', 'plants?|garden'], ['dog', 'dog|pet'], ['cat', 'cat'],
  ['scissors', 'hair ?cut|salon|barber|trim|edit'], ['bed', 'bed|nap'], ['moon-stars', 'sleep|night'], ['sun-horizon', 'wake|morning'],
  ['airplane', 'flight|fly|travel|trip|holiday|vacation'], ['ticket', 'tickets?|movie|show'], ['train', 'train|bus|cab'], ['gift', 'gift|birthday|anniversary|party'],
  ['pencil-line', 'write|writing|draft|blog|journal|script|outline'], ['music-notes', 'music|song|sing'], ['guitar', 'guitar|piano|instrument'],
  ['camera', 'photos?|camera'], ['coffee', 'coffee|tea|chai'], ['orange', 'fruits?|vitamin c'], ['carrot', 'vegetables?|salad|diet'], ['house', 'home|house'], ['soccer-ball', 'cricket|football|badminton|game|play'],
].map(([icon, words]) => [icon, new RegExp(`\\b(?:${words})\\b`, 'i')]);

const KNOWN = new Map();
const KNOWN_AREA = new Map();
for (const c of LIBRARY) for (const kind of ['habit', 'task', 'goal']) for (const x of c[kind]) {
  KNOWN.set(x.text.toLowerCase(), x.icon);
  KNOWN_AREA.set(x.text.toLowerCase(), c.area);
}

/** The picture for an item: the one chosen, or the best guess from its words. */
export function iconFor(item, fallback = 'check-circle') {
  if (item.icon && ICONS[item.icon]) return item.icon;
  const text = item.title || item.name || '';
  return KNOWN.get(text.toLowerCase()) || WORDS.find(([, re]) => re.test(text))?.[0] || fallback;
}

const WORK_ICONS = ['code', 'terminal-window', 'laptop', 'briefcase', 'presentation-chart', 'rocket-launch', 'chart-line-up'];
const WORK_WORDS = /\b(?:work|office|client|customer|manager|boss|colleagues?|sprint|jira|stand-?up|meetings?|deadline|java|python|sql|api|interviews?|project|enterpr\w+|faas|road ?map|presentation|invoice|e-?mails?|mismatch\w*)\b/i;

/** 'work' or 'personal': the section chosen, or the best guess from the words. */
export function guessArea(item) {
  const text = (item.title || item.name || '').toLowerCase();
  return KNOWN_AREA.get(text) || (WORK_WORDS.test(text) || WORK_ICONS.includes(iconFor(item)) ? 'work' : 'personal');
}

/** Medicines, bills and appointments belong in Don't miss unless someone says otherwise. */
const MUST_ICONS = ['pill', 'syringe', 'stethoscope', 'receipt', 'credit-card', 'bell-ringing'];
const MUST_WORDS = /\b(?:medicines?|tablets?|syrup|husk|isabgol|insulin|dose|bills?|emi|due date)\b/i;
export const isMust = (item) => item.must ?? (MUST_ICONS.includes(iconFor(item)) || MUST_WORDS.test(item.title || item.name || ''));

export const picture = (name) => `<svg class="pic" viewBox="0 0 256 256" aria-hidden="true">${ICONS[name] || ICONS['check-circle']}</svg>`;
