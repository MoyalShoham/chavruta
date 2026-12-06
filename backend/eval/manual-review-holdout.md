# Manual citation review, holdout split

30 cited segments drawn at random (seed 5787) from 634. For each: does the cited source say what the segment claims? Write `supported`, `partial` or `unsupported` in the Verdict line, then run `python -m chavruta.eval_answers manual --split holdout`.

**Pre-read.** Claude read all 30 before a person did, and left a note under each, in the line
"Pre-read (Claude, not a verdict)". The notes say whether the claim is in the cited text and what
to look at; they are not verdicts. The Verdict lines were then proposed by Claude, after reading each
claim in its context in the answer, and approved by the maintainer (all 30 supported). Of the 30, 28 claims are quoted word for word
from the cited source, one (20) is only a location, and one (29) matches the cited Hebrew. Nine
notes ask you to check an attribution or a context (2, 7, 8, 9, 13, 17, 20, 28, 29); 9 and 28 most
need your own judgment.

## 1. q105 segment 7

**Question:** Where does it say that whoever eats without saying a blessing is as if he stole from God?

**Claim:** however little one intends to eat or drink, the blessing is first recited and then the refreshment is taken.

**Cited: Mishneh Torah, Blessings 1:2** — ומדברי סופרים לברך על כל מאכל תחלה ואחר כך יהנה ממנו ואפילו נתכוין לאכול או לשתות כל שהוא מברך ואח"כ יהנה וכן אם הריח ריח טוב מברך ואחר כך יהנה ממנו וכל הנהנה בלא ברכה מעל וכן מדברי סופרים לברך אחר כל מה שיאכל וכל מה שישתה והוא שישתה רביעית והוא שיאכל כזית ומטעמת אינה צריכה ברכה לא לפניה ולא לאחריה עד רביעית. / It is also an ordinance of the Sages that before partaking of any food, a blessing is first recited and then it is eaten. And however little one intends to eat or drink, the blessing is first recited and then the refreshment is taken. So too, one who wishes to smell a fragrant odor first recites the blessing and then enjoys the fragrance. Whoever partakes of any enjoyment without reciting a blessing commits a trespass. It is also an ordinance of the sages that a blessing is to be recited after eating or drinking, provided that the quantity drunk is at least a quarter of a log (equal to the volume of an egg and a half), and the food eaten is at least as much as an olive in size. A cook who is tasting food does not need to recite a blessing before or after doing so, provided that the quantity tasted is less than a quarter of a log.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 2. q053 segment 13

**Question:** What blessing is said on seeing a place where miracles were done for Israel?

**Claim:** his son, and his grandson

**Cited: Mishneh Torah, Blessings 10:9** — הרואה מקום שנעשו נסים לישראל כגון ים סוף ומעברות הירדן אומר ברוך אתה יי' אלהינו מלך העולם שעשה נסים לאבותינו במקום הזה וכן כל מקום שנעשו בו נסים לרבים אבל מקום שנעשה בו נס ליחיד אותו היחיד ובנו ובן בנו מברך ברוך אתה יי' אלהינו מלך העולם שעשה לי נס במקום הזה או שעשה נס לאבותי במקום הזה הרואה גוב אריות וכבשן האש שהושלך בו חנניה מישאל ועזריה מברך ברוך אתה יי' אלהינו מלך העולם שעשה נס לצדיקים במקום הזה הרואה מקום שעובדין בו עכו"ם מברך ברוך אתה יי' אלהינו מלך העולם שנתן ארך אפים לעוברי רצונו מקום שנעקרה ממנו עכו"ם אם בארץ ישראל הוא מברך שעקר עכו"ם מארצנו ואם בחוץ לארץ הוא מברך שעקר עכו"ם ממקום הזה ואומר בשתיהן כשם שעקרת ממקום זה כך תעקר מכל מקומות ותשיב לב עובדיהם לעבדך. / On seeing a place where miracles had been wrought for Israel, such as the Red Sea or the fords of the Jordan, which the Israelites crossed with Joshua, one says "Blessed art Thou, O Lord our God, King of the Universe, Who wroughtest miracles for our fathers in this place." This blessing is also said in any place where miracles had been vouchsafed to a multitude. But where a miracle had been vouchsafed to an individual, he, his son, and his grandson, also say the blessing "Blessed art Thou, O Lord our God, King of the 

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. It is only a fragment ("he, his son, and his grandson"): check the answer uses it for a miracle done for an individual, as the Rambam does.

Verdict: supported

Reviewer note: 

## 3. q020 segment 9

**Question:** Which verse says Abraham rose early in the morning to the place where he had stood before God?

**Claim:** "Abraham instituted the morning Tefillah"

**Cited: Berakhot 26b:5** — תניא כוותיה דר' יוסי ברבי חנינא ותניא כוותיה דרבי יהושע בן לוי תניא כוותיה דרבי יוסי בר' חנינא אברהם תקן תפלת שחרית שנא' (בראשית יט, כז) וישכם אברהם בבקר אל המקום אשר עמד שם ואין עמידה אלא תפלה שנאמר (תהלים קו, ל) ויעמד פינחס ויפלל / There is a teaching in agreement with both of them. There is a teaching in agreement with R. Jose b. R. Hannina: Abraham instituted the morning Tefillah; as it is said, "And Abraham got up early in the morning to the place where he had stood" (Gen. xix. 27) — "standing" means prayer; as it is said, "Then stood up Phineas and prayed" (Ps. cvi. 30).

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 4. q047 segment 7

