/**
 * Drona's voices: one natural MALE Piper neural voice per language, all from
 * https://huggingface.co/rhasspy/piper-voices (checked against voices.json).
 * Multi-speaker "google" models are pinned to a male speaker by name; the
 * name prefix encodes gender (knm_/gum_ = male, knf_/guf_ = female; Tamil only
 * has taf_ (female) and tag_ speakers, tag_ being the OpenSLR-65 male set).
 */

export type LangCode = 'en' | 'hi' | 'te' | 'ta' | 'kn' | 'ml' | 'gu' | 'es' | 'fr' | 'de' | 'ar' | 'pt' | 'ru' | 'ur';

export interface VoiceInfo {
  /** Piper voice key, e.g. en_US-ryan-medium. */
  key: string;
  /** Path inside the piper-voices repo, without extension. */
  path: string;
  /** Male speaker of a multi-speaker model, by speaker_id_map name. */
  speaker?: string;
  /** Approximate .onnx size in MB (for the progress text when no content-length). */
  mb: number;
  /** Dataset license from the voice's MODEL_CARD. */
  license: string;
}

export interface Language {
  code: LangCode;
  /** Name in the language itself, shown in the picker. */
  native: string;
  english: string;
  /** BCP-47 tag for the Translator API / system voices. */
  bcp47: string;
  /** Unicode script test, used to tell whether a line is really in this language. */
  script?: RegExp;
  rtl?: boolean;
  /** Male system-voice names to prefer when Piper isn't ready yet. */
  systemMale: RegExp;
  voice: VoiceInfo;
}

const HF = (lang: string, region: string, name: string, quality = 'medium') =>
  `${lang}/${region}/${name}/${quality}/${region}-${name}-${quality}`;

export const LANGUAGES: Language[] = [
  {
    code: 'en', native: 'English', english: 'English', bcp47: 'en-US',
    systemMale: /guy|andrew|brian|christopher|eric|roger|ryan|david|mark|steffan|davis|tony|jason|google uk english male/i,
    voice: { key: 'en_US-ryan-medium', path: HF('en', 'en_US', 'ryan'), mb: 63, license: 'CC BY-NC-SA 4.0 (RyanSpeech)' },
  },
  {
    code: 'hi', native: 'हिन्दी', english: 'Hindi', bcp47: 'hi', script: /[ऀ-ॿ]/,
    systemMale: /madhur|hemant|prabhat|aarav|kunal/i,
    voice: { key: 'hi_IN-rohan-medium', path: HF('hi', 'hi_IN', 'rohan'), mb: 63, license: 'IIT Madras IndicTTS license (Hindi Mono Male)' },
  },
  {
    code: 'te', native: 'తెలుగు', english: 'Telugu', bcp47: 'te', script: /[ఀ-౿]/,
    systemMale: /mohan|chitra?n?|telugu.*male/i,
    voice: { key: 'te_IN-venkatesh-medium', path: HF('te', 'te_IN', 'venkatesh'), mb: 64, license: 'CC-BY-4.0 (IndicVoices-R)' },
  },
  {
    code: 'ta', native: 'தமிழ்', english: 'Tamil', bcp47: 'ta', script: /[஀-௿]/,
    systemMale: /valluvar|tamil.*male/i,
    voice: { key: 'ta_IN-google-medium', path: HF('ta', 'ta_IN', 'google'), speaker: 'tag_09162', mb: 77, license: 'CC BY-SA 4.0 (OpenSLR 65)' },
  },
  {
    code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada', bcp47: 'kn', script: /[ಀ-೿]/,
    systemMale: /gagan|kannada.*male/i,
    voice: { key: 'kn_IN-google-medium', path: HF('kn', 'kn_IN', 'google'), speaker: 'knm_02894', mb: 77, license: 'CC BY-SA 4.0 (OpenSLR 79)' },
  },
  {
    code: 'ml', native: 'മലയാളം', english: 'Malayalam', bcp47: 'ml', script: /[ഀ-ൿ]/,
    systemMale: /midhun|malayalam.*male/i,
    voice: { key: 'ml_IN-arjun-medium', path: HF('ml', 'ml_IN', 'arjun'), mb: 63, license: 'IndicTTS Malayalam corpus (see MODEL_CARD)' },
  },
  {
    code: 'gu', native: 'ગુજરાતી', english: 'Gujarati', bcp47: 'gu', script: /[઀-૿]/,
    systemMale: /niranjan|gujarati.*male/i,
    voice: { key: 'gu_IN-google-medium', path: HF('gu', 'gu_IN', 'google'), speaker: 'gum_06799', mb: 77, license: 'CC BY-SA 4.0 (OpenSLR 78)' },
  },
  {
    code: 'es', native: 'Español', english: 'Spanish', bcp47: 'es',
    systemMale: /alvaro|jorge|pablo|raul|dario|tomas|google español/i,
    voice: { key: 'es_ES-davefx-medium', path: HF('es', 'es_ES', 'davefx'), mb: 63, license: 'CC0' },
  },
  {
    code: 'fr', native: 'Français', english: 'French', bcp47: 'fr',
    systemMale: /henri|paul|remy|claude|antoine|jerome|thomas/i,
    voice: { key: 'fr_FR-tom-medium', path: HF('fr', 'fr_FR', 'tom'), mb: 64, license: 'AGPL-3.0 (Tjiho French TTS dataset)' },
  },
  {
    code: 'de', native: 'Deutsch', english: 'German', bcp47: 'de',
    systemMale: /conrad|killian|stefan|florian|ralf|markus/i,
    voice: { key: 'de_DE-thorsten-medium', path: HF('de', 'de_DE', 'thorsten'), mb: 63, license: 'CC0 (Thorsten-Voice)' },
  },
  {
    code: 'ar', native: 'العربية', english: 'Arabic', bcp47: 'ar', script: /[؀-ۿ]/, rtl: true,
    systemMale: /hamed|naayf|shakir|taim|hamdan|omar|fahed/i,
    voice: { key: 'ar_JO-kareem-medium', path: HF('ar', 'ar_JO', 'kareem'), mb: 63, license: 'See MODEL_CARD (arabicttstrain)' },
  },
  {
    code: 'pt', native: 'Português', english: 'Portuguese', bcp47: 'pt',
    systemMale: /antonio|daniel|duarte|faber|helio/i,
    voice: { key: 'pt_BR-faber-medium', path: HF('pt', 'pt_BR', 'faber'), mb: 63, license: 'CC0' },
  },
  {
    code: 'ru', native: 'Русский', english: 'Russian', bcp47: 'ru', script: /[Ѐ-ӿ]/,
    systemMale: /dmitry|pavel|nikita/i,
    voice: { key: 'ru_RU-dmitri-medium', path: HF('ru', 'ru_RU', 'dmitri'), mb: 63, license: 'CC0' },
  },
  {
    code: 'ur', native: 'اردو', english: 'Urdu', bcp47: 'ur', script: /[؀-ۿ]/, rtl: true,
    systemMale: /asad|salman|urdu.*male/i,
    voice: { key: 'ur_PK-fasih-medium', path: HF('ur', 'ur_PK', 'fasih'), mb: 65, license: 'MIT' },
  },
];

export const languageFor = (code: string): Language => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!;

export const HF_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
