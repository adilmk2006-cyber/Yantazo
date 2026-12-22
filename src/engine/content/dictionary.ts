/**
 * The shared dictionary of common English words (ciphers, and later the
 * cryptarithm, word-ladder and word-square families).
 *
 * Headwords: the 2of5core list from Alan Beale's 12dicts (6.0.2) — the words
 * that at least two of five learner's dictionaries flag as the most important
 * for a learner of English — keeping single lowercase words and both spellings
 * where it gives two (colour/color), plus a short original supplement of
 * everyday words it leaves out (animals, household things, places), each
 * confirmed against 12dicts 3of6game: 4739 headwords. Inflections: regular
 * plurals, verb forms and comparatives of those headwords, and a hand list of
 * irregular forms, each kept only when 3of6game also contains it (8014 regular
 * and 159 irregular forms); plus the pronoun I and the days (also plural) and
 * months (25). 12937 words in all. Both 12dicts lists are released to the
 * public domain by their compiler, who asks for this acknowledgement. Rebuilt
 * from those two lists by scripts/build-dictionary.py; edit the script, not
 * this file.
 *
 * Format: one entry per headword, `head/tok/tok`, where each token is an
 * inflected form written as "<letters dropped from the end of the head, if
 * any><letters added>" — e.g. `stop/ped/ping/s` or `try/1ied/1ies/ing`.
 *
 * Membership (`isWord`) uses every word, including the few listed as
 * sensitive: a reading that uses one of them is still a reading, so a
 * uniqueness check must see it. Families that SHOW dictionary words they did
 * not author draw from `displayWords()`, which leaves the sensitive ones out.
 */