**Question:** Where does it say that even if a snake is wrapped around one's heel one should not interrupt prayer?

**Claim:** in order to direct their heart to their Father in Heaven

**Cited: Berakhot 30b:14** — מתני׳ אין עומדין להתפלל אלא מתוך כובד ראש חסידים הראשונים היו שוהין שעה אחת ומתפללין כדי שיכוונו לבם לאביהם שבשמים אפי' המלך שואל בשלומו לא ישיבנו ואפי' נחש כרוך על עקבו לא יפסיק: / MISHNAH One must not stand up to say the Tefillah except in a serious frame of mind. The pious men of old used to wait an hour and then say the Tefillah, in order to direct their heart to their Father in Heaven. Even when a king greets him, he must not respond ; and though a serpent be wound round his heel, he must not interrupt.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 5. q092 segment 3

**Question:** מה מברכים כשמתעוררים בבוקר לפי הגמרא?

**Claim:** When he puts on his garments, he recites, "...who clothest the naked." When he puts on his headgear he recites, "...who crownest Israel with glory."

**Cited: Mishneh Torah, Prayer and the Priestly Blessing 7:4** — כששומע קול התרנגולים מברך ברוך אתה יי' אלהינו מלך העולם הנותן לשכוי בינה להבחין בין יום ובין לילה כשלובש בגדיו מברך ברוך אתה יי' אלהינו מלך העולם מלביש ערומים כשמניח סדינו על ראשו מברך ברוך אתה יי' אלהינו מלך העולם עוטר ישראל בתפארה כשמעביר ידיו על עיניו מברך פוקח עורים כשישב על מטתו מברך מתיר אסורים כשמוריד רגליו מן המטה ומניחם על גבי קרקע מברך רוקע הארץ על המים כשעומד מברך זוקף כפופים כשנוטל ידיו מברך אשר קדשנו במצותיו וצונו על נטילת ידים כשרוחץ פניו מברך ברוך אתה יי' אלהינו מלך העולם המעביר חבלי שינה מעיני ותנומה מעפעפי יהי רצון מלפניך יי' אלהי ואלהי אבותי שתרגילני לדבר מצוה ואל תרגילני לדבר עבירה ועון ותשלט בי יצר טוב ואל ישלוט בי יצר רע ותחזקני במצותיך ותן חלקי בתורתך ותתנני לחן ולחסד ולרחמים בעיניך ובעיני כל רואי ותגמלני חסדים טובים ברוך אתה יי' גומל חסדים טובים. / When he hears the crowing of the cock, he recites the blessing, "Blessed art Thou, O Lord our God, King of the Universe , who hast given to the cock intelligence to distinguish between day and night." When he puts on his garments, he recites, "Blessed art Thou, O Lord our God, King of the Universe, who clothest the naked." When he puts on his headgear he recites, "Blessed art Thou, O Lord our God, King of the Unive

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 6. q096 segment 1

**Question:** Where does the Gemara say one should pray in a house with windows?

**Claim:** א"ר חייא בר אבא לעולם יתפלל אדם בבית שיש בו חלונות

**Cited: Berakhot 31a:19** — א"ר חייא בר אבא לעולם יתפלל אדם בבית שיש בו חלונות שנאמר (דניאל ו, יא) וכוין פתיחן ליה וגו' / R. Hiyya b. Abba said : A man should always pray in a room which has windows ; as it is said, "Now his windows were open in his upper chamber towards Jerusalem" (Dan. vi. 11).

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 7. q126 segment 13

**Question:** האם צריך להתגבר כארי לעמוד בבוקר לעבודת הבורא?

**Claim:** "עד חצות לילה היה עוסק בדברי תורה מכאן ואילך בשירות ותשבחות"

**Cited: Berakhot 3b:22** — רבי זירא אמר עד חצות לילה היה מתנמנם כסוס מכאן ואילך היה מתגבר כארי רב אשי אמר עד חצות לילה היה עוסק בדברי תורה מכאן ואילך בשירות ותשבחות. / R. Zera said : Until midnight David used to slumber like a horse, but from thence he grew strong like a lion. Rab Ashe said : Until midnight he was occupied with words of Torah, but from thence with psalms and praises.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. It is Rav Ashi's view, while the question is about R. Zera's "strong like a lion": check the answer attributes it to Rav Ashi.

Verdict: supported

Reviewer note: 

## 8. q000 segment 11

**Question:** Where in the Torah is the verse 'Hear, O Israel, the Lord is our God, the Lord is one'?

**Claim:** R. Judah says in the name of R. Eleazar b. 'Azariah : When one reads the Shema' he must make it audible to his ear

