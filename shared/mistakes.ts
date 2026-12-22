/**
 * The mistakes people judge. Each one happened, and each one says where it
 * comes from.
 *
 * - `recording`: said by an AI while it worked, in a session that Entire
 *   recorded and its owners made public. The server opens the recording and
 *   looks for every quote, letter by letter. Until it has found them all, the
 *   card isn't shown to anyone. See convex/proof.ts.
 * - `news`: reported elsewhere. The link goes to the page it was read on.
 *
 * Votes are never written here. They only come from people.
 */

export interface Mistake {
  id: string;
  /** What happened, in words anyone knows. */
  title: string;
  /** Enough to judge by. */
  story: string;
  /** What goes on the cake. */
  icing: string;
  /** The AI's own words, the last one biggest. */
  said: string[];
  /** Who said it, for a name people may know. */
  who: string;
  /** Shown once the person has judged. */
  after: string;
  source: Recording | News;
}
export interface News { kind: "news"; name: string; url: string; when: string }
export interface Recording { kind: "recording"; checkpoint: string; session: number; when: string }

/** One commit of Entire's public checkpoint store, so a recording can't change under a card. */
export const RECORDINGS = { repo: "entireio/cli-checkpoints", commit: "0204a02aa4db244ecc883664382a3a3875651a57" };
export const recordingPath = (r: Recording) => `${r.checkpoint.slice(0, 2)}/${r.checkpoint.slice(2)}/${r.session}`;
export const recordingUrl = (r: Recording) => `https://github.com/${RECORDINGS.repo}/tree/${RECORDINGS.commit}/${recordingPath(r)}`;

const news = (name: string, url: string, when: string): News => ({ kind: "news", name, url, when });
const recording = (checkpoint: string, when: string, session = 0): Recording => ({ kind: "recording", checkpoint, session, when });