const HEADWORDS = `
a abandon/ing/s abandoned ability/1ies able/r/st abolish/ed/es/ing about above abroad absence/s absent/ed/ing/s
absolute/s absolutely absorb/ed/ing/s abstract/ed/ing/s absurd abuse/d/r/s/1ing academic/s accent/ed/ing/s
accept/ed/ing/s acceptable access/ed/es/ing accident/s accidental accidentally accommodation accommodations
accompany/1ied/1ies/ing accord/ed/ing/s account/ed/ing/s accountant/s accuracy accurate accuse/d/r/s/1ing
ache/d/s/1ing achieve/d/r/s/1ing achievement/s acid/s acknowledge/d/s/1ing acorn/s acquire/d/s/1ing acre/s across
act/ed/ing/s action/ed/ing/s active actively activist/s activity/1ies actor/s actress/es actual actually ad/s
adapt/ed/er/ing/s add/ed/er/ing/s addict/ed/s addiction/s addition/s additional address/ed/es/ing adequate adjective/s
adjust/ed/er/ing/s administration/s admiration admire/d/r/s/1ing admission/s admit/s/ted/ting admittedly
adopt/ed/er/ing/s adoption/s adult/s advance/s/1ing advanced advantage/d/s/1ing adventure/r/s adverb/s advert/s
advertise/d/r/s advertisement/s advertising advice advise/d/r/s/1ing aeroplane/s affair/s affect/ed/ing/s affection/s
afford/ed/ing/s afraid after/s afternoon/s afterward afterwards again against age/ing/s/1ing aged agency/1ies agenda/s
agent/s aggressive ago agree/d/ing/s agreement/s agricultural agriculture ahead aid/ed/es/ing/s aim/ed/ing/s
air/ed/ing/s aircraft airline/r/s airplane/s airport/s alarm/ed/ing/s album/s alcohol/s alcoholic/s alert/ed/ing/s
alike alive all allegation/s alleged allied allow/ed/ing/s allowance/s ally/1ies/ing almost alone along alongside
aloud alphabet/s alphabetical already also alter/ed/ing/s alternative/s although altogether always amaze/s amazed
amazing ambassador/s ambition/s ambitious ambulance/s amid among amount/ed/ing/s amuse/s/1ing amused amusement/s an
analyse/d/s/1ing analysis analyst/s analyze/d/s/1ing ancestor/s anchor/ed/ing/s ancient/s and angel/s anger/ed/ing/s
angle/d/r/s/1ing angry/1ier/1iest animal/s ankle/s anniversary/1ies announce/d/r/s/1ing announcement/s annoy/s annoyed
annoying annual/s another answer/ed/ing/s ant/ed/es/s antique/s anxiety/1ies anxious any anybody anyhow anymore anyone
anything anyway/s anywhere apart apartment/s apologize/d/s/1ing apology/1ies apostrophe/s apparent apparently
appeal/ed/ing/s appear/ed/ing/s appearance/s apple/s application/s apply/1ied/1ies/ing appoint/ed/ing/s appointment/s
appreciate/d/s/1ing appreciation/s approach/ed/es/ing appropriate/d/s/1ing approval/s approve/d/s/1ing
approximate/d/s/1ing approximately apron/s apt architecture/s area/s argue/d/s/1ing argument/s arise/s/1ing arm/ing
armchair/s armed arms army/1ies around arrange/d/r/s/1ing arrangement/s arrest/ed/ing/s arrival/s arrive/d/s/1ing
arrow/s art/s article/d/s artificial artificially artist/es/s artistic as/s ascend/ed/ing/s ashamed aside/s
ask/ed/ing/s asleep aspect/s aspirin/s assault/ed/ing/s assemble/d/r/s/1ing assess/ed/es/ing assessment/s asset/s
assignment/s assist/ed/ing/s assistance assistant/s associate/s/1ing associated association/s assume/d/s/1ing
assumption/s assure/d/s/1ing astonished astonishing astonishment at athlete/s athletic/s atmosphere/s atom/s atomic
attach/es/ing attached attachment/s attack/ed/er/ing/s attempt/ing/s attempted attend/ed/er/ing/s attention/s attic/s
attitude/s attorney/s attract/ed/ing/s attraction/s attractive audience/s aunt/s author/ed/ing/s authority/1ies auto/s
automatic/s automatically automobile/s autumn/s availability available avenue/s average/d/s/1ing avoid/ed/ing/s
await/ed/ing/s awake/d/s/1ing award/ed/ing/s aware away awe/d/s/1ing awful awfully awkward baby/1ied/1ies/ing
back/ed/er/s background/s backing/s backward backwards bacon bacteria bad/der/dest badge/s badger/ed/ing/s badly
bag/ged/ging/s baggage bail/ed/ing/s bake/d/s/1ing baker/s bakery/1ies balance/d/s/1ing ball/ed/ing/s balloon/ed/ing/s
ballot/ed/ing/s ban/es/ned/ner/ning/s band/ed/ing/s bandage/d/s/1ing bang/ed/er/ing/s bank/ed/s banker/s banking
bar/ed/er/es/est/ing/red/ring/s barbecue/d/s/1ing barber/s bare/d/r/s/st/1ing barely bargain/ed/ing/s bark/ed/er/ing/s
barn/s barrel/ed/ing/led/ling/s barrier/s base/r/s/st/1ing baseball/s based basement/s basic/s basically basis
basket/s basketball/s bass/es bat/ed/s/ted/ter/ting bath/ed/er/es/ing/s bathe/d/r/s/1ing bathroom/s battery/1ies
battle/d/s/1ing bay/ed/ing/s be/es beach/ed/es/ing beak/ed/er/s beam/ed/ing/s bean/ed/ing/s bear/er/ing/s
beard/ed/ing/s beat/er/ing/s beautiful beauty/1ies because become/s/1ing bed/ded/ding/s bedroom/s bee/s beef/ed/ing/s
beer/s beetle/d/s/1ing before beg/ged/ging/s begin/ner/s beginning/s behalf behave/d/s/1ing behavior/s behaviour/s
behind/s being/s belief/s/1ves believe/d/r/s/1ing bell/es/s belong/ed/ing/s belongings below belt/ed/ing/s
bench/ed/es/ing bend/er/ing/s beneath beneficial benefit/ed/ing/s/ted/ting beside besides best/ed/ing/s bestseller/s
bet/s/ted/ting better/ed/ing/s between beware beyond bible/s bicycle/d/s/1ing bid/der/ding/ed/es/ing/s
big/ged/ger/gest/ging/s bike/d/r/s/1ing bill/ed/ing/s billion/s bin/ned/ning/s bind/er/ing/s biology bird/s
birth/er/ing/s birthday/s biscuit/s bishop/s bit/es/ing/s bite/s/1ing bitter/est/s bitterly black/ed/er/est/ing/s
blackboard/s blade/s blame/d/s/1ing blank/ed/er/est/ing/s blanket/ed/ing/s blast/ed/ing/s bleed/er/ing/s
blend/ed/er/ing/s blind/ed/er/est/ing/s block/ed/ing/s blond/er/es/est/s blonde/r/s/st blood/ed/ing/s
bloom/ed/er/ing/s blouse/s blow/er/ing/s blue/r/s/st blush/ed/er/es/ing board/ed/er/ing/s boast/ed/ing/s boat/er/ing/s
body/1ies boil/ed/er/s boiling bold/er/est bomb/ed/er/ing/s bond/ed/ing/s bone/d/r/s/1ing bonnet/s bonus/es
book/ed/ing/s bookshelf/1ves bookshop/s boost/ed/er/ing/s boot/ed/ing/s border/ed/ing/s bore/s bored boring born
borrow/ed/er/ing/s boss/ed/es/ing both bother/ed/ing/s bottle/d/r/s/1ing bottom/ed/ing/s bounce/d/r/s/1ing
bound/ed/er/ing/s boundary/1ies bow/ed/er/ing/s bowl/ed/er/ing/s box/ed/er/es/ing boy/s boyfriend/s brain/ed/ing/s
brake/d/s/1ing branch/ed/es/ing brand/ed/ing/s brave/d/r/s/st/1ing bravery bread/ed/ing/s break/er/ing/s breakdown/s
breakfast/ed/ing/s breakthrough/s breast/s breath/ed/er/es/s breathe/d/r/s breathing breed/er/ing/s breeze/d/s/1ing
brick/ed/ing/s bride/s bridge/d/s/1ing brief/ed/er/est/ing/s briefly bright/er/est/s brilliant bring/ing/s
broad/er/est/s broadcast/ed/er/ing/s broadly broken broom/s brother/s brow/s brown/ed/er/est/ing/s browse/d/r/s/1ing
brush/ed/es/ing bubble/d/s/1ing bucket/ed/ing/s budget/ed/ing/s bug/ged/ger/ging/s build/s builder/s building/s bull/s
bullet/s bump/ed/er/ing/s bun/s bunch/ed/es/ing bundle/d/s/1ing burden/ed/ing/s burger/s burglar/s burglary/1ies
burn/ed/er/ing/s burst/ed/ing/s bury/1ied/1ies/ing bus/ed/es/ing/sed/sing bush/ed/es business/es businessman
businesswoman busy/1ied/1ier/1ies/1iest/ing but/s/ted/ting butter/ed/ing/s butterfly/1ies button/ed/ing/s buy/ing/s
buyer/s by/es bye/s cab/er/s cabbage/s cabin/s cabinet/s cable/d/s/1ing cage/d/s/1ing cake/d/s/1ing calculate/d/s/1ing
calculation/s calculator/s calendar/s call/ed/er/ing/s calm/ed/er/est/ing/s camel/s camera/s camp/ed/er/s
campaign/ed/er/ing/s camping campus/es can/ed/es/ing/ned/ning/s canal/s cancel/ed/ing/led/ling/s cancer/s candidate/s
candle/s candy/1ied/1ies cannot canoe/d/ing/s canyon/s cap/ed/er/es/ped/ping/s capable capacity/1ies capital/s
captain/ed/ing/s capture/d/s/1ing car/ed/er/es/s carbon/s card/ed/ing/s cardboard care/d/r/s career/ed/ing/s careful
carefully careless caring carpet/ed/ing/s carrot/s carry/1ied/1ier/1ies/ing cart/ed/ing/s cartoon/s case/d/s/1ing
cash/ed/es/ing cast/er/es/ing/s castle/d/s/1ing casual/s cat/er/s catalog/ed/ing/s catalogue/d/s/1ing catch/er/es/ing
category/1ies catering cathedral/s cattle cause/d/s/1ing cautious cave/d/r/s/1ing cease/d/s/1ing ceasefire/s ceiling/s
celebrate/d/s/1ing celebration/s celebrity/1ies cell/s cellar/s cemetery/1ies cent/s center/ed/ing/s central
centre/d/s/1ing century/1ies cereal/s ceremony/1ies certain certainly certainty/1ies certificate/d/s chain/ed/ing/s
chair/ed/ing/s chairman chalk/ed/ing/s challenge/d/r/s/1ing chamber/s champion/ed/ing/s championship/s
chance/d/r/s/1ing change/d/r/s/1ing channel/ed/ing/led/ling/s chaos chapter/s character/s characteristic/s
characterize/d/s/1ing charge/d/r/s/1ing charity/1ies charm/ed/er/s charming chart/ed/er/ing/s chase/d/r/s/1ing
chat/s/ted/ter/ting cheap/er/est cheat/ed/er/ing/s check/ed/er/ing/s cheek/ed/ing/s cheer/ed/ing/s cheerful cheese/s
chef/s chemical/s chemist/s chemistry cheque/s cherry/1ies chess chest/s chew/ed/ing/s chick/s chicken/ed/ing/s
chief/s child childhood/s childish chill/ed/er/ing/s chimney/s chin/s chip/ped/per/ping/s chocolate/s choice/r/s/st
choir/s choke/d/r/s/1ing choose/s/1ing chop/ped/per/ping/s church/es cigarette/s cinema/s circle/d/s/1ing circular/s
circumstance/s cite/d/s/1ing citizen/s city/1ies civil civilian/s civilization/s claim/ed/ing/s clap/ped/per/ping/s
class/ed/es/ing classic/s classical classify/1ied/1ies/ing classroom/s clause/s clay/s clean/ed/est/ing/s cleaner/s
clear/ed/er/est/ing/s clearly clerk/ed/ing/s clever/er/est click/ed/er/ing/s client/s cliff/s climate/s climb/ed/er/s
climbing clinic/s cloak/ed/ing/s clock/ed/ing/s close/r/s/st/1ing closed closely closet/ed/ing/s cloth/ed/s clothes
clothing cloud/ed/ing/s clover/s clown/ed/ing/s club/bed/ber/bing/s clue/d/ing/s/1ing clumsy/1ier/1iest
cluster/ed/ing/s coach/ed/es/ing coal/s coalition/s coast/ed/er/ing/s coastal coat/ed/ing/s cobweb/bed/s cocoa/s
coconut/s code/d/s/1ing coffee/s coin/ed/ing/s coincidence/s cold/er/est/s collapse/d/s/1ing collar/ed/ing/s
colleague/s collect/ed/ing/s collection/s collective/s college/s colon/s colonel/s color/ed/ing/s colour/ing/s
coloured/s colourful column/s comb/ed/ing/s combat/ed/ing/s/ted/ting combination/s combine/s/1ing combined come/r/s
comedy/1ies comet/s comfort/ed/er/ing/s comfortable coming/s comma/s command/ed/ing/s commander/s comment/ed/ing/s
commentator/s commerce commercial/s commission/ed/ing/s commissioner/s commit/s/ted/ting committee/s common/er/est/s
commonly communicate/d/s/1ing communication/s communicative communist/s community/1ies companion/s company/1ies
comparative/s compare/d/s/1ing comparison/s compass/es compete/d/s/1ing competition/s competitive competitor/s
complain/ed/er/ing/s complaint/s complete/d/s/1ing completely completion/s complex/es complicate/s/1ing complicated
component/s compose/d/r/s/1ing composition/s compound/ed/ing/s comprehensive/s compromise/d/s/1ing compulsory
computer/s concede/d/s/1ing concentrate/d/s/1ing concentration/s concept/s concern/s concerned concerning concert/ed/s
concession/er/s conclude/d/s/1ing conclusion/s concrete/d/s/1ing condemn/ed/ing/s condition/ed/er/ing/s
conduct/ed/ing/s confer/red/ring/s conference/s confess/ed/es/ing confession/s confidence/s confident confine/d/s/1ing
confirm/ed/ing/s confirmation/s conflict/ed/ing/s confront/ed/ing/s confuse/s confused confusing confusion/s
congratulate/d/s/1ing congratulation congratulations congress/es conjunction/s connect/ing/s connected connection/s
conscience/s conscious consciousness/es consent/ed/ing/s consequence/s consequently conservation conservative/s
consider/ed/s considerable considerably consideration/s considering consist/ed/ing/s consistent consonant/s
conspiracy/1ies constant/s constantly constitution/s construct/ed/ing/s construction/s consult/ed/ing/s consultant/s
consume/d/s/1ing consumer/s contact/ed/ing/s contain/ed/ing/s container/s contemporary/1ies content/ed/ing/s
contest/ed/ing/s context/s continent/s continental/s continue/d/s/1ing continuous contract/ed/ing/s contrary
contrast/ed/ing/s contribute/d/s/1ing contribution/s control/ler/ling/s controlled controversial convenience/s
convenient convention/s conventional conversation/s convert/ed/er/ing/s convict/ed/ing/s conviction/s convince/s/1ing
convinced cook/ed/s cooker/s cookie/s cooking cool/ed/er/est/s cooling cooperate/d/s/1ing cooperation cooperative/s
cope/d/s/1ing copper/s copy/1ied/1ier/1ies/ing core/d/s/1ing corn/s corner/ed/ing/s corporate corporation/s
correct/ed/ing/s correspond/ed/ing/s corridor/s cost/ed/ing/s costume/d/r/s/1ing cottage/s/1ing cotton/ed/ing/s
cough/ed/ing/s could council/s counsel/ed/ing/led/ling/s count/ed/ing/s counter/ed/ing/s counterpart/s country/1ies
countryside county/1ies coup/es/s couple/d/s/1ing courage course/d/s/1ing court/ed/ing/s cousin/s cover/ed/ing/s
coverage cow/ed/er/ing/s crab/bed/bing/s crack/ed/er/ing/s cradle/d/s/1ing craft/ed/ing/s crash/ed/es/ing
crayon/ed/ing/s crazy/1ier/1ies/1iest cream/ed/er/ing/s create/d/s/1ing creative/s creature/s credit/ed/ing/s
crew/ed/ing/s cricket/er/ing/s crime/s criminal/s crisis crisp/ed/er/est/ing/s criterion/s critic/s critical
critically criticism/s criticize/d/s/1ing crop/ped/ping/s cross/ed/er/es/est crossing/s crow/ed/ing/s crowd/ing/s
crowded crown/ed/ing/s crucial cruel/er/est cruise/d/r/s/1ing crumb/s crush/ed/er/es/ing cry/1ied/1ier/1ies/ing
cue/d/ing/s/1ing cultural culture/d/s/1ing cup/ped/ping/s cupboard/s cure/d/s/1ing curiosity/1ies curious curiously
curl/ed/er/ing/s curly/1ier/1iest currency/1ies current/s currently curriculum/s curtain/ed/ing/s curve/s/1ing curved
cushion/ed/ing/s custom customer/s customs cut/er/est/s/ter/ting cycle/d/s/1ing cyclist/s dad/s dagger/s daily/1ies
daisy/1ies damage/d/s/1ing damp/ed/er/est/ing/s dance/d/s dancer/s dancing danger/s dangerous dare/d/s/1ing
dark/er/est darkness darling/s dash/ed/es/ing data date/d/s/1ing daughter/s dawn/ed/ing/s day/s daylight/s daytime
dead/er/est deadline/s deadly/1ier/1iest deaf/er/est deal/ing/s dealer/s dear/er/est/s death/s debate/d/r/s/1ing
debt/s debut/ed/ing/s decade/s decay/ed/ing/s deceive/d/r/s/1ing decent decide/d/r/s/1ing decision/s decisive
deck/ed/ing/s declaration/s declare/d/s/1ing decline/d/s/1ing decorate/d/s/1ing decoration/s decorative
decrease/d/s/1ing deep/er/est deeply deer defeat/ed/ing/s defect/ed/ing/s defence/s defend/ed/ing/s defendant/s
defender/s defense/s deficit/s define/d/s/1ing definite definitely definition/s degree/s delay/ed/ing/s
delegate/d/s/1ing delegation/s delete/d/s/1ing deliberate/d/s/1ing deliberately delicate/s delicious delight/ing/s
delighted delightful deliver/ed/ing/s delivery/1ies demand/ed/s demanding democracy/1ies democratic demolish/ed/es/ing
demonstrate/d/s/1ing demonstration/s dense/r/st dental dentist/s deny/1ied/1ier/1ies/ing depart/ed/ing/s department/s
departure/s depend/ed/ing/s dependent/s deposit/ed/ing/s depress/es depressed depressing depression/s deprive/d/s/1ing
depth/s deputy/1ies derive/d/s/1ing descend/ed/ing/s describe/d/s/1ing description/s desert/ed/er/ing/s
deserve/d/s/1ing design/ed/ing/s designer/s desirable desire/d/s/1ing desk/s despair/ed/ing/s desperate desperately
despite destination/s destroy/ed/er/ing/s destruction detail/ing/s detailed detective/s determination/s
determine/r/s/1ing determined develop/er/s developed developing development/s device/s devil/ed/led/s devote/es/s/1ing
devoted dew diagram/ed/ing/med/ming/s dial/ed/ing/s dialogue/s diamond/s diary/1ies dictionary/1ies die/d/s
diet/ed/er/ing/s difference/s different difficult difficulty/1ies dig/est/ger/ging/s digital dilemma/s dimension/s
dinner/s dinosaur/s dip/ped/per/ping/s diplomat/s direct/ed/ing/s direction/s directly director/s dirt
dirty/1ied/1ier/1ies/1iest/ing disability/1ies disabled disadvantage/d/s/1ing disagree/d/ing/s disagreement/s
disappear/ed/ing/s disappoint/s disappointed disappointing disappointment/s disapproval disapprove/d/s/1ing disaster/s
disc/s discipline/d/s/1ing disco/ed/ing/s discount/ed/ing/s discourage/d/s/1ing discover/ed/er/ing/s discovery/1ies
discuss/ed/es/ing discussion/s disease/d/s disguise/d/s/1ing disgust/ed/s disgusting dish/ed/es/ing dishonest disk/s
dislike/d/s/1ing dismiss/ed/es/ing display/ed/ing/s disposal/s dispute/d/s/1ing disrupt/ed/ing/s dissatisfied
dissolve/d/s/1ing distance/d/s/1ing distant distinct distinction/s distinguish/es/ing distinguished distract/ed/ing/s
distribute/d/s/1ing distribution/s district/s disturb/ed/s disturbing dive/d/r/s/st/1ing diverse divide/d/r/s/1ing
dividend/s division/s divorce/es/s/1ing divorced do/er/es/ing/s doctor/ed/ing/s doctrine/s document/ed/ing/s
documentary/1ies dog/ged/ging/s doll/ed/ing/s dollar/s dolphin/s domestic/s dominant dominate/d/s/1ing donate/d/s/1ing
donation/s done donkey/s door/s doorstep/ped/ping/s dot/ed/es/ing/s/ted/ting double/d/s/1ing doubt/ed/er/ing/s
doubtful down/ed/er/ing/s downstairs downtown/s downward downwards dozen/s draft/ed/er/ing/s drag/ged/ging/s dragon/s
drain/ed/er/ing/s drama/s dramatic/s dramatically draught/ed/ing/s draw/s drawer/s drawing/s dreadful
dream/ed/er/ing/s dress/er/es/ing dressed drill/ed/ing/s drink/er/ing/s drive/s driver/s driving drop/ped/per/ping/s
drown/ed/ing/s drug/ged/ging/s drugstore/s drum/med/mer/ming/s drunk/s dry/1ied/1ier/1ies/1iest/er/ing duck/ed/ing/s
due/s dull/ed/er/est/ing/s dumb/er/est dump/ed/ing/s during dusk dust/ed/er/ing/s dustbin/s dusty/1ier/1iest duty/1ies
dying dynamic/s each eager eagle/s ear/s earlier early/1iest earn/ed/er/est/ing/s earnings earring/s earth/ed/ing/s
earthquake/s ease/d/s/1ing easily east eastern/er easy/1ier/1iest eat/er/ing/s echo/ed/es/ing ecological economic
economical economics economist/s economy/1ies edge/d/s/1ing edit/ed/ing/s edition/s editor/s educate/s/1ing educated
education/s educational effect/ed/ing/s effective effectively efficiency/1ies efficient efficiently effort/s
egg/ed/ing/s eight/s eighteen/s eighteenth/s eighth/s eightieth/s eighty/1ies either elbow/ed/ing/s elder/s elderly
elect/ed/ing/s election/s electoral electric/s electrical electricity electron/s electronic electronics elegant
element/s elementary elephant/s elevator/s eleven/s eliminate/d/s/1ing else elsewhere email/ed/ing/s embarrass/es
embarrassed embarrassing embarrassment/s embassy/1ies emerge/d/s/1ing emergency/1ies emotion/s emotional emotionally
emphasis/ed/es/ing emphasize/d/s/1ing empire/s employ/ed/ing/s employee/s employer/s employment
empty/1ied/1ier/1ies/1iest/ing enable/d/s/1ing enclose/d/s/1ing encounter/ed/ing/s encourage/d/s encouragement/s
encouraging end/ed/s ending/s endless endure/d/s/1ing enemy/1ies energetic energy/1ies engage/s/1ing engaged engine/s
engineer/ed/s engineering enhance/d/r/s/1ing enjoy/ed/ing/s enjoyable enjoyment/s enormous enough enquiry/1ies
ensure/d/s/1ing enter/ed/ing/s entertain/ed/s entertainer/s entertaining entertainment/s enthusiasm/s enthusiastic
entire entirely entitle/d/s/1ing entrance/d/s/1ing entry/1ies envelope/d/s/1ing environment/s environmental
environmentally envy/1ied/1ies/ing episode/s equal/ed/ing/s equality equally equip/s equipment equity/1ies
equivalent/s era/s erase/d/s/1ing eraser/s error/s escape/d/es/s/1ing especially essay/ed/ing/s essential/s
essentially establish/ed/es/ing establishment/s estate/s estimate/d/s/1ing ethnic/s euro/s evaluate/d/s/1ing even/ed/s
evening/s event/s eventually ever every everybody everyday everyone everything everywhere evidence/d/s/1ing evident
evidently evil/s evolution exact/ed/ing/s exactly exaggerate/d/s/1ing exam/s examination/s examine/d/r/s/1ing
example/s exceed/ed/ing/s excellent except/ed/ing/s exception/s exceptional excess/es exchange/d/s/1ing excite/s
excited excitement/s exciting exclude/d/s excluding exclusive/s excuse/d/s/1ing execute/d/s/1ing execution/er/s
executive/s exercise/d/s/1ing exhaust/ing/s exhausted exhibit/ed/ing/s exhibition/s exile/d/s/1ing exist/ed/s
existence/s existing exit/ed/ing/s exotic expand/ed/ing/s expansion/s expect/ing/s expectation/s expected expedition/s
expense/s expensive experience/s/1ing experienced experiment/ed/er/ing/s expert/s explain/ed/ing/s explanation/s
explode/d/s/1ing exploit/ed/er/ing/s explore/d/r/s/1ing explosion/s export/ed/er/ing/s expose/d/s/1ing exposure/s
express/ed/es/ing expression/s extend/ed/ing/s extension/s extensive extent external/s extra/s extract/ed/ing/s
extraordinarily extraordinary extreme/s extremely eye/d/ing/s/1ing eyebrow/s fabric/s face/d/s/1ing facility/1ies
fact/s faction/s factor/ed/ing/s factory/1ies faculty/1ies fade/d/s/1ing fail/ed/ing/s failure/s faint/ed/er/est/ing/s
fair/er/est/s fairly fairy/1ies faith/s faithful faithfully fall/ing/s false fame/d familiar family/1ies famous
fan/ned/ning/s fancy/1ied/1ier/1ies/1iest/ing fantastic fantasy/1ies far/ed/es/ing fare/d/s/1ing farm/ed/s farmer/s
farming farther fascinating fashion/ed/ing/s fashionable fast/ed/er/est/ing/s fasten/ed/er/ing/s fat/ed/es/s/ter/test
fatal fate/d/s father/ed/ing/s faucet/s fault/ed/ing/s favor/ed/ing/s favorite/s favour/ed/ing/s favourable
favourite/s fear/ed/ing/s feather/ed/ing/s feature/d/s/1ing federal fee/s feed/er/ing/s feedback feel/er/s feeling
feelings fellow/s female/s fence/d/r/s/1ing fern/s ferry/1ied/1ies/ing festival/s fetch/ed/es/ing fever/ed/s
few/er/est fiber/s fiction/s fiddle/d/r/s/1ing field/ed/er/ing/s fierce/r/st fifteen/s fifteenth/s fifth/s fiftieth/s
fifty/1ies fight/s fighter/s fighting figure/d/s/1ing file/d/s/1ing fill/ed/er/ing/s film/ed/ing/s final/es/s finally
finance/d/s/1ing financial find/er/ing/s fine/d/r/s/st/1ing finely finger/ed/ing/s finish/er/es/ing finished
fire/d/s/1ing fireplace/s firework/s firm/ed/er/est/ing/s firmly first/s firstly fiscal fish/ed/er/es fisherman
fishing fit/s/ted/ter/test/ting fitness five/r/s fix/er/es/ing fixed flag/ged/ging/s flame/d/s/1ing flash/ed/er/es/ing
flashlight/s flask/s flat/s/ter/test flavor/ed/ing/s flavour/ed/ing/s flee/ing/s fleet/er/est/ing/s flesh/ed/es/ing
flexibility flexible flight/s float/ed/ing/s flood/ed/ing/s floor/ed/ing/s flour/ed/ing/s flow/ed/ing/s
flower/ed/ing/s flu/es fluent fluid/s flute/d/s fly/1ied/1ier/1ies/er flying focus/ed/es/ing/sed/sing fog/ged/ging/s
fold/ed/ing/s folder/s folk/s follow/ed/er/s following/s food/s fool/ed/ing/s foolish foot/ed/er/ing/s
football/er/ing/s footprint/s for forbid/ding/s forbidden force/d/s/1ing forecast/ed/er/ing/s foreign foreigner/s
forest/ed/er/s forever forget/s/ting forgive/s/1ing fork/ed/ing/s form/ed/ing/s formal/s former formerly formula/s
forth fortieth/s fortunate fortunately fortune/s forty/1ies forward/ed/ing/s found/ed/ing/s foundation/s
founder/ed/ing/s fountain/s four/s fourteen fourteenth/s fourth/s fox/ed/es/ing fragment/ed/ing/s frame/d/s/1ing
frankly free/d/ing/r/s/st freedom/s freely freeze/s freezer/s freezing frequent/ed/ing/s frequently fresh/er/est
freshly fridge/s fried friend/ed/ing/s friendly/1ier/1ies/1iest friendship/s frighten/s frightened frightening frog/s
from front/ed/ing/s frost/ed/ing/s frozen fruit/ed/ing/s frustrate/d/s/1ing fry/1ier/1ies/er/ing fuel/ed/ing/s
fulfil/led/ling/s full/er/est fully fun function/ed/ing/s functional fund/ed/s fundamental/s funding funeral/s
funny/1ier/1ies/1iest fur/red/ring/s furious furniture further/ed/ing/s furthermore furthest fuse/d/s/1ing future/s
gain/ed/er/ing/s galaxy/1ies gallery/1ies gallon/s gamble/d/r/s gambling game/r/s/st/1ing gang/ed/ing/s
gap/ed/es/ing/s garage/d/s/1ing garbage garden/ed/ing/s gardener/s garlic gas/es/sed/sing gasoline gate/d/s
gather/ed/er/ing/s gay/er/est/s gaze/d/s/1ing gear/ed/ing/s gem/s gender/s gene/s general/s generally
generate/d/s/1ing generation/s generous generously gentle/r/st gentleman gently genuine genuinely geography/1ies
gesture/d/s/1ing get/s/ting ghost/ed/ing/s giant/s gift/ed/ing/s giraffe/s girl/s girlfriend/s give/r/s/1ing given/s
glad/der/dest/es glance/d/s/1ing glass glasses global glory/1ied/1ies/ing glove/d/s glow/ed/er/ing/s glue/d/ing/s/1ing
go/er/es/ing goal/s goalkeeper/s goat/s goblet/s god/s gold/s golden golf/er/ing good goodbye/s goods gorgeous
govern/ed/ing/s government/s governor/s grab/bed/bing/s graceful grade/d/r/s/1ing gradual gradually graduate/d/s/1ing
grain/ed/s gram/s grammar/s grand/er/est/s grandchild granddaughter/s grandfather/s grandmother/s grandparent/s
grandson/s grant/ed/ing/s grape/s graph/ed/ing/s graphics grass/ed/es/ing grateful grave/r/s/st gravel/ed/led gravity
gray/ed/er/est/ing/s great/er/est/s greatly green/er/est/ing/s greet/ed/er/s greeting/s grey/ed/er/est/ing/s
grief/s/1ves grill/ed/es/ing/s grind/er/ing/s grip/ed/es/ing/ped/ping/s groceries grocery gross/ed/er/es/est/ing
ground/ed/er/ing/s group/ed/ing/s grow/er/s growing growl/ed/ing/s growth/s guarantee/d/ing/s guard/ed/ing/s
guerrilla/s guess/ed/es/ing guest/ed/ing/s guidance guide/d/s/1ing guidebook/s guilt guilty/1ier/1iest guitar/s
gum/med/ming/s gun/ned/ner/ning/s guts guy/s gym/s habit/s hail/ed/ing/s hair/s haircut/s hairdresser/s half/1ves
hall/s halt/ed/er/ing/s ham/med/ming/s hammer/ed/ing/s hand/ed/ing/s handbag/s handful/s handkerchief/s/1ves
handle/d/r/s/1ing handsome/r/st handwriting hang/ed/er/ing/s happen/ed/ing/s happily happiness happy/1ier/1iest
harbor/ed/ing/s harbour/ed/ing/s hard/er/est hardly hardware harm/ed/ing/s harmful harmless harmony/1ies harp/ed/ing/s
harsh/er/est harvest/ed/er/ing/s hat/ed/er/es/ing/s/ter hatch/ed/es/ing hate/d/r/s/1ing hatred/s have/s/1ing
hawk/ed/er/ing/s he/ed head/ed/er/ing/s headache/s headline/d/r/s/1ing headquarters heal/ed/er/ing/s health
healthy/1ier/1iest hear/er/s hearing/s heart/s heat/ed/s heater/s heating heaven/s heavily heavy/1ier/1ies/1iest
hedge/d/s/1ing hedgehog/s heel/ed/ing/s height/s helicopter/s hell hello/s helmet/ed/s help/ed/er/ing/s helpful hen/s
hence her/ring herb/s here hero/es/s hers herself hesitate/d/s/1ing hey hi/ed/es hidden hide/s/1ing high/er/est/s
highlight/ed/er/ing/s highly highway/s hill/s him himself hint/ed/ing/s hip/ped/per/pest/s hire/d/s/1ing
his/s/sed/sing historic historical history/1ies hit/s/ter/ting hive/d/s/1ing hobby/1ies hockey hold/ing/s holder/s
hole/d/s/1ing holiday/ed/ing/s hollow/ed/er/est/ing/s holy/1ier/1iest home/d/r/s/1ing homeless homework honest
honestly honesty honey/ed/s honor/ed/ing/s honour/ed/ing/s hook/ed/er/ing/s hope/d/s/1ing hopeful/s hopefully hopeless
horizontal/s horn/ed/ing/s horrible horror/s horse/d/s/1ing hospital/s host/ed/ing/s hostage/s hot/s/ted/ter/test/ting
hotel/s hour/s house/d/s household/er/s housewife/2ves housework housing/s how however howl/ed/er/ing/s
hug/er/est/ged/ging/s huge/r/st human/s humid humor/ed/ing/s humorous humour/ed/ing/s hundred/s hundredth/s
hunger/ed/ing/s hungry/1ier/1iest hunt/ed/s hunter/s hunting hurry/1ied/1ies/ing hurt/ing/s husband/ed/ing/s hut/s
hyphen/s ice/d/s/1ing icy/1ier/1iest idea/s ideal/s ideally identical identification/s identify/1ied/1ies/ing
identity/1ies idiom/s idiot/s if/s igloo/s ignore/d/s/1ing ill/s illegal/s illness/es illustrate/d/s/1ing image/s/1ing
imaginary imagination/s imagine/d/s/1ing imitate/d/s/1ing immediate immediately immigrant/s immigration immoral immune
impact/ed/ing/s impatient implication/s imply/1ied/1ies/ing impolite import/ed/er/ing/s importance important
importantly impose/d/s/1ing impossible impress/ed/es/ing impression/s impressive improve/d/s/1ing improvement/s in/s
inability inch/ed/es/ing incident/s include/d/s including income/r/s/1ing incorrect increase/d/s/1ing increasingly
incredible incredibly indeed independence independent/s index/ed/es/ing indicate/d/s/1ing indication/s indirect
individual/s indoor indoors industrial/s industry/1ies inevitable inevitably inexperienced infant/s infect/ed/ing/s
infection/s infectious infinitive/s inflation influence/d/s/1ing inform/ed/er/ing/s informal information ingredient/s
inhabitant/s initial/ed/ing/s initially initiative/s injure/s/1ing injured injury/1ies ink/ed/ing/s inner innocent/s
input/s/ted/ting inquire/d/r/s/1ing inquiry/1ies insect/s insert/ed/ing/s inside/r/s insist/ed/ing/s inspect/ed/ing/s
inspector/s install/ed/er/ing/s instance/d/s/1ing instant/s instantly instead institute/d/s/1ing institution/s
instruction instructions instrument/s insult/ed/ing/s insurance/s integrate/d/s/1ing intellectual/s intelligence
intelligent intend/ing/s intended/s intense intensive/s intention/s interact/ed/ing/s interactive interest/s
interested interesting interfere/d/s/1ing interior/s intermediate/s internal international/s interpret/ed/er/ing/s
interpretation/s interrupt/ed/ing/s interruption/s interval/s intervention/s interview/ed/er/ing/s into
introduce/d/s/1ing introduction/s invade/d/r/s/1ing invasion/s invent/ed/ing/s invention/s inventor/s invest/ed/ing/s
investigate/d/s/1ing investigation/s investigator/s investment/s investor/s invisible invitation/s invite/d/es/s/1ing
involve/s/1ing involved involvement/s iron/ed/ing/s irregular/s irritate/s irritated irritating island/er/s isolated
issue/d/s/1ing it itch/ed/es/ing item/s its itself ivy/1ies jacket/s jail/ed/er/ing/s jam/med/ming/s jar/red/ring/s
jaw/ed/ing/s jazz/ed/es/ing jealous jeans jet/s/ted/ting jewel/ed/er/led/ler/s jewellery jewelry job/bing/s jogging
join/ed/er/ing/s joint/ed/ing/s joke/d/r/s/1ing journal/s journalism journalist/s journey/ed/ing/s joy/s
judge/d/s/1ing judgment/s jug/s juice/d/r/s/1ing juicy/1ier/1iest jump/ed/ing/s jumper/s jungle/s junior/s jury/1ies
just justice/s justify/1ied/1ies/ing keen/ed/er/est/ing/s keep/ing/s keeper/s kettle/s key/ed/ing/s
keyboard/ed/er/ing/s kick/ed/er/ing/s kid/ded/der/ding/s kill/ed/s killer/s killing/s kilogram/s kilometer/s
kilometre/s kind/er/est/s kindly/1ier/1iest kindness/es king/s kingdom/s kiss/ed/er/es/ing kit/es/s/ted/ting kitchen/s
kite/s kitten/s knee/d/ing/s kneel/ed/ing/s knife/d/s/1ing/2ves knit/s/ted/ter knitting knock/ed/er/ing/s
knot/s/ted/ting know/ing/s knowledge known lab/s label/ed/ing/led/ling/s labor/ed/er/ing/s laboratory/1ies
labour/ed/er/ing/s lace/d/s/1ing lack/ed/s lacking lad/s ladder/ed/ing/s lady/1ies lake/s lamb/ed/ing/s lamp/s
land/ed/ing/s landlady/1ies landlord/s landscape/d/r/s/1ing lane/s language/s lantern/s lap/ped/ping/s
large/d/r/s/st/1ing largely laser/s last/ed/ing/s lastly late lately later latest latter laugh/ed/ing/s laughter
launch/ed/er/es/ing laundry/1ies law/s lawyer/s lay/ing/s layer/ed/ing/s lazy/1ier/1iest lead/ed/s leader/s
leadership/s leading leaf/ed/ing/s/1ves leaflet/ed/ing/s/ted/ting league/s leak/ed/ing/s lean/ed/er/est/ing/s
learn/ed/er/s learning lease/d/s/1ing leash/ed/es/ing least leather/s leave/s/1ing lecture/d/s/1ing lecturer/s left/s
leg/ged/ging/s legal legally legend/s legislation leisure/d lemon/s lend/er/ing/s length/s less/er lesson/s let/s/ting
letter/ed/ing/s lettuce/s level/ed/er/ing/led/ler/ling/s liberal/s liberty/1ies library/1ies licence/d/es/s/1ing
license/d/es/s/1ing lid/ded/s lie/d/s life/r/2ves lifestyle/s lifetime/s lift/ed/ing/s light/ed/er/est/s lighthouse/s
lighting lightly lightning like/d/s/1ing likely/1ier/1iest lily/1ies limit/ing/s limited line/d/r/s/1ing link/ed/ing/s
lion/s lip/s liquid/s list/ed/ing/s listen/ed/er/ing/s liter/s literally literary literature/s litre/s litter/ed/ing/s
little/r/st live/d/s lively/1ier/1iest liver/s living/s lizard/s load/ed/ing/s loaf/ed/er/ing/s/1ves loan/ed/er/ing/s
lobby/1ied/1ies/ing local/es/s locate/d/s/1ing location/s lock/ed/er/ing/s locket/s loft/ed/ing/s log/ged/ger/ging/s
logic logical logo/s lonely/1ier/1iest long/ed/er/est/ing/s look/ed/er/ing/s loose/d/r/s/st/1ing loosely lord/ed/ing/s
lorry/1ies lose/r/s/1ing loss/es lost lot/s lottery/1ies loud/er/est love/d/s/1ing lovely/1ier/1ies/1iest lover/s
low/ed/est/ing/s lower/ed/ing/s loyal luck/ed/ing/s luckily lucky/1ier/1iest luggage lump/ed/ing/s lunch/ed/es/ing
lunchtime/s lung/ed/es/ing/s luxury/1ies machine/d/s/1ing machinery mad/der/dest magazine/s magic magical magnificent
magnificently mail/ed/er/ing/s main/s mainly maintain/ed/ing/s maintenance major/ed/ing/s majority/1ies make/s/1ing
maker/s male/s mall/s man/es/ned/ning/s manage/d/s/1ing management/s manager/s mango/es/s mankind manner/ed/s manual/s
manufacture/d/s manufacturer/s manufacturing many map/ped/ping/s marathon/er/s march/ed/er/es/ing margin/s marine/r/s
mark/er/ing/s marked market/ed/er/s marketing marriage/s married/s marry/1ies/ing mask/ed/ing/s mass/ed/es/ing massive
master/ed/ing/s match/ed/es matching mate/d/s/1ing material/s math/s mathematical mathematics matter/ed/ing/s
maximum/s may/est maybe/s mayor/s maze/s me/d meadow/s meal/s mean/er/est meaning/s meaningful means meanwhile
measure/d/s/1ing measurement/s meat/s mechanic/s mechanical mechanism/s medal/ed/ing/led/ling/s media medical/s
medicine/s medieval medium/s meet/s meeting/s melon/s melt/ed/ing/s member/s membership/s memory/1ies mend/ed/er/ing/s
mental mentally mention/ed/ing/s menu/s merchant/s mercy/1ies mere/st merely merger/s mess/ed/es/ing message/d/s/1ing
messy/1ier/1iest metal/led/s meter/ed/ing/s method/s metre/d/s/1ing microphone/s midday middle/s/1ing midnight might
mild/er/est mile/r/s military milk/ed/ing/s mill/ed/er/ing/s millimeter/s millimetre/s million/s millionth/s
mind/ed/er/ing/s mine/d/s/1ing miner/s mineral/s minimum/s minister/ed/ing/s ministry/1ies minor/ed/ing/s
minority/1ies minus/es minute/d/r/s/st/1ing miracle/s mirror/ed/ing/s misery/1ies misleading miss/ed/es missing
mission/s mist/ed/er/ing/s mistake/s/1ing misunderstanding/s mitten/s mix/er/es/ing mixed mixture/s mobile/s mode/s
model/ed/er/ing/led/ler/ling/s moderate/d/s/1ing modern modest mom/s moment/s monetary money/ed/s monitor/ed/ing/s
monkey/ed/ing/s monster/s month/s monthly/1ies monument/s mood/s moon/ed/ing/s moonlight/ed/ing/s moral/s morally
more/s moreover morning/s mortgage/d/es/s/1ing mosque/s mosquito/es/s moss/es most mostly moth/s mother/ed/ing/s
motion/ed/ing/s motivate/d/s/1ing motivation/s motive/s motor/ed/ing/s motorbike/s motorcycle/s/1ing motorist/s
motorway/s mount/ed/ing/s mountain/s mouse/d/r/s/1ing mouth/ed/ing/s move/d/r/s movement/s movie/s moving much mud
muddy/1ied/1ier/1ies/1iest/ing mug/ged/ger/ging/s multiply/1ied/1ies/ing mum/s mumble/d/r/s/1ing murder/ed/ing/s
murderer/s muscle/d/s/1ing museum/s mushroom/ed/ing/s music musical/s musician/s must/er/s mutter/ed/ing/s mutual my
myself mysterious mystery/1ies myth/s nail/ed/ing/s naked name/d/s/1ing narrow/ed/er/est/ing/s narrowly nation/s
national/s nationalist/s nationality/1ies nationwide native/s natural/s naturally nature/s naughty/1ier/1iest naval
navy/1ies near/ed/er/est/ing/s nearby nearly neat/er/est necessarily necessary/1ies neck/ed/ing/s necklace/d/s/1ing
need/ed/ing/s needle/d/s/1ing negative/s neighbor/ing/s neighborhood/s neighbour/ing/s neighbourhood/s neither
nephew/s nerve/d/s/1ing nervous nervously nest/ed/ing/s net/s/ted/ting network/ed/ing/s neutral/s never nevertheless
new/er/est newly news newspaper/s next nice/r/st nicely nickname/d/s/1ing niece/s night/s nightmare/s nine/s
nineteen/s nineteenth/s ninetieth/s ninety/1ies ninth/s no/es nobody/1ies nod/ded/ding/es/s noise/s noisy/1ier/1iest
none nonsense noon nor normal normally north northeast northern/er northwest nose/d/s/1ing not/ed/es/ing note/d/s/1ing
notebook/s nothing/s notice/d/s/1ing noticeable notion/s noun/s novel/s novelist/s now nowadays nowhere nuclear
nuisance/s number/ed/ing/s numerous nurse/d/s/1ing nursery/1ies nut/s/ted/ter/ting oak/s oar/s obey/ed/ing/s
object/ed/ing/s objection/s objective/s obligation/s observation/s observe/d/s/1ing observer/s obsessed obsession/s
obtain/ed/ing/s obvious obviously occasion/ed/ing/s occasionally occupation/s occupy/1ied/1ier/1ies/ing
occur/red/ring/s ocean/s odd/er/est/s of off/ed/ing/s offence/s offend/ed/ing/s offender/s offense/s offensive/s
offer/ed/ing/s office/s officer/s official/s officially often oh oil/ed/ing/s old/er/est olive/s on/es once one/s
onion/s online only onto open/ed/er/s opening/s openly opera/s operate/d/s/1ing operation/s operator/s opinion/s
opponent/s opportunity/1ies oppose/s/1ing opposed opposite/s opposition/s opt/ed/ing/s option/ed/ing/s optional or/es
oral/s orange/s orchard/s orchestra/s order/ed/ing/s ordinary organ/s organization/s organize/s/1ing organized
organizer/s origin/s original/s originally other/s otherwise ought ounce/s our ours ourselves out/ed/ing/s outcome/s
outdoor outdoors outer outline/d/s/1ing output/s/ted/ting outrageous outside/r/s outstanding outward/s oven/s over/s
overall/s overcome/s/1ing overlook/ed/ing/s overnight/ed/er/ing/s overseas overtake/s/1ing overtime overwhelm/ed/s
overwhelming owe/d/s/1ing owl/s own/ed/ing/s owner/s ownership oxygen pace/d/s/1ing pack/er/ing/s package/d/s
packaging packed packet/s pact/s pad/ded/ding/s page/d/r/s/1ing pain/ed/ing/s painful paint/ed/s painter/s painting/s
pair/ed/ing/s palace/s pale/d/r/s/st/1ing pan/es/ned/ning/s panel/ed/ing/led/ling/s panic/s panties pants
paper/ed/ing/s paperwork parade/d/s/1ing paragraph/s parallel/ed/ing/led/ling/s parcel/ed/ing/led/ling/s parent/ing/s
park/ed/s parking parliament/s parliamentary parrot/ed/ing/s part/ed/ing/s partial participate/d/s/1ing particle/s
particular/s particularly partly partner/ed/ing/s partnership/s party/1ied/1ies/ing pass/ed/es/ing passage/s
passenger/s passion/s passionate passport/s password/s past/ed/es/ing/s pasta/s paste/d/s/1ing
pat/er/es/s/ted/ter/ting patch/ed/es/ing path/s patience patient/s pattern/ed/ing/s pause/d/s/1ing paw/ed/ing/s
pay/ed/er/ing/s payment/s pea/s peace/s peaceful peach/es peak/ed/ing/s peanut/s pear/s pebble/s peculiar
pedal/ed/ing/led/ling/s pedestrian/s peel/ed/er/ing/s peer/ed/ing/s peg/ged/ging/s pen/es/ned/ning/s penalty/1ies
pencil/ed/ing/led/ling/s penguin/s penny/1ies pension/ed/er/ing/s people/d/s/1ing pepper/ed/ing/s per percent/s
percentage/s perfect/ed/ing/s perfectly perform/ed/ing/s performance/s performer/s perfume/d/s/1ing perhaps period/s
permanent/s permission/s permit/s/ted/ting person/s personal/s personality/1ies personally personnel perspective/s
persuade/d/s/1ing pessimistic pest/er/s pet/er/s/ted/ting petrol phase/d/s/1ing philosopher/s philosophy/1ies
phone/d/s/1ing photo/s photocopy/1ied/1ier/1ies/ing photograph/ed/ing/s photographer/s photography phrase/d/s/1ing
physical/s physically physics piano/s pick/ed/er/ing/s picnic/s picture/d/s/1ing picturesque pie/d/r/s piece/d/s/1ing
pig/ged/ging/s pile/d/s/1ing pill/ed/ing/s pillar/ed/s pillow/ed/ing/s pilot/ed/ing/s pin/ed/es/ing/ned/ning/s
pinch/ed/es/ing pine/d/s/1ing pink/ed/er/est/ing/s pint/s pipe/d/r/s/1ing pirate/d/s/1ing pit/s/ted/ting
pitch/ed/er/es/ing pity/1ied/1ies/ing pizza/s place/d/s/1ing plain/er/est/s plan/ed/er/es/ing/ned/ner/s
plane/d/r/s/1ing planet/s plank/ing/s planning plant/ed/er/ing/s plastic/s plate/d/s/1ing platform/s play/ed/ing/s
player/s playground/s pleasant/er/est pleasantly please/s/1ing pleased pleasure/s pledge/d/s/1ing plenty
plot/s/ted/ter/ting plug/ged/ging/s plum/ed/es/ing/mer/mest/s plumber/s plunge/d/r/s/1ing plural/s plus/es
pocket/ed/ing/s poem/s poet/s poetry point/er/ing/s pointed poison/ed/er/ing/s poisonous pole/s police/d/s/1ing
policeman policewoman policy/1ies polish/ed/er/es/ing polite/r/st politely political politically politician/s politics
poll/ed/ing/s pollute/d/r/s/1ing pollution pond/er/s pony/1ied/1ies/ing pool/ed/ing/s poor/er/est
pop/es/ped/per/ping/s popular popularity population/s porch/es pork/er port/er/s portion/ed/ing/s pose/d/r/s/1ing
position/ed/ing/s positive/s positively possess/ed/es/ing possession/s possibility/1ies possible/s possibly
post/ed/ing/s postcard/s poster/s postman postpone/d/s/1ing pot/s/ted/ter/ting potato/es potential potentially
pottery/1ies pouch/es pound/ed/ing/s pour/ed/ing/s poverty powder/ed/ing/s power/ed/ing/s powerful practical/s
practically practice/d/s/1ing practise/d/s/1ing praise/d/s/1ing prawn/s pray/ed/ing/s prayer/s precious
precise/d/s/1ing precisely predict/ed/ing/s predictable prediction/s prefer/red/ring/s preferable preferably
preference/s pregnancy/1ies pregnant prejudice/d/s/1ing premier/ed/es/ing/s premise/d/1ing premises premium/s
preparation/s prepare/s/1ing prepared preposition/s prescription/s presence/s present/ed/ing/s presentation/s
presenter/s preserve/d/r/s/1ing presidency/1ies president/s presidential press/ed/es/ing pressure/d/s/1ing presumably
pretend/ed/er/ing/s pretty/1ier/1iest prevent/ed/ing/s prevention previous previously price/d/s/1ing pride/d/s/1ing
priest/s primarily primary/1ies prince/s princess/es principal/s principle/d/s print/ed/s printer/s printing/s prior/s
priority/1ies prison/s prisoner/s privacy private/er/s privately privilege/d/s prize/d/s/1ing probable/s probably
problem/s procedure/s proceed/ed/ing/s process/ed/es/ing produce/d/s/1ing producer/s product/s production/s productive
profession/s professional/s professor/s profile/d/s/1ing profit/ed/ing/s profitable program/ed/ing/med/mer/s
programme/d/r/s programming progress/ed/es/ing progressive/s prohibit/ed/ing/s project/ed/ing/s prominent
promise/d/s/1ing promote/d/r/s/1ing promotion/s prompt/ed/er/est/ing/s promptly pronoun/s pronounce/d/s/1ing
pronunciation/s proof/ed/ing/s proper properly property/1ied/1ies proportion/ed/s proposal/s propose/d/r/s/1ing
prosecution/s prospect/ed/ing/s protect/ed/ing/s protection/s protective protein/s protest/ed/er/ing/s proud/er/est
proudly prove/d/s/1ing provide/r/s provided providing province/s provision/ed/ing/s provoke/d/s/1ing psychological
psychologist/s psychology/1ies pub/s public publication/s publicity publicly publish/ed/es publisher/s publishing
pudding/s puddle/s pull/ed/ing/s pullover/s pump/ed/ing/s punch/ed/er/es/ing punish/ed/es/ing punishment/s pupil/s
puppy/1ies purchase/d/r/s/1ing pure/ed/es/r/st purely purple/r/s/st purpose/s purse/d/r/s/1ing pursue/d/r/s/1ing
push/ed/er/es/ing put/s/ted/ter/ting puzzle/r/s/1ing puzzled qualification/s qualified qualify/1ier/1ies/ing
quality/1ies quantity/1ies quarter/ed/ing/s queen/s query/1ied/1ies/ing question/ed/er/ing/s questionnaire/s
queue/d/ing/s/1ing quick/er/est quickly quiet/ed/er/est/ing/s quietly quill/s quit/s quite quiz quote/d/s/1ing
rabbit/ed/ing/s race/d/r/s racial racing racism racket/s radical/s radio/ed/ing/s raft/er/ing/s rage/d/s/1ing
raid/ed/er/ing/s rail/ed/s railing/s railroad/ed/er/ing/s railway/s rain/ed/ing/s rainbow/s rainforest/s
raise/d/s/1ing rake/d/s/1ing rally/1ied/1ies/ing range/d/r/s/1ing rank/ed/er/est/ing/s rap/ed/es/ing/ped/per/ping/s
rape/d/s/1ing rapid/s rare/r/st/1ing rarely rat/ed/es/s/ted/ting rate/d/s rather rating/s ratio/s rattle/d/r/s/1ing
raw/er/est ray/s razor/s reach/ed/es/ing react/ed/ing/s reaction/s read/s reader/s reading/s
ready/1ied/1ier/1ies/1iest/ing real realistic reality/1ies realize/d/s/1ing really rear/ed/ing/s reason/ed/ing/s
reasonable reasonably rebel/led/ling/s rebuild/ing/s recall/ed/ing/s receipt/s receive/d/r/s/1ing recent recently
reception/s receptionist/s recession/s recipe/s reckon/ed/ing/s recognition recognize/d/s/1ing recommend/ed/ing/s
recommendation/s record/ed/er/s recording/s recover/ed/ing/s recovery/1ies recreation/s recruit/ed/er/ing/s
rectangular recur/red/ring/s recycle/d/s recycling red/der/dest/s reduce/d/s/1ing reduction/s reed/s refer/red/ring/s
referee/d/ing/s reference/d/s/1ing referendum/s reflect/ed/ing/s reflection/s reform/ed/er/ing/s refrigerator/s
refugee/s refund/ed/ing/s refusal/s refuse/d/s/1ing regain/ed/ing/s regard/ed/s regarding regime/s region/s regional
register/ed/ing/s registration/s regret/s/ted/ting regular/s regularly regulation/s rehearsal/s reject/ed/ing/s
relate/s/1ing related relation/s relationship/s relative/s relatively relax/es relaxation/s relaxed relaxing
release/d/s/1ing relevant reliable relief/s/1ves relieve/d/s/1ing religion/s religious reluctant rely/1ied/1ies/ing
remain/ed remaining remains remark/ed/ing/s remarkable remarkably remedy/1ied/1ies/ing remember/ed/ing/s
remind/ed/er/ing/s remote/r/s/st removal/s remove/d/r/s/1ing renew/ed/ing/s rent/ed/er/ing/s repair/ed/er/ing/s
repay/ing/s repeat/er/ing/s repeated repeatedly replace/d/s/1ing replacement/s reply/1ied/1ies/ing report/ed/s
reporter/s reporting represent/ed/ing/s representative/s reproduce/d/s/1ing republic/s republican/s reputation/s
request/ed/ing/s require/d/s/1ing requirement/s rescue/d/r/s/1ing research/ed/er/es/ing reservation/s reserve/d/s/1ing
resident/s residential resign/ed/ing/s resignation/s resist/ed/er/ing/s resistance/s resolution/s resolve/d/s/1ing
resort/ed/ing/s resource/d/s/1ing respect/er/ing/s respectable respected respond/ed/ing/s response/s
responsibility/1ies responsible rest/ed/ing/s restaurant/s restore/d/r/s/1ing restrict/ing/s restricted restriction/s
result/ed/ing/s retail/ed/er/ing/s retain/ed/er/ing/s retire/es/s/1ing retired retirement/s retreat/ed/ing/s
return/ed/er/ing/s reveal/ed/ing/s revenge/d/s/1ing revenue/s reverse/d/s/1ing review/ed/er/ing/s revise/d/s/1ing
revision/s revolution/s revolutionary/1ies reward/ed/ing/s rhyme/d/s/1ing rhythm/s rib/bed/bing/s ribbon/s rice
rich/er/es/est rid/ded/ding/es/ing/s riddle/d/s/1ing ride/s/1ing rider/s ridiculous right/ed/ing/s rightly
ring/ed/er/ing/s riot/ed/er/ing/s rip/er/est/ped/per/ping/s ripe/r/st rise/r/s/1ing risk/ed/ing/s risky/1ier/1iest
rival/ed/ing/led/ling/s river/s road/s rob/bed/ber/bing/ed/es/ing/s robin/s robot/s rock/ed/er/ing/s rocket/ed/ing/s
role/s roll/ed/er/ing/s romance/d/s/1ing romantic/s roof/ed/er/ing/s/1ves room/ed/er/ing/s root/ed/er/ing/s
rope/d/s/1ing rose/s rotten rough/ed/er/est/ing/s roughly round/ed/er/est/ing/s roundabout/s route/d/r/s/1ing
routine/s row/ed/er/ing/s royal/s rub/bed/bing/es/s rubber/s rubbish/ed/es/ing rude/r/st rug/ged/ger/s rugby
ruin/ed/ing/s rule/d/s ruler/s ruling/s rumor/ed/s rumour/ed/ing/s run/es/s runner/s running rural rush/ed/es/ing
rusty/1ier/1iest sack/ed/ing/s sacrifice/d/s/1ing sad/der/dest saddle/d/r/s/1ing sadly sadness safe/r/s/st/2ves safely
safety/1ies sail/ed/s sailing/s sailor/s salad/s salary/1ied/1ies sale/s salesperson/s saleswoman salt/ed/ing/s
salty/1ier/1iest same sample/d/r/s/1ing sanction/ed/ing/s sand/ed/er/ing/s sandwich/ed/es/ing sandy/1ier/1iest
satchel/s satellite/s satisfaction/s satisfactory satisfied satisfy/1ies satisfying sauce/s saucepan/s saucer/s
sausage/s save/d/r/s saving/s say/ing/s scale/d/s/1ing scandal/s scar/es/ing/red/ring/s scare/s/1ing scared
scarf/ed/ing/s/1ves scary/1ier/1iest scene/s scenery scent/ed/ing/s schedule/s/1ing scheduled scheme/d/r/s/1ing
school/ed/ing/s science/s scientific scientist/s scissors scooter/s score/d/r/s/1ing scratch/ed/es/ing scream/ed/ing/s
screen/ed/er/ing/s screw/ed/ing/s script/ed/ing/s scroll/ed/ing/s sculpture/d/s sea/s seal/ed/er/ing/s
search/ed/er/es/ing seaside season/ed/ing/s seasonal seat/ed/ing/s second/ed/er/ing/s secondary secondly
secret/ed/es/ing/s secretary/1ies secretly section/ed/ing/s sector/s secure/d/r/s/st/1ing security/1ies see/ing/r/s
seed/ed/ing/s seek/er/ing/s seem/ed/ing/s segment/ed/ing/s seize/d/s/1ing seldom select/ed/ing/s selection/s self/1ves
selfish sell/ing/s seller/s semester/s semifinal/s seminar/s senate/s senator/s send/er/ing/s senior/s sensation/s
sense/d/s/1ing sensible sensitive sentence/d/s/1ing separate/d/s/1ing separately separation/s series serious seriously
servant/s serve/d/s/1ing server/s service/d/s/1ing session/s set/s/ter/ting settle/d/r/s/1ing settlement/s seven/s
seventeen/s seventh/s seventy/1ies several severe/d/r/st/1ing severely sew/ed/er/s sewing sex/ed/es sexual
sexy/1ier/1iest shade/d/s/1ing shadow/ed/ing/s shake/r/s/1ing shall shallow/er/est/s shame/d/s/1ing shampoo/ed/ing/s
shape/s/1ing shaped share/d/s/1ing shareholder/s shark/s sharp/er/est/s sharply shave/d/r/s/1ing she/er shed/ding/s
sheep sheet/ing/s shelf/1ves shell/ed/ing/s shelter/ed/ing/s shift/ed/ing/s shine/d/r/s/1ing shiny/1ier/1iest
ship/ped/per/ping/s shirt/s shiver/ed/ing/s shock/ed/er/s shocking shoe/d/ing/s shoot/er/s shooting/s shop/ped/per/s
shopkeeper/s shopping shore/d/s/1ing short/ed/er/est/ing shortage/s shortly shorts shot/s should shoulder/ed/ing/s
shout/ed/ing/s shovel/ed/ing/led/ling/s show/ed/ing/s shower/ed/ing/s shrink/ing/s shut/s/ter/ting
shy/1ied/1ier/1ies/1iest/er/est/ing sick/ed/er/est/ing/s sickness/es side/d/s/1ing sidewalk/s sideways sigh/ed/ing/s
sight/ed/ing/s sign/ed/er/ing/s signal/ed/ing/led/ling/s signature/s significant significantly silence/d/r/s/1ing
silent silk/s silly/1ier/1ies/1iest silver/ed/s similar similarity/1ies similarly simple/r/st simply
sin/es/ned/ner/ning/s since sincere/r/st sincerely sing/ed/es/ing/s singer/s single/d/s/1ing sink/er/ing/s
sir/ed/es/ing/s sister/s sit/ed/es/ing/s/ter/ting site/d/s/1ing situated situation/s six/es sixteen/s sixth/s
sixty/1ies size/d/s/1ing skating skeleton/s ski/ed/er/es/ing/s skilful skill/s skilled skillful skin/ned/ning/s
skip/ped/per/ping/s skirt/ed/ing/s sky/1ied/1ier/1ies slam/med/mer/ming/s slap/ped/per/ping/s slave/d/r/s/1ing
sled/ded/ding/s sledge/d/s/1ing sleep/er/ing/s sleepy/1ier/1iest sleeve/s slice/d/r/s/1ing slide/r/s/1ing
slight/ed/er/est/ing/s slightly slim/med/mer/mest/ming/s slip/ped/ping/s slipper/s slope/d/s/1ing slow/ed/er/est/ing/s
slowly small/er/est/s smart/ed/er/est/ing/s smash/ed/er/es/ing smell/ed/ing/s smile/d/s/1ing smoke/d/s smoker/s
smoking smooth/ed/er/es/est/ing/s smoothly snail/s snake/d/s/1ing snap/ped/per/ping/s sneeze/d/s/1ing snow/ed/ing/s
snowball/ed/ing/s snowman so soak/ed/ing/s soap/ed/ing/s sob/bed/bing/er/s soccer social/s society/1ies sock/ed/ing/s
sofa/s soft/er/est softly software soil/ed/ing/s solar soldier/ed/ing/s solicitor/s solid/s solo/ed/ing/s solution/s
solve/d/r/s/1ing some somebody/1ies somehow someone someplace something sometimes somewhat somewhere son/s song/s
soon/er/est sophisticated sore/r/s/st sorry/1ier/1iest sort/ed/ing/s soul/s sound/ed/er/est/ing/s soup/ed/ing/s
sour/ed/er/est/ing/s source/d/s/1ing south southeast southern/er souvenir/s space/d/s/1ing spade/s spare/d/r/s/st/1ing
spark/ed/ing/s sparrow/s speak/ing/s speaker/s special/s specialist/s specialize/d/s/1ing specially species specific/s
specifically specify/1ied/1ies/ing spectacular/s spectator/s speculate/d/s/1ing speech/es speed/ed/er/ing/s
spell/ed/er/s spelling/s spend/er/ing/s spice/d/s/1ing spicy/1ier/1iest spider/s spill/ed/ing/s spin/es/ner/ning/s
spirit/ed/ing/s spiritual/s spite splash/ed/es/ing split/s/ting spoil/ed/er/ing/s spoken spokesman sponge/d/r/s/1ing
sponsor/ed/ing/s spool/ed/ing/s spoon/ed/ing/s sport/ed/ing/s spot/s/ted/ter/ting spray/ed/er/ing/s spread/er/ing/s
spreadsheet/s spring/ing/s spur/red/ring/s spy/1ied/1ies/ing squad/s square/d/r/s/st/1ing squeeze/d/s/1ing
squirrel/ed/ing/led/ling/s stab/bed/bing/s stable/d/r/s/st/1ing stadium/s staff/ed/er/ing/s stage/d/s/1ing
stain/ed/ing/s stair/s staircase/s stake/d/s/1ing stamp/ed/ing/s stand/ing/s standard/s star/ed/es/ing/red/ring/s
stare/d/s/1ing start/ed/er/ing/s state/d/s/1ing statement/s station/ed/er/ing/s statue/s status/es stay/ed/er/ing/s
steady/1ied/1ier/1ies/1iest/ing steak/s steal/ing/s steam/ed/er/ing/s steel/ed/ing/s steep/ed/er/est/ing/s
steer/ed/ing/s stem/med/ming/s step/ped/ping/s stick/er/ing/s sticky/1ier/1iest stiff/ed/er/est/ing/s
still/ed/er/est/ing/s stimulate/d/s/1ing sting/er/ing/s stir/red/rer/ring/s stitch/ed/es/ing stock/ed/ing/s
stomach/ed/ing/s stone/d/r/s/1ing stool/s stop/ped/per/ping/s storage store/d/s/1ing storey/ed/s storm/ed/ing/s
stormy/1ier/1iest story/1ied/1ies stove/s straight/er/est/s straightforward strain/ed/er/ing/s strange/st strangely
stranger/s strap/ped/ping/s strategic strategy/1ies straw/s strawberry/1ies stream/ed/er/ing/s street/s strength/s
strengthen/ed/ing/s stress/ed/es/ing stretch/ed/er/es/ing strict/er/est strictly strike/r/s striking
string/ed/er/ing/s strip/ed/es/ing/ped/per/ping/s stripe/d/s/1ing stroke/d/s/1ing strong/er/est strongly
structure/d/s/1ing struggle/d/s/1ing stubborn student/s studio/s study/1ied/1ies/ing stuff/ed/ing/s stunning
stupid/er/est style/d/s/1ing stylish subject/ed/ing/s submit/s/ted/ting subsidy/1ies substance/s substantial
substantially substitute/d/s/1ing suburb/s subway/s succeed/ed/ing/s success/es successful successfully such
suck/ed/er/ing/s sudden suddenly suffer/ed/er/s suffering/s sufficient suffix/es sugar/ed/ing/s suggest/ed/ing/s
suggestion/s suicide/s suit/ed/es/ing/s suitable suitably suitcase/s sum/med/ming/s summary/1ies summer/ed/ing/s
summit/s sun/ned/ning/s sunlight sunny/1ier/1ies/1iest sunset/s sunshine super/s superb superior/s supermarket/s
supervise/d/s/1ing supper/s supplier/s supply/1ied/1ies/ing support/ed/ing/s supporter/s suppose/s/1ing supposed
supreme sure/r/st surely surf/ed/er/ing/s surface/d/s/1ing surgery/1ies surplus/es surprise/s surprised surprising
surprisingly surrender/ed/ing/s surround/ed/s surrounding surroundings survey/ed/ing/s survival/s survive/d/s/1ing
survivor/s suspect/ed/ing/s suspend/ed/er/ing/s suspicion/s suspicious sustain/ed/ing/s swallow/ed/ing/s
swan/ned/ning/s swear/ing/s sweat/ed/ing/s sweater/s sweep/er/ing/s sweet/er/est/s swell/ed/ing/s swim/mer/s swimming
swing/er/ing/s switch/ed/es/ing swollen sword/s syllable/s symbol/s sympathetic sympathy/1ies symptom/s system/s
table/d/s/1ing tablet/s tackle/d/r/s/1ing tactic/s tail/ed/ing/s take/r/s/1ing takeover/s tale/s talent/s talented
talk/ed/er/ing/s tall/er/est tan/ned/ner/ning/s tank/ed/er/ing/s tap/ed/er/es/ing/ped/ping/s tape/d/r/s/1ing
target/ed/ing/s/ted/ting task/ed/ing/s taste/d/r/s/1ing tasty/1ier/1iest tax/ed/es/ing taxi/ed/es/ing/s tea/s teach/es
teacher/s teaching/s teacup/s team/ed/ing/s teapot/s tear/ing/s tease/d/r/s/1ing technical technique/s technological
technology/1ies teenage/d teenager/s telecommunications telephone/d/s/1ing television/s tell/er/ing/s temper/ed/ing/s
temperature/s temple/s temporarily temporary tempt/ed/ing/s temptation/s ten/ner/s tend/ed/er/ing/s tendency/1ies
tennis tense/d/r/s/st/1ing tension/s tent/ed/s tenth/s term/ed/ing/s terminal/s terrible terribly terrific
terrify/1ied/1ies/ing territory/1ies terror/s terrorism terrorist/s test/ed/er/es/s testing text/ed/ing/s texture/d/s
than thank/ed/ing thanks that the theater/s theatre/s theft/s their theirs them/ed/es theme/d/s themselves then
theory/1ies therapy/1ies there therefore these/s thesis they thick/er/est thief/1ves thigh/s thimble/s
thin/ned/ner/nest/ning/s thing/s think/er/s thinking third/s thirsty/1ier/1iest thirteen/s thirteenth/s thirtieth/s
thirty/1ies this thorn/s thorough thoroughly those though thought/s thoughtful thousand/s thread/ed/ing/s threat/s
threaten/ed/s threatening three/s thriller/s throat/s through throughout throw/ing/s thumb/ed/ing/s thunder/ed/ing/s
thus tick/ed/er/ing/s ticket/ed/ing/s tide/d/s/1ing tie/d/r/s tiger/s tight/er/est/s tighten/ed/ing/s tightly
tile/d/r/s/1ing till/ed/er/ing/s time/d/r/s timetable/d/s/1ing timing/s tin/es/ned/s tiny/1ier/1iest
tip/ped/per/ping/s tire/s/1ing tired tissue/s title/d/s/1ing to/ed/es toad/s toast/ed/er/ing/s today toe/d/ing/s
together toilet/s tolerate/d/s/1ing tomato/es tomb/s tomorrow ton/ed/er/es/ing/s tone/d/r/s/1ing tongue/d/s/1ing
tonight tonne/s too tool/ed/ing/s tooth/ed top/ped/per/ping/s topic/s torch/ed/es/ing torture/d/r/s/1ing
total/ed/ing/led/ling/s totally touch/ed/es/ing tough/ed/er/est/ing/s tour/ed/ing/s tourism tourist/s tournament/s
toward towards towel/ed/ing/led/ling/s tower/ed/ing/s town/s toxic toy/ed/ing/s trace/d/r/s/1ing track/ed/er/ing/s
tractor/s trade/d/r/s trading tradition/s traditional traditionally traffic/s tragedy/1ies tragic trail/ed/er/ing/s
train/ed/s trainer/s training transaction/s transfer/red/ring/s transform/ed/er/ing/s transition/s translate/d/s/1ing
translation/s transparent transport/ed/er/ing/s transportation trap/ped/per/ping/s trash/ed/es/ing
travel/ed/ing/led/ling/s traveler/s traveller/s treasure/d/r/s/1ing treasury/1ies treat/ed/ing/s treatment/s
treaty/1ies tree/d/s tremble/d/s/1ing tremendous trend/s trial/ed/ing/s triangle/s tribe/s trick/ed/ing/s
trigger/ed/ing/s trip/ped/per/ping/s triumph/ed/ing/s trivial troop/ed/er/ing/s trophy/1ies tropical trouble/d/s/1ing
trousers truck/ed/er/ing/s true/r/st truly trumpet/ed/er/ing/s trunk/s trust/ed/ing/s truth/er/s
try/1ied/1ier/1ies/ing tube/r/s/1ing tulip/s tune/d/r/s/1ing tunnel/ed/ing/led/ling/s turkey/s turn/ed/s turning/s
tutor/ed/ing/s twelfth/s twelve/s twentieth/s twenty/1ies twice twig/ged/ging/s twin/ed/es/ing/ned/ning/s
twist/er/ing/s twisted two/s type/d/s/1ing typical typically tyre/s ugly/1ier/1iest ultimate ultimately umbrella/s
unable unacceptable unaware/s uncertain unchanged uncle/s unclear uncomfortable unconscious uncontrolled under
underestimate/d/s/1ing undergo/es/ing underground underline/d/s/1ing undermine/d/s/1ing underneath understand/s
understanding/s undertake/r/s/1ing underwater underwear undo/es/ing undoubtedly uneasy unemployed unemployment
unexpected unfair unfamiliar unfit unfortunate/s unfortunately unfriendly/1ier/1iest unhappy/1ier/1iest
unhealthy/1ier/1iest uniform/ed/s unimportant union/s unique unit/es/ing/s unite/s/1ing united unity/1ies universal/s
universe/s university/1ies unkind/er/est unknown/s unless unlike unlikely/1ier/1iest unlimited unlucky/1ier/1iest
unnatural unnecessary unpleasant unpopular unpredictable unreasonable unreliable unsuccessful unsuitable unsure
untidy/1ier/1iest untie/d/s until unusual unusually unwilling up/s upbringing/s update/d/s/1ing upgrade/d/s/1ing upon
upper/s upright/s upset/s/ting upside/s upstairs upward upwards urban urge/d/s/1ing urgent us/es/ing use/s/1ing used
useful useless user/s usual usually vacant vacation/ed/er/ing/s valid valley/s valuable/s value/d/r/s/1ing van/es/s
vanish/ed/es/ing variation/s varied variety/1ies various vary/1ies/ing vase/s vast/er/est vegetable/s vehicle/s
venture/d/s/1ing venue/s verb/s verdict/s verse/d/s version/s vertical/s very vessel/s veteran/s via victim/s
victory/1ies video/ed/ing/s view/ed/ing/s viewer/s village/r/s vine/s violence violent violently violin/s virtual
virtually virtue/s virus/es visa/s visible vision/s visit/ed/ing/s visitor/s visual/s vital/s vitamin/s vivid
vocabulary/1ies voice/d/s/1ing volcano/es/s volume/s volunteer/ed/ing/s vote/d/s/1ing voter/s vowel/s vulnerable
wage/d/r/s/1ing wagon/s waist/s wait/ed/ing/s waiter/s waitress/ed/es/ing wake/d/s/1ing walk/ed/er/s walking
wall/ed/ing/s wallet/s wand/s wander/ed/er/ing/s want/ed/ing/s war/es/ring/s ward/ed/er/ing/s wardrobe/s
warm/ed/er/est/ing/s warmly warmth warn/ed/s warning/s wash/ed/er/es washing/s wasp/s waste/d/r/s/1ing
watch/ed/er/es/ing water/ed/ing/s waterfall/s waterproof/ed/ing/s wave/d/r/s/1ing way/s we/d/es weak/er/est
weaken/ed/ing/s weakness/es wealth weapon/s wear/er/ing/s weather/ed/ing/s weave/d/r/s/1ing web/bed/bing/s website/s
wedding/s weed/ed/ing/s week/s weekend/ed/er/ing/s weekly/1ies weigh/ed/ing/s weight/ed/ing/s weird/ed/er/est/ing/s
welcome/d/s/1ing welfare well/ed/ing/s west western/er/s wet/s/ted/ter/test/ting whale/d/r/s/1ing what whatever wheat
wheel/ed/ing/s when whenever where whereas wherever whether which whichever while/d/s/1ing whilst whip/ped/ping/s
whisker/ed/s whisper/ed/ing/s whistle/d/s/1ing white/r/s/st/1ing who whoever whole/s whom whose why wick/ed/er/ing/s
wicket/s wide/r/st widely widen/ed/ing/s widespread widow/ed/er/s width/s wife/2ves wild/er/est/s wildlife wildly
will/ed/s willing willow/s win/ed/es/ing/s wind/ed/er/ing/s windmill/s window/s windy/1ier/1iest wine/d/s/1ing
wing/ed/er/ing/s winner/s winning/est/s winter/ed/ing/s wipe/d/r/s/1ing wire/d/s/1ing wisdom wise/d/r/s/st/1ing
wish/ed/es/ing with/er withdraw/ing/s within without witness/ed/es/ing witty/1ier/1iest wizard/s wolf/ed/ing/s/1ves
woman wonder/ed/ing/s wonderful wood/ed/s wooden wool word/ed/ing/s work/ed/s worker/s working/s world/s worldwide
worm/ed/ing/s worried worry/1ier/1ies worrying worse worship/ed/er/ing/ped/per/ping/s worst/ed/ing/s worth worthwhile
would wound/ing/s wounded wrap/ped/per/ping/s wreath/ed/es/ing/s wreck/ed/er/ing/s wrist/s write/s writer/s writing/s
written wrong/ed/ing/s wrongly yacht/ing/s yard/s yarn/s yawn/ed/ing/s yeah year/s yell/ed/ing/s
yellow/ed/er/est/ing/s yes/es yesterday/s yet yield/ed/ing/s you young/er/est youngster/s your yours yourself/1ves
youth/s zebra/s zero/ed/es/ing/s zip/ped/per/ping/s zone/d/s/1ing zoo/s
`;