**Cited: Berakhot 15a:22** — אלא לעולם רבי יהודה ואפי' לכתחלה נמי ולא קשיא הא דידיה הא דרביה דתנן רבי יהודה אומר משום ר' אלעזר בן עזריה הקורא את שמע צריך שישמיע לאזנו שנאמר (דברים ו, ד) שמע ישראל ה' אלהינו ה' אחד אמר ליה רבי מאיר הרי הוא אומר אשר אנכי מצוך היום על לבבך אחר כונת הלב הן הן הדברים / It is certainly in agreement with R. Judah, even though it be ab initio ; and there is no contradiction. The latter is his own opinion, the other the opinion of his teacher. For there is a teaching : R. Judah says in the name of R. Eleazar b. 'Azariah : When one reads the Shema' he must make it audible to his ear ; as it is said, "Hear, O Israel, the Lord our God, the Lord is one" (Deut. vi. 4). R. Meir said to him : Behold the Scriptures state, "And these words which I command thee this day shall be upon thy heart" (ibid. v. 6), i.e. the words depend on the Kawwanah of the heart. Since thou hast reached so far, thou mayest even suppose that

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. Check the answer attributes it to R. Judah in the name of R. Eleazar b. Azariah.

Verdict: supported

Reviewer note: 

## 9. q103 segment 1

**Question:** למה צריך לסמוך גאולה לתפילה?

**Claim:** דְּטַעֲמָא דְּבָעֵינָן לְמִסְמָךְ גְּאֻלָּה לִתְפִלָּה, מִשּׁוּם דִּכְתִּיב יַעַנְךָ ה' בְּיוֹם צָרָה (תְּהִלִּים כ, א) וְסָמִיךְ לֵיהּ יִהְיוּ לְרָצוֹן אִמְרֵי פִי (תְּהִלִּים יט, טו), וְשַׁבָּת לָאו זְמַן צָרָה

**Cited: Shulchan Arukh, Orach Chayim 111:1** — צָרִיךְ לִסְמֹךְ גְּאֻלָּה לִתְפִלָּה וְלֹא יַפְסִיק בֵּינֵיהֶם, אֲפִלּוּ בְּאָמֵן אַחַר גָּאַל יִשְׂרָאֵל וְלֹא בְּשׁוּם פָּסוּק, חוּץ מֵה' שְׂפָתַי תִּפְתָּח (תְּהִלִּים נא, יז) . הַגָּה: וְיֵשׁ אוֹמְרִים שֶׁמֻּתָּר לַעֲנוֹת אָמֵן עַל גָּאַל יִשְׂרָאֵל, וְכֵן נוֹהֲגִין (טוּר) . וְיֵשׁ אוֹמְרִים הָא דְּצָרִיךְ לִסְמֹךְ גְּאֻלָּה לִתְפִלָּה, הַיְנוּ דַּוְקָא בְּחֹל אוֹ בְּיוֹם טוֹב, אֲבָל בְּשַׁבָּת אֵין צֹרֶךְ (פי' דְּטַעֲמָא דְּבָעֵינָן לְמִסְמָךְ גְּאֻלָּה לִתְפִלָּה, מִשּׁוּם דִּכְתִּיב יַעַנְ ךְ ה' בְּיוֹם צָרָה (תְּהִלִּים כ, א) וְסָמִיךְ לֵיהּ יִהְיוּ לְרָצוֹן אִמְרֵי פִי (תְּהִלִּים יט, טו) , וְשַׁבָּת לָאו זְמַן צָרָה, וְלַעֲנִיּוּת דַּעְתִּי נִרְאֶה דְּמַה שֶּׁאֵין כֵּן בְּיוֹם טוֹב, הוּא מִשּׁוּם שֶׁהֵם יְמֵי הַדִּין כְּדִתְנַן בְּמִשְׁנָה ב' פ"ק דְּרֹאשׁ הַשָּׁנָה בְּפֶסַח, עַל הַתְּבוּאָה וְכו') (הַגָּהַת אֲשֵׁרִ"י פ"ק דִּבְרָכוֹת וְכָל בּוֹ הִלְכוֹת שַׁבָּת וּמַהֲרִי"ל הל' יוֹם טוֹב) , וְטוֹב לְהַחְמִיר אִם לֹא בְּמָקוֹם שֶׁצָּרִיךְ לְכָךְ (טוּר) .

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. But it is the Rema's gloss, giving the reason of those who say Shabbat needs no juxtaposition. Whether the answer presents it as that view or as the general reason needs your judgment.

Verdict: supported

Reviewer note: 

## 10. q153 segment 17

**Question:** What blessing is said over bread?

**Claim:** The blessing for bread at the beginning of the meal and the Grace at the end cover all these which are contributory to the meal.

**Cited: Mishneh Torah, Blessings 4:11** — דברים הבאים בתוך הסעודה והן מחמת הסעודה אינן צריכין ברכה לפניהם ולא לאחריהם אלא ברכת המוציא שבתחלה וברכת המזון שבסוף פוטרת הכל שהכל טפלה לסעודה ודברים שאינן מחמת הסעודה שבאו בתוך הסעודה טעונין ברכה לפניהם ולא לאחריהם ודברים הבאים לאחר הסעודה בין מחמת הסעודה בין שלא מחמת הסעודה טעונין ברכה לפניהן ולאחריהם. / Dishes served in the course of the meal and which are part of the meal need no blessing to be said before or after partaking of them. The blessing for bread at the beginning of the meal and the Grace at the end cover all these which are contributory to the meal. Dishes not part of the meal, but which are served in the course of the meal, require a blessing to be said before they are eaten but none afterwards. Dishes served after the meal is over, whether they belong to the meal or not, require a blessing to be said before they are eaten and a blessing afterwards.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 11. q018 segment 9

**Question:** Where does God tell Abraham to take Isaac and offer him on a mountain?

