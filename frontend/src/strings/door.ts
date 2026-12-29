import type { Lang } from '../types'

/** What a guest reads, signing in and out of the app, passwords, and every failure in plain words. */
export const door = {
  // ---- reading without an account -------------------------------------------------------------
  guestTitle: {
    he: 'חברותא, שותפה ללימוד גמרא',
    en: 'Chavruta, a partner for learning Gemara',
  },
  guestLead: {
    he: 'אפשר לפתוח כאן כל דף בש״ס, עם רש״י ותוספות ליד כל שורה. בחלק מהדפים אפשר גם לעבור על הסוגיה צעד אחר צעד: מי אומר מה, מה מקשים ומה מתרצים.',
    en: 'Open any daf of the Shas here, with Rashi and Tosafot by each line. On some dapim you can also go through the sugya step by step: who says what, what is asked and what is answered.',
  },
  guestFree: {
    he: 'הקריאה פתוחה לכולם, בלי הרשמה.',
    en: 'Reading is open to everyone, with no account.',
  },
  withAccount: {
    he: 'עם חשבון אפשר גם לשאול שאלות, לקבל הסבר לשורה, ללמוד קטע בחברותא ולשמור הערות וכרטיסי חזרה.',
    en: 'With an account you can also ask questions, have a line explained, learn a passage in chavruta, and keep notes and review cards.',
  },
  byInvitation: {
    he: 'כדי לפתוח חשבון צריך קוד הזמנה.',
    en: 'Creating an account takes an invite code.',
  },
  signInOrUp: { he: 'כניסה או פתיחת חשבון', en: 'Sign in or create an account' },
  backHere: {
    he: 'אחרי הכניסה תחזרו בדיוק לכאן.',
    en: 'After signing in you come back right here.',
  },
  needAsk: {
    he: 'כדי לשאול שאלה צריך להיכנס לחשבון.',
    en: 'Asking a question takes an account.',
  },
  needExplain: {
    he: 'כדי לקבל הסבר מ-Claude צריך להיכנס לחשבון. לפירוש של מילה אחת אפשר ללחוץ עליה, גם בלי חשבון.',
    en: 'An explanation by Claude takes an account. For the meaning of one word you can tap it, with no account.',
  },
  needChavruta: {
    he: 'כדי ללמוד את הקטע הזה בחברותא צריך להיכנס לחשבון.',
    en: 'Learning this passage in chavruta takes an account.',
  },
  needNote: {
    he: 'כדי לשמור הערה על הקטע הזה צריך להיכנס לחשבון.',
    en: 'Keeping a note on this passage takes an account.',
  },
  needCards: {
    he: 'כדי להכין כרטיסי חזרה מהקטע הזה צריך להיכנס לחשבון.',
    en: 'Making review cards from this passage takes an account.',
  },
  needAnatomy: {
    he: 'כדי לבקש אנטומיה לעמוד הזה צריך להיכנס לחשבון. אנטומיה שכבר נכתבה פתוחה לכולם.',
    en: 'Asking for an anatomy of this amud takes an account. An anatomy that is already written is open to everyone.',
  },
  needReport: {
    he: 'תודה ששמתם לב. כדי לדווח על טעות צריך להיכנס לחשבון.',
    en: 'Thank you for noticing. Reporting a mistake takes an account.',
  },
  needStudy: {
    he: 'כדי לשמור תוכנית לימוד וכרטיסי חזרה צריך להיכנס לחשבון.',
    en: 'Keeping a study plan and review cards takes an account.',
  },
  needNotes: {
    he: 'ההערות נשמרות בחשבון שלכם, ורק אתם רואים אותן.',
    en: 'Notes are kept in your account, and only you see them.',
  },
  needLibrary: {
    he: 'המסך הזה פתוח למי שמנהל את השרת.',
    en: 'This screen is for whoever runs the server.',
  },
  dafYomiMissing: {
    he: 'לוח הדף היומי לא זמין כרגע.',
    en: 'The Daf Yomi calendar is not available right now.',
  },
  linksFailed: {
    he: 'הקשרים לא נטענו.',
    en: 'The connections did not load.',
  },

  // ---- the account and its password -----------------------------------------------------------
  forgotPassword: {
    he: 'שכחתם את הסיסמה? בקשו ממי שהזמין אתכם קישור לבחירת סיסמה חדשה.',
    en: 'Forgot your password? Ask whoever invited you for a link to choose a new one.',
  },
  // ---- the privacy policy, the terms, and deleting (the texts themselves are in legal.ts) -------
  legalTexts: { he: 'פרטיות ותנאים', en: 'Privacy and terms' },
  privacyPolicy: { he: 'מדיניות פרטיות', en: 'Privacy policy' },
  termsOfUse: { he: 'תנאי שימוש', en: 'Terms of use' },
  inHebrew: { he: 'הנוסח בעברית.', en: 'This text is in Hebrew only.' },
  errConsent: {
    he: 'כדי לפתוח חשבון צריך לסמן את תיבת ההסכמה.',
    en: 'To open an account, tick the consent box.',
  },
  aiCanErr: {
    he: 'התשובה נכתבת בבינה מלאכותית ויכולה לטעות. בדקו במקור.',
    en: 'The answer is written by AI and can be wrong. Check the source.',
  },
  deleteConversation: { he: 'מחיקת השיחה', en: 'Delete the conversation' },
  deleteConversationSure: {
    he: 'למחוק את השיחה? אי אפשר להחזיר אותה.',
    en: 'Delete this conversation? It cannot be brought back.',
  },
  deleteAccount: { he: 'מחיקת החשבון', en: 'Delete the account' },
  deleteAccountText: {
    he: 'החשבון נמחק עם כל מה שבתוכו: השאלות והתשובות, ההערות, הכרטיסיות ותוכניות הלימוד. אי אפשר להחזיר אותו.',
    en: 'The account is deleted with everything in it: questions and answers, notes, cards and study plans. It cannot be brought back.',
  },
  deleteAccountNow: { he: 'למחוק את החשבון שלי', en: 'Delete my account' },
  accountDeleted: { he: 'החשבון נמחק.', en: 'The account was deleted.' },
  errAccountKept: {
    he: 'את החשבון הזה אי אפשר למחוק מכאן.',
    en: 'This account cannot be deleted from here.',
  },
  errSubscriptionOpen: {
    he: 'יש לחשבון מנוי פעיל. בטלו אותו קודם, ואז אפשר למחוק את החשבון.',
    en: 'The account has an active subscription. Cancel it first, and then delete the account.',
  },

  myAccount: { he: 'החשבון שלי', en: 'My account' },
  signedInAs: { he: 'שם המשתמש שלכם:', en: 'Your username:' },
  changePassword: { he: 'החלפת סיסמה', en: 'Change password' },
  currentPassword: { he: 'הסיסמה הנוכחית', en: 'Current password' },
  newPassword: { he: 'סיסמה חדשה', en: 'New password' },
  newPasswordHint: {
    he: 'לפחות 10 תווים. כמה מילים ביחד קל לזכור וקשה לנחש.',
    en: 'At least 10 characters. A few words together are easy to remember and hard to guess.',
  },
  otherDevices: {
    he: 'אחרי ההחלפה צריך להיכנס שוב בכל מכשיר אחר.',
    en: 'After the change, every other device has to sign in again.',
  },
  sharedAccount: {
    he: 'החשבון הזה משותף: הסיסמה החדשה תחול על כל מי שמשתמש בו.',
    en: 'This account is shared: the new password applies to everyone who uses it.',
  },
  passwordChanged: {
    he: 'הסיסמה הוחלפה. במכשירים אחרים צריך להיכנס שוב.',
    en: 'The password is changed. Other devices have to sign in again.',
  },
  showPassword: { he: 'הצגת הסיסמה', en: 'Show the password' },
  close: { he: 'סגירה', en: 'Close' },

  // ---- a one-time link to a new password ------------------------------------------------------
  resetTitle: { he: 'בחירת סיסמה חדשה', en: 'Choose a new password' },
  resetLead: {
    he: 'הקישור הזה פועל פעם אחת. בחרו סיסמה, ותיכנסו מיד.',
    en: 'This link works once. Choose a password and you are signed in.',
  },
  resetSave: { he: 'שמירת הסיסמה וכניסה', en: 'Save the password and sign in' },
  resetDone: {
    he: 'הסיסמה נשמרה, ואתם מחוברים.',
    en: 'The password is saved, and you are signed in.',
  },
  resetDoneNote: {
    he: 'בפעם הבאה נכנסים עם שם המשתמש הזה והסיסמה החדשה.',
    en: 'Next time, sign in with this username and the new password.',
  },
  startLearning: { he: 'להתחיל ללמוד', en: 'Start learning' },
  resetNoToken: {
    he: 'חסר חלק מהקישור. פתחו אותו שוב מההודעה שקיבלתם, או בקשו קישור חדש ממי שהזמין אתכם.',
    en: 'Part of the link is missing. Open it again from the message you received, or ask whoever invited you for a new one.',
  },
  toHome: { he: 'למסך הראשי', en: 'To the main screen' },

  // ---- the admin's list of accounts -----------------------------------------------------------
  accounts: { he: 'חשבונות', en: 'Accounts' },
  accountsHint: {
    he: 'שכחו את הסיסמה? צרו קישור ושלחו אותו בכל דרך שנוחה לכם. הקישור פועל פעם אחת, במשך 24 שעות, וקישור חדש מבטל את הקודם.',
    en: 'Someone forgot their password? Make a link and send it any way you like. It works once, for 24 hours, and a new link cancels the one before.',
  },
  roleAdmin: { he: 'ניהול', en: 'Admin' },
  makeResetLink: { he: 'קישור לסיסמה חדשה', en: 'Link for a new password' },
  resetLinkFor: { he: 'קישור לסיסמה חדשה עבור {name}', en: 'Link for a new password for {name}' },
  resetLinkOnce: {
    he: 'הקישור מוצג רק עכשיו. שלחו אותו ישירות לבעלי החשבון: מי שמחזיק בו יכול לבחור את הסיסמה.',
    en: 'The link is shown only now. Send it straight to the owner of the account: whoever holds it can choose the password.',
  },
  ownPassword: {
    he: 'את הסיסמה שלכם מחליפים במסך ״החשבון שלי״, עם הסיסמה הנוכחית.',
    en: 'Your own password is changed under “My account”, with the current one.',
  },
  linkUntil: { he: 'בתוקף עד {time}', en: 'Valid until {time}' },
  copyLink: { he: 'העתקת הקישור', en: 'Copy the link' },
  copied: { he: 'הועתק', en: 'Copied' },

  // ---- what the admin announces to everyone ---------------------------------------------------
  announcement: { he: 'הודעה', en: 'Announcement' },
  closesOn: { he: 'חברותא תיסגר ב-{day}.', en: 'Chavruta closes on {day}.' },
  closesCopy: {
    he: 'עד אז אפשר להעתיק מכאן את ההערות שלכם.',
    en: 'Until then you can copy your notes from here.',
  },
  gotIt: { he: 'קראתי', en: 'Got it' },
  announceTitle: { he: 'הודעה לכולם', en: 'An announcement to everyone' },
  announceHint: {
    he: 'ההודעה מופיעה בראש כל מסך, גם למי שקורא בלי חשבון, עד שתסירו אותה. הודעה על שינוי נעלמת אצל מי שלחץ ״קראתי״. הודעה על סגירה נשארת לכולם. האפליקציה לא נסגרת לבד ביום הזה.',
    en: 'It is shown at the top of every screen, also to readers without an account, until you take it down. A change goes away for whoever pressed “Got it”. A closing stays for everyone. The app does not close by itself on that day.',
  },
  announceWords: { he: 'מה לכתוב בהודעה', en: 'What it says' },
  announceClosing: { he: 'האפליקציה נסגרת', en: 'The app is closing' },
  announceDay: {
    he: 'יום הסגירה, לפחות 14 יום מהיום',
    en: 'The day it closes, at least 14 days from now',
  },
  announceNow: { he: 'לפרסם לכולם', en: 'Show it to everyone' },
  takeDown: { he: 'הסרת ההודעה', en: 'Take it down' },
  errClosingTooSoon: {
    he: 'על סגירה מודיעים לפחות 14 יום מראש, כמו שכתוב בתנאי השימוש. בחרו יום מאוחר יותר.',
    en: 'A closing is announced at least 14 days ahead, as the terms say. Choose a later day.',
  },

  // ---- what went wrong, and what to do ----------------------------------------------------------
  tryAgain: { he: 'לנסות שוב', en: 'Try again' },
  notCounted: {
    he: 'הבקשה הזו לא נספרה בשאלות החינם שלכם.',
    en: 'This one was not counted among your free questions.',
  },
  offlineNow: {
    he: 'אין כרגע חיבור לשרת. ננסה שוב לבד, ומה שפתוח נשאר על המסך.',
    en: 'There is no connection to the server right now. We keep trying, and what is open stays on the screen.',
  },
  errOffline: {
    he: 'אין חיבור לאינטרנט, או שהשרת לא עונה. בדקו את החיבור ונסו שוב.',
    en: 'There is no internet connection, or the server is not answering. Check the connection and try again.',
  },
  errServerDown: {
    he: 'השרת לא עונה כרגע, ואולי הוא עדיין עולה. נסו שוב בעוד דקה.',
    en: 'The server is not answering right now; it may still be starting. Try again in a minute.',
  },
  errSignIn: {
    he: 'צריך להיכנס שוב לחשבון. אחרי הכניסה תמשיכו מאותו מקום.',
    en: 'You need to sign in again. After that you go on from the same place.',
  },
  sessionEnded: { he: 'צריך להיכנס שוב לחשבון', en: 'You need to sign in again' },
  hiddenTillBack: {
    he: 'בינתיים מה ששמור בחשבון, ומה שהתחלתם לכתוב, לא מוצג כאן.',
    en: 'Until then, what is kept in the account, and what you began to write, is not shown here.',
  },
  errCredentials: {
    he: 'שם המשתמש או הסיסמה לא נכונים.',
    en: 'The username or the password is not right.',
  },
  errAttempts: {
    he: 'היו יותר מדי ניסיונות. חכו דקה ונסו שוב.',
    en: 'There were too many attempts. Wait a minute and try again.',
  },
  errSignupClosed: {
    he: 'אי אפשר לפתוח כאן חשבון חדש כרגע. אפשר לפנות למי שמנהל את השרת.',
    en: 'New accounts cannot be created here right now. Ask whoever runs the server.',
  },
  errUsernameTaken: {
    he: 'שם המשתמש הזה כבר תפוס. בחרו שם אחר.',
    en: 'That username is taken. Choose another one.',
  },
  errUsernameRules: {
    he: 'שם המשתמש צריך להיות באורך 3 עד 40 תווים: אותיות לטיניות וספרות, ובאמצע גם נקודה, מקף או קו תחתון.',
    en: 'A username has 3 to 40 characters: Latin letters and digits, and inside it also a dot, a hyphen or an underscore.',
  },
  errPasswordRules: {
    he: 'הסיסמה צריכה להיות באורך 10 תווים לפחות.',
    en: 'The password needs at least 10 characters.',
  },
  errWrongPassword: {
    he: 'הסיסמה הנוכחית לא נכונה.',
    en: 'The current password is not right.',
  },
  errResetLink: {
    he: 'הקישור כבר לא בתוקף. הוא פועל פעם אחת, במשך 24 שעות. בקשו קישור חדש ממי שהזמין אתכם.',
    en: 'This link is no longer valid. It works once, for 24 hours. Ask whoever invited you for a new one.',
  },
  errCallLimit: {
    he: 'נשלחו הרבה שאלות בזמן קצר. נסו שוב מאוחר יותר; הקריאה בדפים ממשיכה כרגיל.',
    en: 'Many questions were sent in a short time. Try again later; reading goes on as usual.',
  },
  errStillAnswering: {
    he: 'Claude עוד עונה על השאלה הזו. נסו שוב בעוד רגע, והתשובה תגיע. השאלה לא תיספר פעמיים.',
    en: 'Claude is still answering this question. Try again in a moment for the answer. It is not counted twice.',
  },
  errModelBusy: {
    he: 'יש כרגע עומס אצל Claude, והבקשה לא טופלה. נסו שוב בעוד דקה.',
    en: 'Claude is overloaded right now, and the request was not handled. Try again in a minute.',
  },
  errModelTimeout: {
    he: 'Claude לא הספיק לענות בזמן. נסו שוב. אם כתבתם שאלה ארוכה, אפשר גם לקצר אותה.',
    en: 'Claude did not answer in time. Try again. If you wrote a long question, a shorter one can help.',
  },
  errModelUnreachable: {
    he: 'השרת לא הצליח להתחבר ל-Claude. נסו שוב בעוד דקה.',
    en: 'The server could not connect to Claude. Try again in a minute.',
  },
  errModelUnavailable: {
    he: 'יש תקלה בחיבור של השרת ל-Claude, וניסיון נוסף לא יעזור. ספרו על כך למי שהזמין אתכם. הקריאה בדפים ממשיכה כרגיל.',
    en: "The server's connection to Claude is not working, and trying again will not help. Tell whoever invited you. Reading goes on as usual.",
  },
  errModelRejected: {
    he: 'Claude לא קיבל את הבקשה הזו. אם כתבתם שאלה, נסחו אותה אחרת או התחילו שיחה חדשה.',
    en: 'Claude did not accept this request. If you wrote a question, word it differently or start a new conversation.',
  },
  errModelAnswer: {
    he: 'התשובה הגיעה משובשת, ולכן היא לא מוצגת. נסו שוב.',
    en: 'The answer came back broken, so it is not shown. Try again.',
  },
  errAnatomyFailed: {
    he: 'האנטומיה שנכתבה לא עברה את הבדיקה מול הטקסט, ולכן לא נשמרה. אפשר לנסות שוב.',
    en: 'The anatomy that was written did not pass the check against the text, so it was not kept. You can try again.',
  },
  errSamplesOnly: {
    he: 'השרת הזה עונה רק על השאלות לדוגמה, כי אין לו חיבור ל-Claude.',
    en: 'This server answers only the sample questions, because it is not connected to Claude.',
  },
  errNoModel: {
    he: 'השרת הזה לא מחובר ל-Claude, ולכן אי אפשר לקבל כאן הסבר לשורה, אנטומיה או כרטיסים חדשים. הקריאה בדפים פתוחה כרגיל.',
    en: 'This server is not connected to Claude, so new explanations, anatomies and cards cannot be made here. Reading is open as usual.',
  },
  errSefaria: {
    he: 'לא הצלחנו להביא את הטקסט מספריא. נסו שוב בעוד דקה.',
    en: 'The text could not be fetched from Sefaria. Try again in a minute.',
  },
  errNoOpenText: {
    he: 'לא מצאנו לדף הזה טקסט ברישיון פתוח. אפשר לבחור דף אחר.',
    en: 'No openly licensed text of this daf was found. You can choose another one.',
  },
  errNotInLibrary: {
    he: 'הקטע הזה לא נמצא בספרייה. אפשר לבחור דף אחר.',
    en: 'This passage is not in the library. You can choose another daf.',
  },
  errGuestLimit: {
    he: 'נפתחו מכאן הרבה דפים או מילים בזמן קצר. חכו דקה ונסו שוב, או היכנסו לחשבון.',
    en: 'Many dapim or words were opened from here in a short time. Wait a minute and try again, or sign in.',
  },
  errGuestBusy: {
    he: 'יש כרגע הרבה בקשות לטקסטים מספריא. נסו שוב בעוד כמה שניות.',
    en: 'Many texts are being fetched from Sefaria right now. Try again in a few seconds.',
  },
  errAlreadySubscribed: {
    he: 'כבר יש לכם מנוי פעיל.',
    en: 'You already have a subscription.',
  },
  errPaymentsDown: {
    he: 'שירות התשלומים לא עונה כרגע. נסו שוב בעוד כמה דקות.',
    en: 'The payment service is not answering right now. Try again in a few minutes.',
  },
  errNotFound: {
    he: 'זה כבר לא נמצא כאן. רעננו את הדף ונסו שוב.',
    en: 'This is no longer here. Reload the page and try again.',
  },
  errNotAWord: {
    he: 'במילון אפשר לחפש רק מילה בעברית או בארמית, מתוך הטקסט שפתוח.',
    en: 'The dictionary takes one Hebrew or Aramaic word, from the text on the page.',
  },
  errNoAnatomy: {
    he: 'לעמוד הזה עוד אין אנטומיה.',
    en: 'This amud has no anatomy yet.',
  },
  errInvalid: {
    he: 'משהו במה שנשלח לא מתאים. בדקו את מה שכתבתם ונסו שוב.',
    en: 'Something in what was sent does not fit. Check what you wrote and try again.',
  },
  errSlowDown: {
    he: 'היו יותר מדי בקשות בזמן קצר. חכו דקה ונסו שוב.',
    en: 'There were too many requests in a short time. Wait a minute and try again.',
  },
  errUnknown: {
    he: 'משהו השתבש אצלנו. נסו שוב, ואם זה חוזר, ספרו למי שהזמין אתכם.',
    en: 'Something went wrong on our side. Try again, and if it happens again, tell whoever invited you.',
  },
} satisfies Record<string, Record<Lang, string>>
