export interface GameItem {
  id: string;
  name: string;
  description: string;
  usable: boolean;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  items?: GameItem[];
  exits: { [direction: string]: string };
}

export interface Choice {
  text: string;
  action: 'move' | 'take' | 'use' | 'examine' | 'talk' | 'answer';
  target?: string;
  nextScene?: number;
  requiresItem?: string;
  givesItem?: string;
  removesItem?: string;
  xpReward?: number;
  isCorrect?: boolean;
  explanation?: string;
  topics?: string[];
}

export interface Scene {
  id: number;
  type: 'location' | 'dialogue' | 'puzzle' | 'completion' | 'ending';
  locationId?: string;
  description?: string[];
  dialogue?: {
    speaker: string;
    text: string;
  }[];
  puzzle?: {
    article: string;
    question: string;
    options: {
      text: string;
      isCorrect: boolean;
      explanation: string;
    }[];
  };
  choices: Choice[];
  xpReward?: number;
  topics?: string[];
  ending?: 'good' | 'bad' | 'neutral';
}

export const locations: Location[] = [
  {
    id: 'desk',
    name: 'আপনার ডেস্ক',
    description: 'আপনার ছোট কাঠের ডেস্ক। উপরে কিছু কাগজপত্র ছড়িয়ে আছে। একটি লাল কলম রাখা আছে।',
    items: [
      { id: 'red_pen', name: 'লাল কলম', description: 'ভুল চিহ্নিত করার জন্য লাল কলম', usable: true }
    ],
    exits: { 'উত্তর': 'editor_office', 'পূর্ব': 'archive', 'দক্ষিণ': 'printing' }
  },
  {
    id: 'editor_office',
    name: 'প্রধান সম্পাদকের অফিস',
    description: 'প্রধান সম্পাদকের বড় অফিস। বুকশেলফে অনেক বই আছে। একটি ব্যাকরণ বই চোখে পড়ে।',
    items: [
      { id: 'grammar_book', name: 'ব্যাকরণ বই', description: 'বাংলা ব্যাকরণের রেফারেন্স বই', usable: true }
    ],
    exits: { 'দক্ষিণ': 'desk' }
  },
  {
    id: 'archive',
    name: 'আর্কাইভ রুম',
    description: 'পুরনো পত্রিকার আর্কাইভ। ধুলো জমে আছে। একটি ফাইল কেবিনেট আছে।',
    items: [
      { id: 'old_newspaper', name: 'পুরনো পত্রিকা', description: 'গত বছরের পত্রিকা - উদাহরণ দেখতে কাজে লাগতে পারে', usable: true }
    ],
    exits: { 'পশ্চিম': 'desk' }
  },
  {
    id: 'printing',
    name: 'প্রিন্টিং প্রেস',
    description: 'প্রিন্টিং প্রেস রুম। মেশিনগুলো চলছে। কাগজের গন্ধ পাওয়া যায়।',
    items: [],
    exits: { 'উত্তর': 'desk' }
  }
];