**Claim:** "And Abraham called the name of that place Adonai-jireh; as it is said to this day: 'In the mount where the LORD is seen.'"

**Cited: Genesis 22:14** — וַיִּקְרָ֧א אַבְרָהָ֛ם שֵֽׁם־הַמָּק֥וֹם הַה֖וּא יְהוָ֣ה ׀ יִרְאֶ֑ה אֲשֶׁר֙ יֵאָמֵ֣ר הַיּ֔וֹם בְּהַ֥ר יְהוָ֖ה יֵרָאֶֽה׃ / And Abraham called the name of that place Adonai-jireh; as it is said to this day: ‘In the mount where the LORD is seen.’

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 12. q051 segment 11

**Question:** How many people who ate together are obligated to make a zimmun?

**Claim:** Three who have eaten together are not permitted to separate [before Grace], and, similarly with four or five. Six may divide themselves [into two parties for Zimmun] up to ten. But ten may not divide themselves up, [and similarly] up to twenty.

**Cited: Berakhot 50a:17** — מתני׳ ג' שאכלו כאחת אינן רשאין ליחלק וכן ד' וכן חמשה ו' נחלקין עד עשרה ועשרה אין נחלקין עד כ' / MISHNAH Three who have eaten together are not permitted to separate [before Grace], and, similarly with four or five. Six may divide themselves [into two parties for Zimmun] up to ten. But ten may not divide themselves up, [and similarly] up to twenty.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 13. q147 segment 15

**Question:** What blessing is said on seeing a rainbow?

**Claim:** we do not say a conclusion for this b'rochoh

**Cited: Tosafot on Berakhot 59a:12:1** — הלכך נימרינהו לתרוייהו - אומר ר"י דאין חותמין בברוך בברכה זו והיכי מברך ברוך אתה ה' אלהינו מלך העולם נאמן בבריתו וקיים בשבועתו וזוכר הברית: / THEREFORE WE WILL SAY THEM BOTH. Rav Popo says that since two feasible phrases were suggested for this b’rochoh to be said upon seeing a rainbow, we should recite both. R’I says that we do not say a conclusion for this b’rochoh. And how do we recite it? Blessed are you Hashem our G-d, King of the universe who is trustworthy in his covenant, and fulfills his promise and remembers his covenant.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. It is the Ri's view in Tosafot: check the answer attributes it to him and not to the Gemara.

Verdict: supported

Reviewer note: 

## 14. q053 segment 1

**Question:** What blessing is said on seeing a place where miracles were done for Israel?

**Claim:** הָרוֹאֶה מָקוֹם שֶׁנַּעֲשׂוּ בוֹ נִסִּים לְיִשְׂרָאֵל, אוֹמֵר בָּרוּךְ שֶׁעָשָׂה נִסִּים לַאֲבוֹתֵינוּ בַּמָּקוֹם הַזֶּה

**Cited: Mishnah Berakhot 9:1** — הָרוֹאֶה מָקוֹם שֶׁנַּעֲשׂוּ בוֹ נִסִּים לְיִשְׂרָאֵל, אוֹמֵר בָּרוּךְ שֶׁעָשָׂה נִסִּים לַאֲבוֹתֵינוּ בַּמָּקוֹם הַזֶּה. מָקוֹם שֶׁנֶּעֶקְרָה מִמֶּנּוּ עֲבוֹדָה זָרָה, אוֹמֵר בָּרוּךְ שֶׁעָקַר עֲבוֹדָה זָרָה מֵאַרְצֵנוּ: / If one sees a place where miracles have been done for Israel, he says, “Blessed be the One who made miracles for our ancestors in this place.” [If one sees] a place from which idolatry has been uprooted, he should say, “Blessed be the One who removed idolatry from our land.”

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 15. q062 segment 3

**Question:** Where does Rabbi Yochanan say 'this is the bone of my tenth son'?

**Claim:** "it matters not whether one does much or little, so long as he directs his heart to Heaven!"

**Cited: Berakhot 5b:14** — רבי אליעזר חלש על לגביה רבי יוחנן חזא דהוה קא גני בבית אפל גלייה לדרעיה ונפל נהורא חזייה דהוה קא בכי ר' אליעזר א"ל אמאי קא בכית אי משום תורה דלא אפשת שנינו אחד המרבה ואחד הממעיט ובלבד שיכוין לבו לשמים ואי משום מזוני לא כל אדם זוכה לשתי שלחנות ואי משום בני דין גרמא דעשיראה ביר / R. Eleazar was ill and R. Johanan went in to visit him. He saw that he was lying in a dark room, so he bared his arm and a brightness was radiated therefrom. He then noticed that R. Eleazar was weeping. He said to him, "Why weepest thou? Is it because thou hast not applied thyself sufficiently to the study of Torah ? We have learnt that it matters not whether one does much or little, so long as he directs his heart to Heaven ! Is it because of [the lack of] food? Not everyone has the merit of two tables! Is it because of childlessness? This is the bone of my tenth son!"

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. It is R. Yochanan's comfort to R. Eleazar in the same story the question asks about.

Verdict: supported

Reviewer note: 

## 16. q034 segment 17

**Question:** From what time may one recite the Shema in the evening, according to the Mishnah?

**Claim:** He said to them: if it is not yet dawn you are still obligated to recite.

