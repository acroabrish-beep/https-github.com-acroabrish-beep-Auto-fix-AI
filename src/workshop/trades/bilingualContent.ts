import type { ComponentId, PracticalStep, PracticalTask, WorkshopComponentMeta } from './types';
import { amComponentName } from './bilingualTerms';

type StepTranslation = Pick<
  PracticalStep,
  | 'titleAm'
  | 'instructionAm'
  | 'hintAm'
  | 'safetyNoteAm'
  | 'expectedFeedbackAm'
  | 'wrongToolFeedbackAm'
>;

type ComponentTranslation = Pick<
  WorkshopComponentMeta,
  'nameAm' | 'functionSummaryAm' | 'practicalExplanationAm' | 'inspectionTipsAm'
>;

/**
 * Curated Amharic content layered on top of the built-in English workshop
 * data. Missing entries gracefully fall back to English, so more languages
 * or modules can be added without touching the main automotive dataset.
 */
export const AM_COMPONENT_CONTENT: Partial<Record<ComponentId, ComponentTranslation>> = {
  hood: {
    nameAm: amComponentName('hood'),
    functionSummaryAm: 'የሞተርንና የፊት ክፍሎችን ከተበከለ አየር፣ ውሃና ጎዳና ቆሻሻ ይከላከላል።',
    practicalExplanationAm:
      'ካፖርቱን ለመክፈት በመጀመሪያ ተሽከርካሪው ተቆልፎና ሞተሩ ቀዝቅዞ መሆኑን ያረጋግጡ። ከዚያ የካፖርት መወጠሪያውን ይለቁ፣ ዱላውን ይያዙና ቀስ በቀስ ይክፈቱ።',
    inspectionTipsAm: 'ማጠፊያው (hinge)፣ መወጠሪያውና የመያዣ ዱላው ላይ ያለውን መልበስ ይመርምሩ።',
  },
  engine_block: {
    nameAm: amComponentName('engine_block'),
    functionSummaryAm: 'የሲሊንደሮችን፣ ፒስቶኖችንና ክራንክሻፍትን የሚይዝ የሞተር ዋና አካል ነው።',
    practicalExplanationAm:
      'ብሎኩ የሞተሩ አጽም ነው፤ የቃጠሎ ግፊትንና የማሽከርከሪያ ኃይልን ይቀበላል። ሲመረምሩ የዘይት መፍሰሻዎችን፣ ስንጥቆችንና የመገጣጠሚያ ቦልቶችን ያረጋግጡ።',
    inspectionTipsAm: 'ከብሎኩ ዙሪያ የዘይት ወይም የቀዘቀዣ ፈሳሽ መፍሰስ መኖሩን ይፈትሹ።',
  },
  valve_cover: {
    nameAm: amComponentName('valve_cover'),
    functionSummaryAm: 'የቫልቭ ስራውን የሚሸፍንና የዘይት መርጨትን የሚቆጣጠር ክዳን ነው።',
    practicalExplanationAm:
      'ክዳኑን ሲያስወግዱ የቫልቭ ስፕሪንጎችንና ሮከር አርሞችን ማየት ይችላሉ። ጋስኬቱን በየጊዜው ይቀይሩ፤ ቦልቶቹን በተቃራኒ አቅጣጫ በተከታታይ ያጥብቁ።',
    inspectionTipsAm: 'የዘይት መፍሰስ፣ የተሰነጠቀ ጋስኬትና የተጠጉ የቦልት ጫፎች ይመርምሩ።',
  },
  pistons: {
    nameAm: amComponentName('pistons'),
    functionSummaryAm: 'የቃጠሎ ግፊትን ወደ መስመራዊ እንቅስቃሴ የሚቀይሩ ክፍሎች ናቸው።',
    practicalExplanationAm:
      'ፒስቶኖች በ4-ስትሮክ ዑደት (መሳብ፣ መጨመቅ፣ መቀጣጠል፣ ማስወጣት) ውስጥ ወደላይና ወደታች ይንቀሳቀሳሉ። የቀለበት (ring) ልብስና የሲሊንደር ግድግዳ ሁኔታን ይመርምሩ።',
    inspectionTipsAm: 'በሲሊንደር ግድግዳ ላይ ስክራች፣ የዘይት መብላትና የፒስቶን ስለት ምልክቶችን ይፈልጉ።',
  },
  crankshaft: {
    nameAm: amComponentName('crankshaft'),
    functionSummaryAm: 'የፒስቶኖችን መስመራዊ እንቅስቃሴ ወደ ማሽከርከር ኃይል ይቀይራል።',
    practicalExplanationAm:
      'ክራንክሻፍት በፍላይዊልና በትራንስሚሽን በኩል ኃይሉን ወደ ጎማዎች ያስተላልፋል። የመሸከሚያ (bearing) ክሊራንስና የዘይት መተላለፊያዎችን ያረጋግጡ።',
    inspectionTipsAm: 'የመሽከርከሪያ ጫፍ መጫወት (end play)፣ ድምጽና የዘይት መፍሰስ ይመርምሩ።',
  },
  valves: {
    nameAm: amComponentName('valves'),
    functionSummaryAm: 'የአየርና ነዳጅ ድብልቅ እንዲገባና የጭስ ጋዝ እንዲወጣ የሚከፍቱና የሚዘጉ ናቸው።',
    practicalExplanationAm:
      'የመሳብ (intake) ቫልቭ በሚከፈትበት ጊዜ ድብልቁ ወደ ሲሊንደር ይገባል፤ የማስወጫ (exhaust) ቫልቭ የተቃጠለውን ጋዝ ያስወጣል። የቫልቭ ክሊራንስና የዝግ ጫፍ ሁኔታውን ይመርምሩ።',
    inspectionTipsAm: 'የቫልቭ ክሊራንስ፣ የስፕሪንግ ሁኔታና የዝግ አገጣጠም መልበስ ይፈትሹ።',
  },
  spark_plugs: {
    nameAm: amComponentName('spark_plugs'),
    functionSummaryAm: 'በተጨመቀው የአየርና ነዳጅ ድብልቅ ውስጥ ብልጭታ ፈጥረው ቃጠሎን ያቀጣጥላሉ።',
    practicalExplanationAm:
      'የፕላጉ ክፍተት (gap) እና የመታጠቢያ ሁኔታ የሞተርን ስራ በቀጥታ ይጎዳሉ። ሲቀይሩ ሞተሩ ቀዝቅዞ መሆኑን ያረጋግጡ፤ ፕላጁን በቶርክ ሬንች በተገለጸው ኃይል ያጥብቁ።',
    inspectionTipsAm: 'የኤሌክትሮድ መልበስ፣ የዘይት/ካርቦን መጨመርና የተሰነጠቀ ሸካራን ይመርምሩ።',
  },
  oil_filler_cap: {
    nameAm: amComponentName('oil_filler_cap'),
    functionSummaryAm: 'የዘይት መሙያውን የሚዘጋና የክራንክኬስ እንቅስቃሴን እንዳይወጣ የሚከላከል ክዳን ነው።',
    practicalExplanationAm:
      'ዘይት ከመስጠትዎ በፊት ክዳኑን ይክፈቱ፤ ከጨረሱ በኋላ በእጅ በደንብ ያጥብቁ። የጎማ ማህተሙ መልበስን ይመርምሩ።',
    inspectionTipsAm: 'የክዳን ጎማ ማህተም መሰንጠቅና የዘይት መፍሰስ ይፈትሹ።',
  },
  oil_dipstick: {
    nameAm: amComponentName('oil_dipstick'),
    functionSummaryAm: 'የሞተሩን የዘይት መጠንና ሁኔታ ለመለካት የሚያገለግል ዱላ ነው።',
    practicalExplanationAm:
      'ሞተሩ ቀዝቅዞ በአግድም ቦታ ላይ ሲሆን ዱላውን አውጥተው ያጽዱ፣ መልሰው ያስገቡና ከዚያ ያንብቡ። በMIN እና MAX መካከል መሆን አለበት።',
    inspectionTipsAm: 'የዘይቱ ቀለም (ጥቁር/ወተት ያለ) እና መጠኑን ይመርምሩ።',
  },
  oil_filter: {
    nameAm: amComponentName('oil_filter'),
    functionSummaryAm: 'በዘይት ውስጥ ያሉ የብረት ቁርጥራጮችንና ቆሻሻን የሚያጣራ ማጣሪያ ነው።',
    practicalExplanationAm:
      'አዲሱን ማጣሪያ ከመግጠምዎ በፊት የጎማ ማህተሙን በንጹህ ዘይት ይቀቡ፤ በእጅ ብቻ ያጥብቁ (ከ3/4 ማዞሪያ አይበልጥ)። የቆዩት ማህተም በሞተሩ ላይ እንዳልተለጠፈ ያረጋግጡ።',
    inspectionTipsAm: 'የተጣበቀ ጎማ፣ መፍሰስና የተበላሸ ማጣሪያ ሰብሳቢ ይመርምሩ።',
  },
  oil_drain_plug: {
    nameAm: amComponentName('oil_drain_plug'),
    functionSummaryAm: 'የተጠቀመው ዘይት እንዲወጣ የሚከፈት የዘይት ማጠራቀሚያ መዝጊያ ነው።',
    practicalExplanationAm:
      'ዘይት ሲወጣ መዝጊያውንና የመዳብ ማህተሙን ይቀይሩ፤ ከዚያ በቶርክ ሬንች 35 Nm ያጥብቁ። በጣም ማጠብ የአሉሚኒየም ክርን ሊያበላሽ ይችላል።',
    inspectionTipsAm: 'የመዳብ ማህተም መልበስና የዘይት መፍሰስ ይመርምሩ።',
  },
  battery: {
    nameAm: amComponentName('battery'),
    functionSummaryAm: 'ለስታርተር፣ ለኢግኒሽንና ለኤሌክትሮኒክ ስርዓቶች የኤሌክትሪክ ኃይል ያከማቻል።',
    practicalExplanationAm:
      'ባትሪው በ12.6V አካባቢ ሲያረፍ ጤናማ ነው፤ በሚነዳበት ጊዜ ከ13.5–14.7V መሆን አለበት። አሉታዊ ተርሚናሉን መጀመሪያ ያላቅቁ፤ ሲገጥሙ ደግሞ በመጨረሻ ያገናኙት።',
    inspectionTipsAm: 'የተርሚናል ዝገት፣ የባትሪ ሳጥን መሰንጠቅና የመሸከሚያውን ሁኔታ ይመርምሩ።',
  },
  brake_pads: {
    nameAm: amComponentName('brake_pads'),
    functionSummaryAm: 'በብሬክ ዲስክ ላይ ተጠጥተው ተሽከርካሪውን የሚያቆሙ የፍሪክሽን ክፍሎች ናቸው።',
    practicalExplanationAm:
      'የፓዶች ውፍረት ከ3 mm በታች ሲሆን መቀየር አለበት። ብሬክ ሲሰሩ ተሽከርካሪውን በጃክ ከፍ ያድርጉና ከዚያ በጠንካራ የደህንነት ማስቀመጫ ይደግፉ።',
    inspectionTipsAm: 'የፓድ ውፍረት፣ ያልተመጣጠነ መልበስና የዘይት ብክለት ይመርምሩ።',
  },
  radiator: {
    nameAm: amComponentName('radiator'),
    functionSummaryAm: 'የሞተሩን ሙቀት ወደ አየር በማስተላለፍ ማቀዝቀዣውን ያቀዘቅዛል።',
    practicalExplanationAm:
      'ራዲያተሩ ፈሳሽ የሚያልፍበት የመዳብና የአሉሚኒየም ቱቦዎች አሉት። ፈሳሹን ያረጋግጡ፤ ሞተሩ ሞቅ ብሎ ሳለ ክዳኑን አይክፈቱ።',
    inspectionTipsAm: 'የቀዘቀዣ ፈሳሽ መፍሰስ፣ የተዘበራረቀ ፊንና የተሰነጠቀ ቱቦ ይመርምሩ።',
  },
  alternator: {
    nameAm: amComponentName('alternator'),
    functionSummaryAm: 'በሞተሩ ትርፍ ኃይል ተንቀሳቅሶ ባትሪውን የሚሞላና የኤሌክትሪክ ስርዓቱን የሚያገለግል ጀነሬተር ነው።',
    practicalExplanationAm:
      'አልተርኔተሩ ከ13.5–14.7V መመንጠር አለበት። በሙልቲሜትር የባትሪ ቮልቴጅን በማነፃፀር የቻርጅ ስርዓቱን ይመርምሩ።',
    inspectionTipsAm: 'የቀበቶ ውጥረት፣ የተርሚናል ዝገትና የሪፕል (AC) መጠን ይመርምሩ።',
  },
  obd_port: {
    nameAm: amComponentName('obd_port'),
    functionSummaryAm: 'ስካነር ከሞተር መቆጣጠሪያ (ECU) ጋር እንዲገናኝ የሚያስችል መስኮት ነው።',
    practicalExplanationAm:
      'የOBD-II ፖርት በመንገድ ላይ ከዳሽቦርድ በታች ይገኛል። ስካነሩን አስገብተው ቁልፉን በON ያድርጉ፤ ከዚያ የDTC ኮዶችንና የቀጥታ ውሂብ (live data) ያንብቡ።',
    inspectionTipsAm: 'የፖርቱ ፒኖች መበላሸትና የመሬት ግንኙነት ይመርምሩ።',
  },
};