export const adventureGame: Scene[] = [
  {
    id: 1,
    type: 'location',
    locationId: 'desk',
    description: [
      "রাত ৯টা।",
      "আজ আপনার প্রথম কর্মদিবস।",
      "আপনি আপনার ডেস্কে বসে আছেন। উপরে তিনটি প্রতিবেদন রাখা আছে।",
      "আগামীকালের পত্রিকা ছাপানোর আগে সব প্রতিবেদন ভাষাগতভাবে শুদ্ধ করতে হবে।"
    ],
    choices: [
      { text: "প্রতিবেদনগুলো দেখি", action: 'examine', target: 'reports', nextScene: 2 },
      { text: "লাল কলমটি নিই", action: 'take', target: 'red_pen', givesItem: 'red_pen', xpReward: 5 },
      { text: "প্রধান সম্পাদকের অফিসে যাই", action: 'move', target: 'editor_office', nextScene: 5 },
      { text: "আর্কাইভ রুমে যাই", action: 'move', target: 'archive', nextScene: 6 }
    ]
  },
  {
    id: 2,
    type: 'puzzle',
    puzzle: {
      article: "আজকে দেশের বিভিন্ন জেলায় ভারী বৃষ্টিপাত হইতেছে।",
      question: "এই প্রতিবেদনে ভুলটি কী?",
      options: [
        { text: '"হইতেছে" → "হচ্ছে"', isCorrect: true, explanation: "সঠিক! 'হচ্ছে' হলো প্রমিত বাংলার সঠিক রূপ।" },
        { text: '"আজকে" অপরিবর্তিত রাখব', isCorrect: false, explanation: "ভুল! 'আজকে' শব্দটিও অশুদ্ধ।" },
        { text: "কোন ভুল নেই", isCorrect: false, explanation: "ভুল! দুটি শব্দই সংশোধন করতে হবে।" }
      ]
    },
    choices: [
      { text: "পরবর্তী প্রতিবেদন", action: 'answer', isCorrect: true, nextScene: 3, xpReward: 20, topics: ["বানান"] },
      { text: "আবার চেষ্টা করি", action: 'answer', isCorrect: false, nextScene: 2 }
    ]
  },
  {
    id: 3,
    type: 'puzzle',
    puzzle: {
      article: "বৃষ্টিপাতের ফলে নিচু এলাকায় পানি জমেছে। মানুষ বাড়ি থেকে বের হতে পারছে না।",
      question: "এখানে কোন শব্দটি সঠিক নয়?",
      options: [
        { text: '"নিচু" → "নিম্ন"', isCorrect: true, explanation: "সঠিক! 'নিম্ন' হলো প্রমিত বাংলার সঠিক শব্দ।" },
        { text: '"জমেছে" → "জমিয়েছে"', isCorrect: false, explanation: "ভুল! 'জমেছে' শব্দটি সঠিক।" },
        { text: "কোন ভুল নেই", isCorrect: false, explanation: "ভুল! 'নিচু' শব্দটি সংশোধন করতে হবে।" }
      ]
    },
    choices: [
      { text: "পরবর্তী প্রতিবেদন", action: 'answer', isCorrect: true, nextScene: 4, xpReward: 20, topics: ["শুদ্ধ শব্দচয়ন"] },
      { text: "আবার চেষ্টা করি", action: 'answer', isCorrect: false, nextScene: 3 }
    ]
  },
  {
    id: 4,
    type: 'puzzle',
    puzzle: {
      article: "গতকাল আমাদের স্কুল ও কলেজের মধ্যে একটি প্রীতি ফুটবল খেলা অনুষ্ঠিত হলো। খেলায় দুই দলই সমান যুদ্ধ করে।",
      question: "এখানে কোন শব্দটি সঠিক নয়?",
      options: [
        { text: '"সমান যুদ্ধ" → "সমান লড়াই"', isCorrect: true, explanation: "সঠিক! খেলাধুলার প্রসঙ্গে 'যুদ্ধ' শব্দ ব্যবহার করা যায় না।" },
        { text: '"প্রীতি ফুটবল" → "প্রীতির ফুটবল"', isCorrect: false, explanation: "ভুল! 'প্রীতি ফুটবল' শব্দটি সঠিক।" },
        { text: "কোন ভুল নেই", isCorrect: false, explanation: "ভুল! 'সমান যুদ্ধ' শব্দটি সঠিক নয়।" }
      ]
    },
    choices: [
      { text: "সব প্রতিবেদন সম্পন্ন", action: 'answer', isCorrect: true, nextScene: 1, xpReward: 20, topics: ["শুদ্ধ শব্দচয়ন"] },
      { text: "আবার চেষ্টা করি", action: 'answer', isCorrect: false, nextScene: 4 }
    ]
  },
  {
    id: 5,
    type: 'dialogue',
    dialogue: [
      { speaker: "প্রধান সম্পাদক", text: "আহা! তুমি এসেছ। ভালো হলো।" },
      { speaker: "প্রধান সম্পাদক", text: "আমার বুকশেলফে একটি ব্যাকরণ বই আছে। সেটি তোমার কাজে লাগতে পারে।" },
      { speaker: "প্রধান সম্পাদক", text: "মনে রেখো, আগামীকাল সকাল ৬টার মধ্যে সব প্রতিবেদন শুদ্ধ করতে হবে।" }
    ],
    choices: [
      { text: "ব্যাকরণ বইটি নিই", action: 'take', target: 'grammar_book', givesItem: 'grammar_book', xpReward: 10 },
      { text: "সাহায্যের জন্য জিজ্ঞেস করি", action: 'talk', target: 'editor', nextScene: 8 },
      { text: "ডেস্কে ফিরে যাই", action: 'move', target: 'desk', nextScene: 1 }
    ]
  },
  {
    id: 6,
    type: 'location',
    locationId: 'archive',
    description: [
      "আর্কাইভ রুমে ধুলো জমে আছে।",
      "ফাইল কেবিনেটে অনেক পুরনো পত্রিকা রাখা আছে।",
      "একটি পুরনো পত্রিকা টেবিলে পড়ে আছে।"
    ],
    choices: [
      { text: "পুরনো পত্রিকাটি দেখি", action: 'examine', target: 'old_newspaper', nextScene: 7 },
      { text: "পুরনো পত্রিকাটি নিই", action: 'take', target: 'old_newspaper', givesItem: 'old_newspaper', xpReward: 5 },
      { text: "ডেস্কে ফিরে যাই", action: 'move', target: 'desk', nextScene: 1 }
    ]
  },
  {
    id: 7,
    type: 'puzzle',
    puzzle: {
      article: "সরকার জনগণের কল্যাণে বিভিন্ন পদক্ষেপ গ্রহণ করেছে। শিক্ষা খাতে বরাদ্দ বৃদ্ধি পাইয়াছে।",
      question: "এখানে কোন শব্দটি সঠিক নয়?",
      options: [
        { text: '"পাইয়াছে" → "পেয়েছে"', isCorrect: true, explanation: "সঠিক! 'পাইয়াছে' শব্দটি অশুদ্ধ।" },
        { text: '"গ্রহণ করেছে" → "গ্রহন করেছে"', isCorrect: false, explanation: "ভুল! 'গ্রহণ' শব্দটি সঠিক।" },
        { text: "কোন ভুল নেই", isCorrect: false, explanation: "ভুল! 'পাইয়াছে' শব্দটি সংশোধন করতে হবে।" }
      ]
    },
    choices: [
      { text: "ডেস্কে ফিরে যাই", action: 'answer', isCorrect: true, nextScene: 1, xpReward: 15, topics: ["বানান"] },
      { text: "আবার চেষ্টা করি", action: 'answer', isCorrect: false, nextScene: 7 }
    ]
  },
  {
    id: 8,
    type: 'dialogue',
    dialogue: [
      { speaker: "প্রধান সম্পাদক", text: "সাহায্য চেয়েছ? ভালো কথা।" },
      { speaker: "প্রধান সম্পাদক", text: "কিন্তু মনে রেখো, আমি সরাসরি উত্তর দেব না।" },
      { speaker: "প্রধান সম্পাদক", text: "তোমাকে নিজেই চিন্তা করতে হবে। আমি শুধু ইঙ্গিত দেব।" }
    ],
    choices: [
      { text: "ব্যাকরণ বই আছে কি?", action: 'talk', target: 'editor', nextScene: 9 },
      { text: "আর্কাইভে যাওয়া উচিত?", action: 'talk', target: 'editor', nextScene: 10 },
      { text: "ডেস্কে ফিরে যাই", action: 'move', target: 'desk', nextScene: 1 }
    ]
  },
  {
    id: 9,
    type: 'dialogue',
    dialogue: [
      { speaker: "প্রধান সম্পাদক", text: "হ্যাঁ, আমার বুকশেলফে একটি ব্যাকরণ বই আছে।" },
      { speaker: "প্রধান সম্পাদক", text: "সেটি তুলে নাও। সেখানে অনেক নিয়ম দেওয়া আছে।" }
    ],
    choices: [
      { text: "ব্যাকরণ বইটি নিই", action: 'take', target: 'grammar_book', givesItem: 'grammar_book', xpReward: 10, nextScene: 5 },
      { text: "অন্য প্রশ্ন জিজ্ঞেস করি", action: 'talk', target: 'editor', nextScene: 8 }
    ]
  },
  {
    id: 10,
    type: 'dialogue',
    dialogue: [
      { speaker: "প্রধান সম্পাদক", text: "আর্কাইভ? ভালো চিন্তা করেছ।" },
      { speaker: "প্রধান সম্পাদক", text: "সেখানে পুরনো পত্রিকা আছে। উদাহরণ দেখতে পারবে।" }
    ],
    choices: [
      { text: "আর্কাইভে যাই", action: 'move', target: 'archive', nextScene: 6 },
      { text: "অন্য প্রশ্ন জিজ্ঞেস করি", action: 'talk', target: 'editor', nextScene: 8 }
    ]
  },
  {
    id: 11,
    type: 'location',
    locationId: 'printing',
    description: [
      "প্রিন্টিং প্রেস রুমে মেশিনগুলো চলছে।",
      "কাগজের গন্ধ পাওয়া যায়।",
      "একজন কর্মী এসে বললেন:",
      '"স্যার, প্রতিবেদনগুলো কখন দেবেন? আমাদের তাড়া আছে।"'
    ],
    choices: [
      { text: "একটু সময় দিন", action: 'talk', target: 'worker', nextScene: 12 },
      { text: "ডেস্কে ফিরে যাই", action: 'move', target: 'desk', nextScene: 1 }
    ]
  },
  {
    id: 12,
    type: 'dialogue',
    dialogue: [
      { speaker: "কর্মী", text: "ঠিক আছে, কিন্তু বেশিক্ষণ দেওয়া যাবে না।" },
      { speaker: "কর্মী", text: "সকাল ৬টার মধ্যে দিতে হবে।" }
    ],
    choices: [
      { text: "ডেস্কে ফিরে যাই", action: 'move', target: 'desk', nextScene: 1 }
    ]
  },
  {
    id: 13,
    type: 'puzzle',
    puzzle: {
      article: "সরকার জনগণের কল্যাণে বিভিন্ন পদক্ষেপ গ্রহণ করেছে। শিক্ষা খাতে বরাদ্দ বৃদ্ধি পেয়েছে। এটি একটি সুখবর আমাদের জন্য।",
      question: "শেষ বাক্যে কোন কারক ব্যবহৃত হয়েছে?",
      options: [
        { text: "কর্তা কারক", isCorrect: false, explanation: "ভুল! 'আমাদের' এখানে কর্তা কারক নয়।" },
        { text: "সম্প্রদান কারক", isCorrect: true, explanation: "সঠিক! 'আমাদের' এখানে সম্প্রদান কারক।" },
        { text: "কর্ম কারক", isCorrect: false, explanation: "ভুল! এখানে কর্ম কারক নেই।" }
      ]
    },
    choices: [
      { text: "পরবর্তী প্রশ্ন", action: 'answer', isCorrect: true, nextScene: 14, xpReward: 15, topics: ["কারক"] },
      { text: "আবার চেষ্টা করি", action: 'answer', isCorrect: false, nextScene: 13 }
    ]
  },
  {
    id: 14,
    type: 'puzzle',
    puzzle: {
      article: "সরকার জনগণের কল্যাণে বিভিন্ন পদক্ষেপ গ্রহণ করেছে। শিক্ষা খাতে বরাদ্দ বৃদ্ধি পেয়েছে। এটি একটি সুখবর আমাদের জন্য। আমাদের এটি গ্রহণ করা উচিত।",
      question: "এই প্রবন্ধে কোন ধরনের সমাস ব্যবহৃত হয়েছে?",
      options: [
        { text: '"সুখবর" - দ্বন্দ্ব সমাস', isCorrect: false, explanation: "ভুল! 'সুখবর' দ্বন্দ্ব সমাস নয়।" },
        { text: '"সুখবর" - তৎপুরুষ সমাস', isCorrect: true, explanation: "সঠিক! 'সুখবর' একটি তৎপুরুষ সমাস।" },
        { text: '"সুখবর" - কর্মধারয় সমাস', isCorrect: false, explanation: "ভুল! 'সুখবর' কর্মধারয় সমাস নয়।" }
      ]
    },
    choices: [
      { text: "সব প্রশ্ন সম্পন্ন", action: 'answer', isCorrect: true, nextScene: 15, xpReward: 15, topics: ["সমাস"] },
      { text: "আবার চেষ্টা করি", action: 'answer', isCorrect: false, nextScene: 14 }
    ]
  },
  {
    id: 15,
    type: 'completion',
    description: [
      "আপনি সব প্রতিবেদন সংশোধন করেছেন।",
      "এখন প্রিন্টিং প্রেসে যেতে হবে।"
    ],
    choices: [
      { text: "প্রিন্টিং প্রেসে যাই", action: 'move', target: 'printing', nextScene: 16 }
    ],
    xpReward: 50,
    topics: ["বানান", "কারক", "সমাস"]
  },
  {
    id: 16,
    type: 'dialogue',
    dialogue: [
      { speaker: "কর্মী", text: "ধন্যবাদ! প্রতিবেদনগুলো পেয়েছি।" },
      { speaker: "কর্মী", text: "এখন আমরা ছাপা শুরু করব।" }
    ],
    choices: [
      { text: "প্রধান সম্পাদকের কাছে যাই", action: 'move', target: 'editor_office', nextScene: 17 }
    ]
  },
  {
    id: 17,
    type: 'ending',
    ending: 'good',
    dialogue: [
      { speaker: "প্রধান সম্পাদক", text: "অসাধারণ! তুমি সব প্রতিবেদন নিখুঁতভাবে সংশোধন করেছ।" },
      { speaker: "প্রধান সম্পাদক", text: "তোমার কাজের প্রতি আমি সন্তুষ্ট।" },
      { speaker: "প্রধান সম্পাদক", text: "তুমি এখন আমাদের পত্রিকার সহকারী সম্পাদক!" }
    ],
    choices: [],
    xpReward: 100,
    topics: ["সব বিষয়"]
  }
];