**Cited: Mishnah Berakhot 1:1** — מֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּעַרְבִית. מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִים לֶאֱכֹל בִּתְרוּמָתָן, עַד סוֹף הָאַשְׁמוּרָה הָרִאשׁוֹנָה, דִּבְרֵי רַבִּי אֱלִיעֶזֶר. וַחֲכָמִים אוֹמְרִים, עַד חֲצוֹת. רַבָּן גַּמְלִיאֵל אוֹמֵר, עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר. מַעֲשֶׂה שֶׁבָּאוּ בָנָיו מִבֵּית הַמִּשְׁתֶּה, אָמְרוּ לוֹ, לֹא קָרִינוּ אֶת שְׁמַע. אָמַר לָהֶם, אִם לֹא עָלָה עַמּוּד הַשַּׁחַר, חַיָּבִין אַתֶּם לִקְרוֹת. וְלֹא זוֹ בִּלְבַד, אֶלָּא כָּל מַה שֶּׁאָמְרוּ חֲכָמִים עַד חֲצוֹת, מִצְוָתָן עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר. הֶקְטֵר חֲלָבִים וְאֵבָרִים, מִצְוָתָן עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר. וְכָל הַנֶּאֱכָלִים לְיוֹם אֶחָד, מִצְוָתָן עַד שֶׁיַּעֲלֶה עַמּוּד הַשָּׁחַר. אִם כֵּן, לָמָּה אָמְרוּ חֲכָמִים עַד חֲצוֹת, כְּדֵי לְהַרְחִיק אֶת הָאָדָם מִן הָעֲבֵרָה: / From what time may one recite the Shema in the evening? From the time that the priests enter [their houses] in order to eat their terumah until the end of the first watch, the words of Rabbi Eliezer. The sages say: until midnight. Rabban Gamaliel says: until dawn. Once it happened that his sons came home [late] from a wedding feast and they said to him: we have not yet recited the [evening] Shema. He said to them: 

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. It is Rabban Gamliel's answer to his sons.

Verdict: supported

Reviewer note: 

## 17. q102 segment 1

**Question:** Where does the Gemara discuss reciting the Shema close to the prayer (redemption next to prayer)?

**Claim:** ואנן קיי״ל כר' יוחנן דאמר לקמן (ברכות דף ד:) איזהו בן העולם הבא זה הסומך גאולה של ערבית לתפלה

**Cited: Tosafot on Berakhot 2a:1:1** — מאימתי קורין וכו' – פי' רש"י ואנן היכי קרינן מבעוד יום ואין אנו ממתינין לצאת הכוכבים כדמפרש בגמרא על כן פירש רש"י שקריאת שמע שעל המטה עיקר והוא לאחר צאת הכוכבים. והכי איתא בירושלמי אם קרא קודם לכן לא יצא ואם כן למה אנו מתפללין קריאת שמע בבית הכנסת כדי לעמוד בתפלה מתוך דברי תורה. תימא לפירושו והלא אין העולם רגילין לקרות סמוך לשכיבה אלא פרשה ראשונה (לקמן ברכות דף ס:) ואם כן שלש פרשיות היה לו לקרות. ועוד קשה דצריך לברך בקריאת שמע שתים לפניה ושתים לאחריה בערבית. ועוד דאותה קריאת שמע סמוך למטה אינה אלא בשביל המזיקין כדאמר בסמוך (דף ה.) ואם תלמיד חכם הוא אינו צריך. ועוד קשה דא״כ פסקינן כרבי יהושע בן לוי דאמר תפלות באמצע תקנום פ' באמצע בין שני קריאת שמע בין קריאת שמע של שחרית ובין קריאת שמע של ערבית. ואנן קיי״ל כר' יוחנן דאמר לקמן (ברכות דף ד:) איזהו בן העולם הבא זה הסומך גאולה של ערבית לתפלה. לכן פי' ר״ת דאדרבה קריאת שמע של בית הכנסת עיקר. ואם תאמר היאך אנו קורין כל כך מבעוד יום. ויש לומר דקיימא לן כרבי יהודה דאמר בפרק תפלת השחר (ברכות דף כו.) דזמן תפלת מנחה עד פלג המנחה דהיינו אחד עשר שעות פחות רביע ומיד כשיכלה זמן המנחה מתחיל זמן ערבית. ואם תאמר היאך אנו מתפללין תפלת מנחה סמוך לחשכה ואפילו לאחר פלג המנחה. יש לומר דקיימא לן כרבנן דאמרי זמן תפלת המנחה עד הערב ואמרינן לקמן (ברכות דף כז.) 

Pre-read (Claude, not a verdict): Quoted word for word (checked against the full text sent, which the sheet cuts at 1,200 characters). It is part of Rabbenu Tam's argument in Tosafot: check the answer does not present it as the Gemara.

Verdict: supported

Reviewer note: 

## 18. q086 segment 7

**Question:** Where does Rabbi Akiva say 'everything the Merciful One does is for the good'?

**Claim:** He went and spent the night in the field, having with him a cock, an ass and a lamp.