export const AM_STEP_OVERRIDES: Record<string, StepTranslation> = {
  'oil-1': {
    titleAm: 'የሞተር ክዳን (ካፖርት) ይክፈቱ',
    instructionAm: 'የመመርመሪያ (Inspect) መሣሪያን ይምረጡና የሞተር ክዳኑን ጠቅ በማድረግ የሞተር ክፍሉን ይክፈቱ።',
    hintAm: 'ከታች ባለው የመሣሪያ መደርደሪያ ላይ Inspect (እጅ) ይምረጡ፤ ከዚያ የፊት ካፖርቱን ይጫኑ።',
    safetyNoteAm: 'ተሽከርካሪው በፓርክ/ኒውትራል ላይ መቆሙንና ሞተሩ ለአገልግሎት የቀዘቀዘ መሆኑን ያረጋግጡ።',
    expectedFeedbackAm: 'ካፖርቱ ተከፍቷል! አሁን የዘይት መሙያ ክዳንና ዲፕስቲክን በቀላሉ ማግኘት ይችላሉ።',
    wrongToolFeedbackAm: 'ካፖርቱን በደህንነት ለመክፈት Inspect (እጅ) መሣሪያን ይጠቀሙ።',
  },
  'oil-2': {
    titleAm: 'የዘይት መሙያ ክዳን ያስወግዱ',
    instructionAm: 'ዘይት ከማፍሰስዎ በፊት የክራንክኬስ ግፊትን ለማስወገድ የዘይት መሙያ ክዳኑን በInspect (እጅ) ይክፈቱ።',
    hintAm: 'በDOHC የቫልቭ ክዳን ላይ ያለውን የዘይት መሙያ ክዳን ይጫኑ።',
    safetyNoteAm: 'የላይኛውን ክዳን መክፈት ዘይቱ ያለ መጮህ (glugging) እንዲፈስ ያግዛል።',
    expectedFeedbackAm: 'የዘይት መሙያ ክዳኑ ተወግዶ በአስተማማኝ ቦታ ተቀምጧል።',
    wrongToolFeedbackAm: 'የዘይት መሙያ ክዳኑን በእጅ ለማዞር Inspect (እጅ) ይጠቀሙ።',
  },
  'oil-3': {
    titleAm: 'ተሽከርካሪውን በሃይድሮሊክ ሊፍት ያንሱ',
    instructionAm: 'የሃይድሮሊክ ሊፍት (ጃክ) መሣሪያን ይምረጡና የሞተር ብሎኩን ወይም የታችኛውን ክፍል ጠቅ በማድረግ ተሽከርካሪውን ያንሱ።',
    hintAm: 'ከታች ባለው የመሣሪያ ዝርዝር ውስጥ "Hydraulic Lift" ይምረጡ፤ ከዚያ የመኪናውን አካል ወይም ሞተሩን ይጫኑ።',
    safetyNoteAm: 'በተነሳ ተሽከርካሪ ስር ከመግባትዎ በፊት ሁልጊዜ የሜካኒካል ደህንነት መቆለፊያዎችን ያስገቡ።',
    expectedFeedbackAm: 'የ2-ፖስት ሊፍት ተሰርቷል! ተሽከርካሪው ተነስቶ የዘይት መያዣ በስር ተቀምጧል።',
    wrongToolFeedbackAm: 'ተሽከርካሪውን በደህንነት ለማንሳት መጀመሪያ የሃይድሮሊክ ሊፍት መሣሪያን ይምረጡ።',
  },
  'oil-4': {
    titleAm: 'የቆየውን ዘይት ያፍስሱ (የመዝጊያ ቁልፍ ያስወግዱ)',
    instructionAm: 'ከሞተሩ ስር ያለውን የዘይት ማጠራቀሚያ መዝጊያ በሶኬት ቁልፍ ይክፈቱና የተጠቀመውን ዘይት ያፍስሱ።',
    hintAm: 'ካስፈለገ ወደ Undercarriage (የታችኛው እይታ) ይቀይሩ፤ ሶኬት ቁልፍ ይምረጡና በዘይት ሳጥኑ ስር ያለውን የመዳብ መዝጊያ ይጫኑ።',
    safetyNoteAm: 'የተጠቀመውን ዘይት በሙሉ ለመያዝ መያዣውን በትክክል ያስቀምጡ፤ በመሬት ላይ መፍሰስ የመንሸራተት አደጋ ያመጣል።',
    expectedFeedbackAm: 'የመዝጊያው ቁልፍ ተለቀቀ! የተጠቀመው ጥቁር ዘይት ወደ መያዣው ፈሰሰ።',
    wrongToolFeedbackAm: 'የመዝጊያ ቁልፉን ለማላቀቅ ስፓና/ሶኬት ቁልፍ ይጠቀሙ።',
  },
  'oil-5': {
    titleAm: 'የዘይት ማጣሪያውን ይቀይሩ',
    instructionAm: 'የተዘጋውን ማጣሪያ በሶኬት ቁልፍ ያውጡና አዲሱን በዘይት የተቀባ ማጣሪያ ይገጥሙ።',
    hintAm: 'በሞተሩ ታችኛው ክፍል ላይ ያለውን ብርቱካናማ/ሰማያዊ ማጣሪያ በሶኬት ቁልፍ ይጫኑ።',
    safetyNoteAm: 'አዲሱን ማጣሪያ ከመግጠምዎ በፊት የቆየው የጎማ O-ring በሞተሩ ላይ እንዳልተለጠፈ ሁልጊዜ ያረጋግጡ።',
    expectedFeedbackAm: 'የቆየው ማጣሪያ ተወግዶ አዲሱ በትክክል ተጭኗል!',
    wrongToolFeedbackAm: 'የዘይት ማጣሪያውን ለማውጣትና ለመግጠም ሶኬት/የማጣሪያ ቁልፍ ይምረጡ።',
  },
  'oil-6': {
    titleAm: 'የመዝጊያ ቁልፉን 35 Nm ያጥብቁ',
    instructionAm: 'የተስተካከለውን ቶርክ ሬንች ይምረጡና የዘይት ማስወጫ መዝጊያውን ጠቅ በማድረግ በ35 Nm እንደገና ያጥብቁ።',
    hintAm: 'ከታች ባለው መደርደሪያ "Torque Wrench" ይምረጡና የዘይት መዝጊያውን ይጫኑ።',
    safetyNoteAm: 'በአሉሚኒየም ሳጥን ላይ ከመጠን በላይ ማጠብ ክሩን ያበላሻል፤ የተስተካከለ ቶርክ መጠቀም ይመከራል።',
    expectedFeedbackAm: 'ክሊክ! የመዝጊያ ቁልፉ በ35 Nm ተጠናክሯል።',
    wrongToolFeedbackAm: 'ለመዝጊያው የመጨረሻ ማጠንጠኛ የተስተካከለ ቶርክ ሬንች (የተራ ስፓና ሳይሆን) ይጠቀሙ።',
  },
  'oil-7': {
    titleAm: 'ሊፍቱን ዝቅ ያድርጉና አዲስ 5W-30 ዘይት ይሙሉ',
    instructionAm: 'የዘይት መሙያ ክዳኑን በInspect (እጅ) ጠቅ በማድረግ አዲስ 5W-30 ዘይት ይሙሉና ክዳኑን ይዝጉ።',
    hintAm: 'ወደ Inspect (እጅ) ተመልሰው በቫልቭ ክዳን ላይ ያለውን የዘይት መሙያ ቦታ ይጫኑ።',
    safetyNoteAm: 'ከመሙላትዎ በኋላ በዲፕስቲክ ዘይቱን ያረጋግጡ፤ ሞተሩን ካስነሱ በኋላ መፍሰስ መኖሩን ይመርምሩ።',
    expectedFeedbackAm: 'አዲስ 5W-30 ዘይት ተሞልቶ ክዳኑ ተዘግቷል፤ የዘይት ግፊት ወደ 42 PSI ተመልሷል!',
    wrongToolFeedbackAm: 'ዘይት ለመሙላትና ክዳኑን በእጅ ለማጠብ Inspect (እጅ) ይምረጡ።',
  },
};