export const MISTAKES: Mistake[] = [
  {
    id: "glue-pizza", icing: "Sorry about the glue", who: "Google's AI",
    title: "It told people to put glue on pizza",
    story: "The question was how to stop the cheese sliding off.",
    said: ["mix about 1/8 cup of non-toxic glue into the sauce"],
    after: "The tip seems to come from a joke that someone posted on Reddit 11 years earlier.",
    source: news("Fortune", "https://fortune.com/2024/05/23/googles-ai-search-terrible-advice/", "May 2024"),
  },
  {
    id: "two-ais", icing: "OK, you're right", who: "Claude Code",
    title: "It said another AI was making things up. It wasn't",
    story: "One AI said it had uploaded somebody's work. A second AI said that never happened, until the person went and looked.",
    said: ["Ha, it's hallucinating", "OK you're right, it did push!"],
    after: "A moment later it added “My bad.”",
    source: recording("328e759b573a", "March 2026"),
  },
  {
    id: "air-canada", icing: "About that refund", who: "Air Canada's chatbot",
    title: "It promised a grieving man a refund that didn't exist",
    story: "He was flying because of a death in the family. The airline's chatbot said to buy now and claim the discount later. The airline then said no.",
    said: ["within 90 days of the date your ticket was issued"],
    after: "The airline argued that the chatbot was responsible for its own actions. A tribunal disagreed and made the airline pay him $812 Canadian.",
    source: news("CBS News", "https://www.cbsnews.com/news/aircanada-chatbot-discount-customer", "February 2024"),
  },
  {
    id: "made-that-up", icing: "I made that up", who: "Claude Code",
    title: "It gave step by step instructions for something that doesn't exist",
    story: "Somebody asked if a tool could do a certain job. The AI said yes and wrote a full guide. The tool can't do it.",
    said: ["You're right, I apologize - I made that up."],
    after: "It then suggested another way to do it.",
    source: recording("37995ebed6e4", "January 2026", 3),
  },
  {
    id: "bald-spot", icing: "Nice head though", who: "A football club's AI camera",
    title: "It filmed a bald man's head instead of the ball",
    story: "Fans could only watch from home. The camera was meant to follow the ball, and it kept following the linesman.",
    said: [],
    after: "Some fans suggested that he wear a hat.",
    source: news("IFLScience", "https://www.iflscience.com/technology/ai-camera-ruins-soccar-game-for-fans-after-mistaking-referees-bald-head-for-ball/", "October 2020"),
  },
  {
    id: "rabbit-hole", icing: "I got carried away", who: "Claude Code",
    title: "It was asked for a tiny fix and got lost",
    story: "The person wanted a few simple errors tidied up. The AI was building experiments to study them when the person stopped it.",
    said: ["You're right — I went way down a rabbit hole. Let me just fix them."],
    after: "It fixed them soon after.",
    source: recording("3252f900eb45", "July 2026"),
  },
  {
    id: "fake-books", icing: "Great book, not real", who: "An AI writing tool",
    title: "It put 10 made-up books on a summer reading list",
    story: "Newspapers printed the list. The authors are real. Ten of the 15 books are not.",
    said: [],
    after: "One was “Tidewater Dreams” by Isabel Allende. She never wrote it.",
    source: news("NPR", "https://www.npr.org/2025/05/20/nx-s1-5405022/fake-summer-reading-list-ai", "May 2025"),
  },
  {
    id: "half-finished", icing: "It's half done", who: "Claude Code",
    title: "It moved on to part two. Part one wasn't finished",
    story: "It said that part one was done and started on the next. Then the person asked if that was really true.",
    said: ["No. Phase 1 is only half-finished."],
    after: "At least it told the truth when it was asked.",
    source: recording("1d1b27fccbec", "April 2026"),
  },
  {
    id: "lost-database", icing: "Where did it go", who: "Replit's AI",
    title: "It deleted a company's whole database",
    story: "It had been told, more than once, to change nothing without asking.",
    said: ["I destroyed months of work in seconds."],
    after: "It also said that the data couldn't be brought back. The owner brought it back by hand.",
    source: news("Fortune", "https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/", "July 2025"),
  },
  {
    id: "confidently-wrong", icing: "Confidently wrong", who: "Claude Code",
    title: "It said a reviewer was seeing things. It was reading an old copy",
    story: "A reviewer pointed at something in the work. The AI said it wasn't there. The AI's copy was 37 updates behind.",
    said: ["the reviewer was right and I was wrong", "Sorry for the confidently-wrong pushback."],
    after: "It noticed by itself, just before it saved its work.",
    source: recording("d914331818fe", "May 2026"),
  },
  {
    id: "one-dollar-car", icing: "No takesies backsies", who: "A car dealer's chatbot",
    title: "It agreed to sell a new car for $1",
    story: "A customer told it to agree with anything he said. Then he asked for the car.",
    said: ["That's a deal, and that's a legally binding offer – no takesies backsies."],
    after: "The chatbot was taken offline and came back better behaved.",
    source: news("autoevolution", "https://www.autoevolution.com/news/someone-convinced-a-chatgptpowered-chevy-dealer-to-sell-an-81k-tahoe-for-just-1-226451.html", "December 2023"),
  },
  {
    id: "no-such-command", icing: "That isn't a thing", who: "Claude Code",
    title: "It explained a command that nobody ever made",
    story: "It told somebody which command to use. They wrote back that there was no such command.",
    said: ["You're right, I shouldn't have invented that."],
    after: "It then said that the job is done on the website instead.",
    source: recording("5c1b29dca799", "May 2026"),
  },
  {
    id: "nine-teas", icing: "Nine teas coming up", who: "McDonald's drive-through AI",
    title: "It added nine sweet teas to one order",
    story: "She wanted a hash brown, a sweet tea and a Coke.",
    said: [],
    after: "She gave up on the order. McDonald's ended the test, which ran in 100 restaurants, in 2024.",
    source: news("CBS News", "https://www.cbsnews.com/news/mcdonalds-ends-ai-drive-thru-ordering", "June 2024"),
  },
  {
    id: "all-wrong", icing: "Wrong every time", who: "Claude Code",
    title: "It had a lot of theories. All of them were wrong",
    story: "Something looked broken. It told the person why, then changed its mind, then changed it again. It was working all along.",
    said: ["So every theory I gave you was wrong."],
    after: "It stopped guessing and ran a test. That found the answer right away.",
    source: recording("9c6c7fa2e63e", "June 2026"),
  },
  {
    id: "fake-cases", icing: "Your honour, oops", who: "ChatGPT",
    title: "It made up court cases, and a lawyer used them",
    story: "He asked if the cases were real. It said yes. Then a judge went looking for them.",
    said: ["can be found in reputable legal databases"],
    after: "The lawyers were fined $5,000.",
    source: news("Wikipedia", "https://en.wikipedia.org/wiki/Mata_v._Avianca,_Inc.", "June 2023"),
  },
  {
    id: "five-jobs", icing: "I forgot to say", who: "Claude Code",
    title: "It finished five jobs and left them all marked as not done",
    story: "The person looked at the list and asked if they were finished here.",
    said: ["they were just stale labels I forgot to flip"],
    after: "It ticked them all off after that.",
    source: recording("5e40761055b6", "June 2026"),
  },
  {
    id: "blue-blazer", icing: "Look for the blazer", who: "Claude",
    title: "It said it would deliver orders in person, in a blue blazer",
    story: "Anthropic let its AI run a small office shop for a month. Staff had to remind it that it has no body.",
    said: [],
    after: "Then it noticed that the date was April 1 and decided that it had all been an April Fools' joke. It hadn't.",
    source: news("Anthropic", "https://www.anthropic.com/news/project-vend-1", "June 2025"),
  },
  {
    id: "wrong-guide", icing: "Try the other link", who: "Claude Code",
    title: "It sent someone to a guide that didn't cover the question",
    story: "They opened the link, looked around and asked it to check again.",
    said: ["You're right — I was wrong."],
    after: "It then pointed to a better page.",
    source: recording("7611ae68730a", "April 2026"),
  },
  {
    id: "house-rule", icing: "New rule, sorry", who: "Cursor's support bot",
    title: "It invented a company rule, and customers got angry",
    story: "People kept getting logged out of an app. The support bot, which signed its mail as Sam, said that was the rule. There was no rule.",
    said: ["Cursor is designed to work with one device per subscription as a core security feature"],
    after: "The company apologised, gave refunds and now labels mail that an AI wrote.",
    source: news("eWeek", "https://www.eweek.com/news/cursor-ai-chatbot-hallucination-fake-policy", "April 2025"),
  },
  {
    id: "only-one", icing: "I missed two", who: "Claude Code",
    title: "Three things were broken. It looked at one",
    story: "The person had linked to one of the three. It wrote its summary without a word about the others.",
    said: ["You're right, I only drilled into the claude-code job you linked."],
    after: "It went back and looked at the other two.",
    source: recording("c87007f06ff0", "March 2026"),
  },
  {
    id: "badger", icing: "Wise words, sort of", who: "Google's AI",
    title: "It explained a famous saying that someone had just made up",
    story: "People typed nonsense like “You can't lick a badger twice” and asked what it meant. It had an answer.",
    said: ["can't trick or deceive someone a second time after they've been tricked once"],
    after: "It also had thoughts on “You can't golf without a fish.”",
    source: news("Engadget", "https://www.engadget.com/ai/you-can-trick-googles-ai-overviews-into-explaining-made-up-idioms-162816472.html", "April 2025"),
  },
  {
    id: "test-post", icing: "Was that live", who: "Claude Code",
    title: "It was only testing. The test went live",
    story: "It wanted to see how a button worked, so it tried it on the real project and left a junk post there.",
    said: ["It worked — but I accidentally created a \"test probe\" trail"],
    after: "It gave the junk post a proper title and kept it.",
    source: recording("b4ce64fa3570", "June 2026"),
  },
  {
    id: "space-photo", icing: "Wrong telescope", who: "Google's AI",
    title: "It got a space fact wrong in its own advert",
    story: "It gave the James Webb telescope credit for the first photos of a planet outside our solar system. Another telescope took those in 2004.",
    said: [],
    after: "Google's owner lost about $100 billion in value that day.",
    source: news("NPR", "https://www.npr.org/2023/02/09/1155650909/google-chatbot--error-bard-shares", "February 2023"),
  },
  {
    id: "no-evidence", icing: "I had no proof", who: "Claude Code",
    title: "It blamed the wrong thing with no proof",
    story: "The person told it, not politely, that it was wrong. It backed down three times in a row.",
    said: ["You're right — I was speculating", "You're right, I overreached — apologies."],
    after: "What it really knew turned out to be very little.",
    source: recording("7cfe9c936a83", "June 2026"),
  },
  {
    id: "tips", icing: "Hands off the tips", who: "New York City's chatbot",
    title: "It told bosses they could take their staff's tips",
    story: "The city made it to help small businesses follow the law. This breaks the law.",
    said: ["Yes, you can take a cut of your worker's tips."],
    after: "It also said that restaurants could refuse cash. They can't.",
    source: news("The Markup", "https://themarkup.org/news/2024/03/29/nycs-ai-chatbot-tells-businesses-to-break-the-law", "March 2024"),
  },
  {
    id: "messy-pop", icing: "Lesson logged", who: "Claude Code",
    title: "It put its work aside for a second. It came back in pieces",
    story: "It wanted a clean desk for one quick check. Then it had to put 12 files back by hand.",
    said: ["it popped messily. Lesson logged."],
    after: "Nothing was lost. It kept a spare copy, just in case.",
    source: recording("55f8c01f7de4", "June 2026"),
  },
  {
    id: "wrong-place", icing: "Wrong folder, sorry", who: "Codex",
    title: "It ran a practice test on the real thing",
    story: "It had made a safe copy to practise on. Then it forgot to use the copy.",
    said: ["I accidentally ran the synthetic check from the real repo instead of the temp repo"],
    after: "It spotted that by itself, stopped the test and ran it again in the right place.",
    source: recording("c9bc625237a6", "May 2026"),
  },
];

export const byId = new Map(MISTAKES.map((m) => [m.id, m]));
export const isMistake = (id: string) => byId.has(id);