const IRREGULAR = `
am are arisen arose ate awoke beaten became been began begun bent bitten bled blew blown borne bought broke brought
built burnt calves came caught children chose chosen crept crises dealt did drank drawn dreamt drew driven drove dug
eaten fallen fed feet fell felt fled flew flown forbade forgave forgiven forgot forgotten fought froze gave geese gone
got gotten grew grown had has heard held hid hung is kept knelt knew laid lain led lent lit made meant men met mice
mistaken mistook overcame oxen paid proven ran rang ridden risen rode rung said sang sank sat saw seen sent sewn
shaken shone shook shown shrank shrunk slept slid sold sought spelt spent spilt spoke sprang sprung spun stole stolen
stood struck stuck stung sung sunk swam swept sworn swum swung taken taught teeth threw thrown told took tore torn
trod trodden undergone understood underwent was went wept were withdrawn withdrew woke woken women won wore worn wrote
`;

const NAMES = `
april august december february friday i january july june monday november october saturday september sunday thursday
tuesday wednesday mondays tuesdays wednesdays thursdays fridays saturdays sundays
`;

const SENSITIVE = `
abuse abused abuser abuses abusing alcohol alcohols beer beers bet bets betted betting blood blooded blooding bloods
bomb bombed bomber bombing bombs breast breasts cancer cancers church churches cigarette cigarettes crime crimes
criminal criminals death deaths disease diseased diseases drug drugged drugging drugs drunk drunks enemies enemy fat
fated fates fats fatter fattest gambling gay gayer gayest gays god gods gun gunned gunner gunning guns hell holier
holiest holy idiot idiots illness illnesses kill killed killer killers killing killings kills lotteries lottery murder
murdered murderer murderers murdering murders naked political politics pray prayed prayer prayers praying prays prison
prisons racism rape raped rapes raping refugee refugees religion religions religious sex sexed sexes sexier sexiest
sexual sexy shoot shooter shooting shootings shoots slave slaved slaver slaves slaving smoking stupid stupider
stupidest suicide suicides terror terrorism terrorist terrorists terrors toilet toilets torture tortured torturer
tortures torturing uglier ugliest ugly victim victims violence violent virus viruses war wares warring wars weapon
weapons weed weeded weeding weeds wine wined wines wining
`;