**Cited: Berakhot 60b:13** — כי הא דרבי עקיבא דהוה קאזיל באורחא מטא לההיא מתא בעא אושפיזא לא יהבי ליה אמר כל דעביד רחמנא לטב אזל ובת בדברא והוה בהדיה תרנגולא וחמרא ושרגא אתא זיקא כבייה לשרגא אתא שונרא אכליה לתרנגולא אתא אריה אכליה לחמרא אמר כל דעביד רחמנא לטב ביה בליליא אתא גייסא שבייה למתא אמר להו לאו אמרי לכו כל מה שעושה הקדוש ברוך הוא / As when R.'Akiba was journeying by the way, he came to a certain town and asked for hospitality, but it was refused him ; so he exclaimed, "Whatever the All - merciful does is for the best." He went and spent the night in the field, having with him a cock, an ass and a lamp. A gust of wind came and extinguished the lamp, a cat came and ate the cock, and a lion came and devoured the ass ; but he exclaimed, "Whatever the All-merciful does is for the best." That same night a band of robbers came and captured the town. He thereupon said to them, "Did I not tell you that whatever the Holy One, blessed be He, does is

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 19. q130 segment 1

**Question:** האם מניחים תפילין בשבת?

**Claim:** "בְּשַׁבָּת וְיוֹם טוֹב אָסוּר לְהָנִיחַ תְּפִלִּין, מִפְּנֵי שֶׁהֵם עַצְמָם אוֹת וְאִם מְנִיחִים בָּהֶם אוֹת אַחֵר, הָיָה זִלְזוּל לָאוֹת שֶׁלָּהֶם."

**Cited: Shulchan Arukh, Orach Chayim 31:1** — בְּשַׁבָּת וְיוֹם טוֹב אָסוּר לְהָנִיחַ תְּפִלִּין, מִפְּנֵי שֶׁהֵם עַצְמָם אוֹת וְאִם מְנִיחִים בָּהֶם אוֹת אַחֵר, הָיָה זִלְזוּל לָאוֹת שֶׁלָּהֶם.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 20. q146 segment 5

**Question:** מה מברכים על הברקים ועל הרעמים?

