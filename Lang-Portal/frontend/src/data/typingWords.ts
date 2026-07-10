/**
 * typingWords.ts — everyday Bengali word bank for the Typing Tutor game.
 *
 * Six tiers, graded short → long / conjunct-heavy, mapped 1:1 onto the
 * game's six difficulty levels (see LEVELS in TypingTutorPlay.tsx). The
 * player types the Bengali word shown — plain typing/spelling practice, not
 * grammar terminology. All spellings are standard প্রমিত বাংলা.
 */

export interface TypingWord {
  bengali: string;
}

function tier(words: string[]): TypingWord[] {
  return words.map((bengali) => ({ bengali }));
}

// Tier 1 — short, simple, no conjuncts.
const TIER_1 = tier([
  'চা', 'বই', 'ঘর', 'জল', 'ফল', 'মন', 'রাত', 'দিন', 'গান', 'মেঘ',
  'মাছ', 'দুধ', 'ভাত', 'নাক', 'কান', 'চুল', 'গাল', 'শীত', 'গরম', 'আম',
]);

// Tier 2 — everyday nouns, still no conjuncts.
const TIER_2 = tier([
  'নদী', 'ফুল', 'পাখি', 'গাছ', 'চাঁদ', 'আলো', 'হাসি', 'চোখ', 'হাত', 'পথ',
  'তারা', 'কাগজ', 'বালিশ', 'আয়না', 'পুকুর', 'কলা', 'দরজা', 'বোতল', 'চশমা', 'সাবান',
]);

// Tier 3 — longer, a few light conjuncts (ষ্ট, ন্ধ, ষ্ণ…).
const TIER_3 = tier([
  'আকাশ', 'বৃষ্টি', 'সকাল', 'বাড়ি', 'রাস্তা', 'বন্ধু', 'খেলা', 'ছবি', 'রঙিন', 'শীতল',
  'বিকাল', 'সন্ধ্যা', 'দুপুর', 'পরিবার', 'মিষ্টি', 'কমলা', 'আঙুর', 'তাজা', 'মজা', 'উৎসব',
]);

// Tier 4 — conjunct-heavy (স্ব, ন্দ, ক্ষ, র্ণ…).
const TIER_4 = tier([
  'নৌকা', 'সূর্য', 'পাহাড়', 'সমুদ্র', 'বাগান', 'স্বপ্ন', 'মধুর', 'আনন্দ', 'শৈশব', 'প্রদীপ',
  'বিদ্যালয়', 'পরীক্ষা', 'উদ্যান', 'সংসার', 'দক্ষিণ', 'পশ্চিম', 'পূর্ণিমা', 'তৃষ্ণা', 'ক্ষুধা', 'গ্রীষ্ম',
]);

// Tier 5 — longer, poetic / abstract vocabulary.
const TIER_5 = tier([
  'ভালোবাসা', 'স্মৃতি', 'প্রজাপতি', 'বসন্ত', 'জোছনা', 'কাশফুল', 'নীলাকাশ', 'ঝরনা', 'দিগন্ত', 'শিউলি',
  'সৌন্দর্য', 'বিশ্বাস', 'অনুভূতি', 'কল্পনা', 'ইচ্ছা', 'প্রকৃতি', 'নির্জন', 'শান্তি', 'মমতা', 'কুয়াশা',
]);

// Tier 6 — long compound / cultural words, the hardest tier.
const TIER_6 = tier([
  'বাংলাদেশ', 'স্বাধীনতা', 'রবীন্দ্রনাথ', 'শরৎকাল', 'গ্রামবাংলা', 'নদীমাতৃক', 'সোনালি', 'বৃষ্টিভেজা', 'মেঘলা', 'ভোরবেলা',
  'বিশ্ববিদ্যালয়', 'স্বদেশপ্রেম', 'প্রাণবন্ত', 'প্রিয়জন', 'মুক্তিযুদ্ধ', 'সংস্কৃতি', 'ঐতিহ্যবাহী', 'জাতীয়তাবাদ', 'ভাষাশহীদ', 'একুশে',
]);

export const TYPING_WORD_TIERS: TypingWord[][] = [
  TIER_1, TIER_2, TIER_3, TIER_4, TIER_5, TIER_6,
];

// Emergency fallback only — used if a tier array is ever empty/misconfigured.
export const FALLBACK_TYPING_WORDS: TypingWord[] = tier(['চা', 'বই', 'ঘর', 'জল', 'ফল']);

export function getWordsForLevel(level: number): TypingWord[] {
  const index = Math.min(Math.max(level - 1, 0), TYPING_WORD_TIERS.length - 1);
  const words = TYPING_WORD_TIERS[index];
  return words && words.length > 0 ? words : FALLBACK_TYPING_WORDS;
}