interface Dictionary {
  /** Every word: headwords, inflected forms and names. */
  all: Set<string>;
  /** Headwords only (no inflections or names), alphabetical. */
  heads: string[];
  /** Inflected form → headword (regular forms only). */
  baseOf: Map<string, string>;
  sensitive: Set<string>;
}

let built: Dictionary | null = null;

function split(s: string): string[] {
  return s.split(/\s+/).filter(Boolean);
}

export function dictionary(): Dictionary {
  if (built) return built;
  const all = new Set<string>();
  const heads: string[] = [];
  const baseOf = new Map<string, string>();
  for (const entry of split(HEADWORDS)) {
    const [head, ...toks] = entry.split('/');
    heads.push(head);
    all.add(head);
    for (const t of toks) {
      const m = /^(\d*)([a-z]+)$/.exec(t)!;
      const form = head.slice(0, head.length - Number(m[1] || 0)) + m[2];
      all.add(form);
      if (!baseOf.has(form)) baseOf.set(form, head);
    }
  }
  for (const w of split(IRREGULAR)) all.add(w);
  for (const w of split(NAMES)) all.add(w);
  built = { all, heads, baseOf, sensitive: new Set(split(SENSITIVE)) };
  return built;
}

/** Is this (lowercase or uppercase) string a word in the dictionary? */
export function isWord(w: string): boolean {
  return dictionary().all.has(w.toLowerCase());
}

/** Words a generator may show the player (no sensitive words), optionally only headwords. */
export function displayWords(opts: { headsOnly?: boolean } = {}): string[] {
  const d = dictionary();
  const pool = opts.headsOnly ? d.heads : [...d.all];
  return pool.filter((w) => !d.sensitive.has(w)).sort();
}