**Claim:** (ברכות נד ע"א)

**Cited: Berakhot 54a:2** — על הזיקין ועל הזועות ועל הרעמים ועל הרוחות ועל הברקים אומר ברוך שכחו וגבורתו מלא עולם על ההרים ועל הגבעות ועל הימים ועל הנהרות ועל המדברות אומר ברוך עושה בראשית רבי יהודה אומר הרואה את הים הגדול אומר ברוך שעשה את הים הגדול בזמן שרואהו לפרקים / For shooting stars, earthquakes, thunders, storms and lightnings he says, "Blessed...Whose strength and might fill the world." For mountains, hills, seas, rivers and deserts he says, "Blessed... Who hast made the creation." R. Judah states: He who beholds the ocean says, "Blessed... Who hast made the ocean," but only when he beholds it at intervals.

Pre-read (Claude, not a verdict): The claim is only a location, (ברכות נד ע"א), and the cited source is Berakhot 54a:2, which is the blessing over lightning and thunder. There is little to judge: your call whether to count it.

Verdict: supported

Reviewer note: 

## 21. q117 segment 7

**Question:** מה זמן תפילת השחר לפי הרמב"ם?

**Claim:** שכשם שתפלה מצוה מן התורה כך מצוה מדבריהם להתפלל אותה בזמנה כמו שתקנו לנו חכמים ונביאים

**Cited: Mishneh Torah, Prayer and the Priestly Blessing 3:1** — תפלת השחר מצותה שיתחיל להתפלל עם הנץ החמה וזמנה עד סוף שעה רביעית שהיא שלישית היום ואם עבר או טעה והתפלל אחר ארבע עד חצות היום יצא ידי חובת תפלה אבל לא יצא ידי חובת תפלה בזמנה שכשם שתפלה מצוה מן התורה כך מצוה מדבריהם להתפלל אותה בזמנה כמו שתקנו לנו חכמים ונביאים. / In order that the duty may be properly fulfilled, the morning service should begin at sunrise. It may however be recited till the close of the fourth hour after dawn, that is, till the lapse of one third of the day. And if one transgressed, wittingly or in error, and recited the Service after the fourth hour, and before noon, he has fulfilled the duty of reciting the prayer, but not that of reciting it at the right time. For even as prayer is a precept of the Torah, so it is an ordinance of our teachers to offer it at the proper time, as appointed by the sages and prophets.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 22. q098 segment 3

**Question:** איפה כתוב שכל המתפלל צריך שיכוין את לבו לשמים?

**Claim:** סימן לדבר (תהלים י, יז) תכין לבם תקשיב אזנך

**Cited: Berakhot 31a:17** — ת"ר המתפלל צריך שיכוין את לבו לשמים אבא שאול אומר סימן לדבר (תהלים י, יז) תכין לבם תקשיב אזנך / Our Rabbis have taught : He who prays must direct his heart to Heaven. Abba Saul said: A [Biblical] indication for this matter is : "Thou wilt direct their heart, Thou wilt cause Thine ear to attend" (Ps. x. 17).

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 23. q054 segment 5

**Question:** מה מברכים על שמועות רעות?

**Claim:** שמע שמועה רעה מברך ברוך דיין האמת

**Cited: Mishneh Torah, Blessings 10:3** — שמע שמועה טובה מברך ברוך אתה יי' אלהינו מלך העולם הטוב והמטיב שמע שמועה רעה מברך ברוך דיין האמת וחייב אדם לברך על הרעה בטוב נפש כדרך שמברך על הטובה בשמחה שנאמר ואהבת את יי' אלהיך וגו' ובכל מאדך ובכלל אהבה היתירה שנצטוינו בה שאפילו בעת שייצר לו יודה וישבח בשמחה. / On hearing good news, one says, "Blessed art thou, O Lord our God, King of the Universe, Who art good, and doest good." On hearing evil tidings, one says, "Blessed be the true judge." A person has to bless God with good will, for ill fortune, just as he has to bless Him with joy for good fortune, as it is said "And thou shalt love the Lord thy God with all thine heart, with all thy soul and with all thy might." (Deuteronomy 6:5). In the abounding love of God enjoined upon us, it is implied that even in distress, one should thank and praise Him with joy.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 24. q098 segment 5

**Question:** איפה כתוב שכל המתפלל צריך שיכוין את לבו לשמים?

**Claim:** (שמואל א א, יג) וחנה היא מדברת על לבה מכאן למתפלל צריך שיכוין לבו

**Cited: Berakhot 31a:27** — אמר רב המנונא כמה הלכתא גברוותא איכא למשמע מהני קראי דחנה (שמואל א א, יג) וחנה היא מדברת על לבה מכאן למתפלל צריך שיכוין לבו רק שפתיה נעות מכאן למתפלל שיחתוך בשפתיו וקולה לא ישמע מכאן שאסור להגביה קולו בתפלתו ויחשבה עלי לשכורה מכאן ששכור אסור להתפלל / Rab Hamnuna said : How many weighty Halakot there are to be learnt from the passage relating to Hannah ! "Now Hannah, she spake in her heart" (I Sam. i. 13) — hence it is deduced that one who prays must direct his heart. "Only her lips moved" — hence, one who prays must pronounce [the words] with his lips. "But her voice was not heard" — hence, it is forbidden to raise the voice when praying. "Therefore Eli thought she had been drunken" — hence, it is forbidden to pray when intoxicated. "And Eli said to her. How long wilt thou be drunken?" (ibid. v. 14) — [[fol. 31 b.]] R. Eleazar said:

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 25. q128 segment 1

**Question:** מה מברכים אחרי היציאה מבית הכסא?

**Claim:** ואחר שיצא מברך ברוך אתה יי' אלהינו מלך העולם אשר יצר את האדם בחכמה וברא בו נקבים נקבים חלולים חלולים גלוי וידוע לפני כסא כבודך שאם יסתם אחד מהם או אם יפתח אחד מהם אי אפשר להתקיים אפילו שעה אחת ברוך אתה יי' רופא כל בשר ומפליא לעשות

**Cited: Mishneh Torah, Prayer and the Priestly Blessing 7:5** — וכל זמן שיכנס לבית הכסא אומר קודם שיכנס התכבדו מכובדים קדושים משרתי עליון עזרוני עזרוני שמרוני שמרוני המתינו לי עד שאכנס ואצא שזה דרכן של בני אדם ואחר שיצא מברך ברוך אתה יי' אלהינו מלך העולם אשר יצר את האדם בחכמה וברא בו נקבים נקבים חלולים חלולים גלוי וידוע לפני כסא כבודך שאם יסתם אחד מהם או אם יפתח אחד מהם אי אפשר להתקיים אפילו שעה אחת ברוך אתה יי' רופא כל בשר ומפליא לעשות. / When one goes to the toilet, he says before entering, "Honoured be ye, O honoured and holy ones, ministers of the Supreme. Protect me, protect me; tarry for me when I enter and till I leave; for this is the way of the children of men". After leaving, he recites the blessing, "Blessed art Thou, O Lord our God, King of the Universe, who hast formed man in wisdom and created in him many orifices and vessels. If one of these should close or one of these open, it would be impossible to exist even for a single hour. Blessed art Thou, O Lord, who healest all flesh and doest wondrously."

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 26. q051 segment 1

**Question:** How many people who ate together are obligated to make a zimmun?

**Claim:** שלשה שאכלו כאחת חייבין לזמן

**Cited: Berakhot 45a:4** — מתני׳ שלשה שאכלו כאחת חייבין לזמן אכל דמאי ומעשר ראשון שנטלה תרומתו מעשר שני והקדש שנפדו והשמש שאכל כזית והכותי מזמנין עליו / MISHNAH Three who ate together are under the obligation of Zimmun. One who has eaten Demai, or the first tithe from which Terumah has been taken, or the second tithe or food belonging to the Sanctuary which had been redeemed, and the attendant who has eaten food the size of an olive and the Samaritan may be included for Zimmun.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 27. q022 segment 1

**Question:** איפה כתוב ואהבת את ה' אלהיך בכל לבבך?

**Claim:** וְאָ֣הַבְתָּ֔ אֵ֖ת יְהוָ֣ה אֱלֹהֶ֑יךָ בְּכָל־לְבָבְךָ֥ וּבְכָל־נַפְשְׁךָ֖ וּבְכָל־מְאֹדֶֽךָ׃

**Cited: Deuteronomy 6:5** — וְאָ֣הַבְתָּ֔ אֵ֖ת יְהוָ֣ה אֱלֹהֶ֑יךָ בְּכָל־לְבָבְךָ֥ וּבְכָל־נַפְשְׁךָ֖ וּבְכָל־מְאֹדֶֽךָ׃ / And thou shalt love the LORD thy God with all thy heart, and with all thy soul, and with all thy might.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 

## 28. q154 segment 3

**Question:** מה דין ברכת התורה לפני הלימוד בבוקר?

**Claim:** שכבר נפטר באהבה רבה והוא ששנה על אתר פירוש לאלתר שלמד מיד באותו מקום

**Cited: Tosafot on Berakhot 11b:10:1** — שכבר נפטר באהבה רבה - עד הלכך נימרינהו לכולהו. בירושלמי יש הא דאמרי' שכבר נפטר באהבה רבה והוא ששנה על אתר פירוש לאלתר שלמד מיד באותו מקום. ונשאל להרב ר' יצחק כגון אנו שאין אנו לומדין מיד לאחר תפלת השחר שאנו טרודין והולכים כך בלא למוד עד אמצע היום או יותר אמאי אין אנו מברכין ברכת התורה פעם אחרת כשאנו מתחילין ללמוד. והשיב ר"י דלא קיימא לן כאותו ירושלמי הואיל וגמר' שלנו לא אמרו ואין צריך לאלתר ללמוד. ועוד אפי' לפי הירושלמי דוקא אהבה רבה דלא הוי עיקר ברכה לברכת התורה דעיקר אהבה רבה לק"ש נתקן ובשביל היא אינו נפטר מברכת התורה אלא אם ילמוד מיד וגם לא יעשה היסח הדעת. אבל ברכת אשר בחר בנו וברכת לעסוק בדברי תורה שהן עיקר לברכת התורה פוטרת כל היום. וא"ת מאי שנא מסוכה שצריך לברך על כל סעודה וסעודה לישב בסוכה. וי"ל דשאני תורה שאינו מייאש דעתו דכל שעה אדם מחוייב ללמוד דכתיב והגית בו יומם ולילה והוי כמו יושב כל היום בלא הפסק. אבל אכילה בסוכה יש שעה קבועה. וא"ת מפני מה אין אנו מברכין לישן בסוכה. וי"ל דברכה דאכילה שמברכין לישב פוטרתו. א"נ משום שמא לא יישן והוי ברכה לבטלה שהרי אין בידו לישן כל שעה שירצה. והיה אומר ר"ת כשאדם עומד ממטתו בלילה (בשחרית) ללמוד שא"צ לברך ברכת התורה מפני שברכת התורה של אתמול שחרית פוטרת עד שחרית אחרת ולא נהירא. והצרפתים נהגו לומר פסוקים וברכת כהנים וגם אלו דברים שאין להם ש

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source. It is the Yerushalmi, which the Ri says we do not follow. This is a practical question: check the answer does not present it as the halakha.

Verdict: supported

Reviewer note: 

## 29. q147 segment 1

**Question:** What blessing is said on seeing a rainbow?

**Claim:** "Blessed. ..Who remembrest the Covenant."

**Cited: Berakhot 59a:12** — אמר ר' אלכסנדרי אמר ר' יהושע בן לוי לא נבראו רעמים אלא לפשוט עקמומית שבלב שנאמר (קהלת ג, יד) והאלהים עשה שייראו מלפניו וא"ר אלכסנדרי אמר ריב"ל הרואה את הקשת בענן צריך שיפול על פניו שנאמר (יחזקאל א, כח) כמראה הקשת אשר יהיה בענן וגו' ואראה ואפול על פני לייטי עלה במערבא משום דמחזי כמאן דסגיד לקשתא אבל ברוכי ודאי מברך מאי מברך ברוך זוכר הברית במתניתא תנא ר' ישמעאל בנו של ר' יוחנן בן ברוקא אומר נאמן בבריתו וקיים במאמרו א"ר פפא הלכך נימרינהו לתרוייהו ברוך זוכר הברית ונאמן בבריתו וקיים במאמרו: / R. Alexander said in the name of R. Joshua b. Levi : Thunder was only created to break the pride of the heart ; as it is said, "God hath so made it that men should fear before Him" (Eccles. iii. 14). Also said R. Alexander in the nanie of R.Joshua b. Levi : Who sees the rainbow should prostrate himself upon his face; as it is said, "As the appearance of the bow that is in the cloud...and when I saw it, I fell upon my face" (Ezek. i. 28). In the West they curse one who acts thus, because it has the appearance as though he worships the rainbow ; but he should certainly pronounce a benediction. What is the benediction ? "Blessed. ..Who remembrest the Covenant." It has been taught in a Baraita : R. Is

Pre-read (Claude, not a verdict): The cited Hebrew has "ברוך זוכר הברית" (the sheet cuts the English). Supported if the answer gives it as Rav Papa's combined form or the first opinion.

Verdict: supported

Reviewer note: 

## 30. q020 segment 3

**Question:** Which verse says Abraham rose early in the morning to the place where he had stood before God?

**Claim:** "And Abraham got up early in the morning to the place where he had stood before the LORD."

**Cited: Genesis 19:27** — וַיַּשְׁכֵּ֥ם אַבְרָהָ֖ם בַּבֹּ֑קֶר אֶל־הַ֨מָּק֔וֹם אֲשֶׁר־עָ֥מַד שָׁ֖ם אֶת־פְּנֵ֥י יְהוָֽה׃ / And Abraham got up early in the morning to the place where he had stood before the LORD.

Pre-read (Claude, not a verdict): The claim is quoted word for word from the cited source.

Verdict: supported

Reviewer note: 