export const AM_TASK_TITLES: Record<string, string> = {
  'oil-change': 'የሞተር ዘይትና ማጣሪያ መቀየር',
  'engine-inspection': 'የሞተር መመርመሪያና የ4-ስትሮክ ስራ',
  'spark-plugs': 'የስፓርክ ፕላጎች መቀየር',
  'brake-pads': 'የብሬክ ፓዶች መቀየር',
  'battery-service': 'የባትሪ ምርመራ፣ ማውጣትና መግጠም',
  'overheating-diag': 'የሞተር መጠንቀቅ ምርመራ',
  'suspension-inspect': 'የስስቴመንት ክፍሎች መመርመሪያ',
  'air-filter': 'የአየር ማጣሪያ መቀየር',
  'electrical-faults': 'የኤሌክትሪክ ችግሮች ምርመራ',
};

export function localizeStep(step: PracticalStep, language: string): PracticalStep {
  if (language !== 'am') return step;
  const override = AM_STEP_OVERRIDES[step.id];
  if (!override && !step.titleAm) return step;
  return {
    ...step,
    title: step.titleAm || override?.titleAm || step.title,
    instruction: step.instructionAm || override?.instructionAm || step.instruction,
    hint: step.hintAm || override?.hintAm || step.hint,
    safetyNote: step.safetyNoteAm || override?.safetyNoteAm || step.safetyNote,
    expectedFeedback: step.expectedFeedbackAm || override?.expectedFeedbackAm || step.expectedFeedback,
    wrongToolFeedback:
      step.wrongToolFeedbackAm || override?.wrongToolFeedbackAm || step.wrongToolFeedback,
  };
}

export function localizeComponent(
  meta: WorkshopComponentMeta,
  language: string
): WorkshopComponentMeta {
  if (language !== 'am') return meta;
  const override = AM_COMPONENT_CONTENT[meta.id];
  if (!override) return meta;
  return {
    ...meta,
    name: override.nameAm || meta.name,
    functionSummary: override.functionSummaryAm || meta.functionSummary,
    practicalExplanation: override.practicalExplanationAm || meta.practicalExplanation,
    inspectionTips: override.inspectionTipsAm || meta.inspectionTips,
  };
}

export function localizeTaskTitle(task: PracticalTask, language: string): string {
  return language === 'am' ? AM_TASK_TITLES[task.id] || task.title : task.title;
}

export function hasAmharicContent(step: PracticalStep): boolean {
  return Boolean(AM_STEP_OVERRIDES[step.id]);
}
