"""Static text banks and behaviour profiles for the synthetic Taproot dataset.

Data only, no logic. Everything here is invented: ward and colony names are
fictional and no real citizen data is used anywhere in this project.
"""

ALL_WARDS = tuple(range(1, 13))

DEPARTMENTS = (
    "Water Supply",
    "Municipal Sanitation",
    "Roads and PWD",
    "Electricity",
    "Food and Civil Supplies",
    "Health",
)

# ward -> [(roman name, devanagari name), ...]
COLONIES = {
    1: [("Shyam Nagar", "श्याम नगर"), ("Kabir Colony", "कबीर कॉलोनी"), ("Lal Ghati Road", "लाल घाटी रोड")],
    2: [("Nehru Vihar", "नेहरू विहार"), ("Gandhi Chowk", "गांधी चौक"), ("Ashok Garden", "अशोक गार्डन")],
    3: [("Subhash Nagar", "सुभाष नगर"), ("Rani Colony", "रानी कॉलोनी"), ("Mandir Gali", "मंदिर गली")],
    4: [("Ring Road Sector", "रिंग रोड सेक्टर"), ("Patel Nagar", "पटेल नगर"), ("Bagh Mohalla", "बाग मोहल्ला")],
    5: [("Tulsi Nagar", "तुलसी नगर"), ("Azad Colony", "आज़ाद कॉलोनी"), ("Station Road Basti", "स्टेशन रोड बस्ती")],
    6: [("Indira Vihar", "इंदिरा विहार"), ("Vikas Nagar", "विकास नगर"), ("Sai Colony", "साई कॉलोनी")],
    7: [("Shastri Nagar", "शास्त्री नगर"), ("Hanuman Basti", "हनुमान बस्ती"), ("Lake View Colony", "लेक व्यू कॉलोनी")],
    8: [("Raj Nagar", "राज नगर"), ("Kisan Colony", "किसान कॉलोनी"), ("Market Line", "मार्केट लाइन")],
    9: [("Ambedkar Nagar", "अंबेडकर नगर"), ("Gautam Basti", "गौतम बस्ती"), ("Mill Road", "मिल रोड")],
    10: [("Jawahar Colony", "जवाहर कॉलोनी"), ("Pragati Nagar", "प्रगति नगर"), ("Chhola Basti", "छोला बस्ती")],
    11: [("Sarvodaya Nagar", "सर्वोदय नगर"), ("Kamla Park", "कमला पार्क"), ("Teen Pulia", "तीन पुलिया")],
    12: [("Navbahar Colony", "नवबहार कॉलोनी"), ("Green Park", "ग्रीन पार्क"), ("Old Bus Stand", "ओल्ड बस स्टैंड")],
}

DAYS_HINGLISH = ["Somvar", "Mangalvar", "Budhvar", "Guruvar", "Shukravar", "Shanivar", "Ravivar"]

PREFIXES = {
    "hinglish": ["Sir, ", "Namaste, "],
    "english": ["Sir, ", "Hello, "],
    "hindi": ["महोदय, "],
}
SUFFIXES = {
    "hinglish": [" Please urgent.", " Bahut pareshani hai.", " Kuch karo."],
    "english": [" Please urgent.", " This is unacceptable.", " Kindly resolve."],
    "hindi": [" कृपया जल्दी करें।", " बहुत परेशानी है।"],
}

# Ground-truth cause ids. NONE marks background noise with no planted cause.
NONE = "NONE"
C1 = "C1_WATER_PUMP_CLASH"
C2 = "C2_PORTAL_AUTOCLOSE"
C3 = "C3_DRAIN_PINGPONG"
C4 = "C4_STREETLIGHT_FEEDER"
C5 = "C5_AADHAAR_MISMATCH"

CAUSE_DESCRIPTIONS = {
    C1: "Ward 7 pump start time clashes with operator shift change, so morning supply fails on Mondays and Thursdays; closures say 'supply restored' and the same citizens refile.",
    C2: "Roads grievances are auto-closed by the portal on day 15 with no field verification, using generic remarks; citizens refile.",
    C3: "Ward 4 Ring Road drainage complaints bounce between Municipal Sanitation and Roads and PWD (3 to 5 transfers) over unclear jurisdiction.",
    C4: "Ward 3 contractor replaces bulbs but never fixes the faulty feeder/MCB, so lights fail again within about 10 days.",
    C5: "Wards 9-10 beneficiary records have an Aadhaar-seeding mismatch; complaints are closed with 'visit the office' and nothing is fixed.",
}

# Complaint counts per cause (planted causes total 525, noise 175, overall 700).
TARGETS = {C1: 110, C2: 130, C3: 90, C4: 100, C5: 95, NONE: 175}

# Profile fields: see generate_data.Profile. "first" = first filing text,
# "again" = text used when refiling after a closure.
PROFILES = {
    C1: dict(
        category="Water supply", depts=("Water Supply",), wards=(7,), weight=1,
        first={
            "hinglish": [
                "{colony} me subah {time} baje se paani nahi aaya. {dayhi} ko bhi yahi haal tha, kab tak chalega?",
                "Paani ki supply {colony}, Ward {ward} me band hai. Pump chalu hi nahi hua subah.",
                "Sir {colony} me nal sukha pada hai subah se, bachon ko school bhejna mushkil ho gaya hai.",
                "Subah ki supply fail ho gayi {colony} me, tanker bhi nahi aaya. Please dekhiye.",
            ],
            "english": [
                "No water supply in {colony}, Ward {ward} since early morning. This keeps happening on the same days.",
                "Tap has been dry since {time} AM at {colony}. Morning supply is failing every week.",
                "Water pressure is zero in the morning at {colony}. Please find out why the supply stops.",
            ],
            "hindi": [
                "{colony}, वार्ड {ward} में सुबह से पानी नहीं आया है। हर हफ्ते यही समस्या हो रही है।",
                "सुबह {time} बजे से नल में पानी नहीं है, {colony}। कृपया जल्दी समाधान करें।",
            ],
        },
        again={
            "hinglish": [
                "Pichli complaint me bola gaya supply restored, lekin aaj phir {colony} me paani nahi aaya.",
                "{colony} me phir wahi problem, subah paani band. Complaint band karne se kuch nahi hota.",
            ],
            "english": [
                "The last complaint was closed as restored, but there is no water again at {colony} this morning.",
                "Same problem again at {colony}. Closing the complaint did not fix the morning supply.",
            ],
            "hindi": [
                "पिछली शिकायत में कहा गया सप्लाई ठीक हो गई, पर आज फिर {colony} में पानी नहीं आया।",
                "{colony} में फिर वही समस्या, सुबह पानी बंद। शिकायत बंद करने से समाधान नहीं हुआ।",
            ],
        },
        remarks=[
            "Supply restored.",
            "Water supply normalised after checking the line.",
            "Issue resolved, supply running.",
            "Pump operator informed. Supply restored.",
        ],
        filed_hours=(6, 8), filed_weekdays=(0, 3), close_days=(1, 2), close_hours=(10, 17),
        batch_close=False, transfers=(0, 1), p_open=0.03, p_refile=0.70,
        gap_days=(1, 4), refile_weekdays=(0, 3),
    ),
    C2: dict(
        category="Road damage", depts=("Roads and PWD",), wards=ALL_WARDS, weight=1,
        first={
            "hinglish": [
                "{colony} ke paas sadak par bada gadda ho gaya hai, roz gaadi fas jaati hai.",
                "Sadak toot gayi hai {colony} me, baarish me paani bhar jata hai. Kab bharenge?",
                "{colony} road par pothole hai, bike wale gir rahe hain. Please repair karwaiye.",
            ],
            "english": [
                "Large pothole on the main road near {colony}. Vehicles are swerving and it is dangerous.",
                "Road near {colony} is badly damaged and fills with water when it rains.",
                "Please repair the broken road at {colony}, two wheelers are slipping every day.",
            ],
            "hindi": [
                "{colony} के पास सड़क पर बड़ा गड्ढा है, दुर्घटना का खतरा है।",
                "{colony} में सड़क टूटी हुई है, बारिश में पानी भर जाता है।",
            ],
        },
        again={
            "hinglish": [
                "Pichli complaint band kar di gayi par {colony} ka gadda waisa hi hai. Koi kaam nahi hua.",
                "Complaint close ho gayi, sadak abhi bhi kharab hai {colony} me.",
            ],
            "english": [
                "The previous complaint was closed but nothing was repaired near {colony}. The pothole is still there.",
                "Marked as closed, yet the road at {colony} is exactly as damaged as before.",
            ],
            "hindi": [
                "पिछली शिकायत बंद कर दी गई पर {colony} में गड्ढा वैसा ही है, कोई काम नहीं हुआ।",
                "शिकायत बंद है लेकिन {colony} की सड़क अभी भी टूटी है।",
            ],
        },
        remarks=[
            "Closed as per policy.",
            "Disposed. Action taken by concerned office.",
            "Grievance closed. Issue addressed.",
            "Closed. No further action required.",
        ],
        filed_hours=(8, 20), filed_weekdays=None, close_days=(15, 15), close_hours=(0, 0),
        batch_close=True, transfers=(0, 1), p_open=0.0, p_refile=0.60,
        gap_days=(4, 20), refile_weekdays=None,
    ),
    C3: dict(
        category="Drainage", depts=("Municipal Sanitation", "Roads and PWD"), wards=(4,), weight=1,
        first={
            "hinglish": [
                "Ring Road Ward {ward} pe naali choke hai, baarish me paani sadak par aa jata hai.",
                "{colony} ke paas ring road ki naali ka gandaa paani bah raha hai, koi sunta nahi.",
                "Naali ki safai ke liye bola, ek vibhag ne doosre vibhag ko bhej diya. Abhi tak kuch nahi hua.",
            ],
            "english": [
                "Drain on Ring Road near {colony}, Ward {ward} is choked and overflowing onto the road.",
                "My complaint about the Ring Road drain keeps getting passed between offices. Nobody takes responsibility.",
            ],
            "hindi": [
                "रिंग रोड, वार्ड {ward} में नाली जाम है और गंदा पानी सड़क पर बह रहा है।",
                "नाली की शिकायत एक विभाग से दूसरे विभाग में भेजी जा रही है, कोई जिम्मेदारी नहीं ले रहा।",
            ],
        },
        again={
            "hinglish": ["Ring Road ki naali ab bhi choke hai {colony} ke paas. Complaint idhar udhar ghoom rahi hai."],
            "english": ["Ring Road drain near {colony} is still blocked. The complaint is bouncing between departments."],
            "hindi": ["रिंग रोड की नाली अब भी जाम है, शिकायत विभागों के बीच घूम रही है।"],
        },
        remarks=[
            "Desilting completed by concerned department.",
            "Drain cleaned. Closed after inter-department coordination.",
            "Work completed by Roads and PWD.",
        ],
        filed_hours=(8, 19), filed_weekdays=None, close_days=(40, 70), close_hours=(10, 17),
        batch_close=False, transfers=(3, 5), p_open=0.20, p_refile=0.30,
        gap_days=(5, 20), refile_weekdays=None,
    ),
    C4: dict(
        category="Streetlight", depts=("Electricity",), wards=(3,), weight=1,
        first={
            "hinglish": [
                "{colony} me streetlight band hai, raat ko andhera rehta hai, chori ka darr hai.",
                "Light kharab hai {colony}, Ward {ward} me. Raat me aana jaana mushkil hai.",
            ],
            "english": [
                "Streetlight not working near {colony}, Ward {ward}. The lane is completely dark at night.",
                "Street lamp is off at {colony} for several days, women feel unsafe after dark.",
            ],
            "hindi": [
                "{colony}, वार्ड {ward} में स्ट्रीट लाइट बंद है, रात में अंधेरा रहता है।",
                "{colony} में कई दिनों से बत्ती बंद है, रात को आना-जाना मुश्किल है।",
            ],
        },
        again={
            "hinglish": [
                "Streetlight phir se band ho gayi {colony} me, bulb lagane ke kuch din baad hi.",
                "Bulb badla tha par {colony} ki light dobara band. Bas dikhawa hua.",
            ],
            "english": [
                "The streetlight at {colony} that was repaired is off again within days.",
                "Light was 'fixed' last week and is dead again at {colony}.",
            ],
            "hindi": [
                "बल्ब बदलने के बाद भी {colony} की स्ट्रीट लाइट फिर से बंद हो गई।",
                "{colony} में बत्ती कुछ दिन चली और फिर बंद हो गई।",
            ],
        },
        remarks=["Bulb replaced.", "Lamp replaced by contractor.", "Streetlight repaired.", "Fixed by maintenance crew."],
        filed_hours=(17, 22), filed_weekdays=None, close_days=(2, 4), close_hours=(10, 17),
        batch_close=False, transfers=(0, 1), p_open=0.03, p_refile=0.75,
        gap_days=(8, 13), refile_weekdays=None,
    ),
    C5: dict(
        category="Ration/Pension", depts=("Food and Civil Supplies",), wards=(9, 10), weight=1,
        first={
            "hinglish": [
                "Is mahine ka ration nahi mila, dukaan wale kehte hain system me naam match nahi ho raha.",
                "Pension band ho gayi {colony} me, bank me paisa nahi aaya. Office me bola record me gadbad hai.",
                "Ration card hai par ration dene se mana kar diya, bola Aadhaar link nahi dikh raha.",
            ],
            "english": [
                "Ration refused at the fair price shop near {colony}; they say my details do not match in the system.",
                "Pension has not been credited for two months. The office says it is a record issue but nobody fixes it.",
            ],
            "hindi": [
                "राशन नहीं मिला, दुकानदार कहता है सिस्टम में नाम मेल नहीं खा रहा।",
                "{colony} में पेंशन दो महीने से बंद है, कार्यालय में कहा गया रिकॉर्ड में गड़बड़ी है।",
            ],
        },
        again={
            "hinglish": [
                "Office jaane ke baad bhi ration nahi mila, wahi system wali problem {colony} me.",
                "Complaint band kar di par pension abhi bhi nahi aayi. Record theek nahi hua.",
            ],
            "english": [
                "I visited the office as advised but my ration is still refused at {colony}.",
                "Complaint closed, pension still not credited. The record was never corrected.",
            ],
            "hindi": [
                "कार्यालय जाने के बाद भी राशन नहीं मिला, वही सिस्टम वाली समस्या।",
                "शिकायत बंद हो गई पर पेंशन अब भी नहीं आई, रिकॉर्ड ठीक नहीं हुआ।",
            ],
        },
        remarks=[
            "Advised to visit the office.",
            "Beneficiary advised to contact block office.",
            "Please visit office with documents.",
            "Advised to visit fair price shop with documents.",
        ],
        filed_hours=(9, 17), filed_weekdays=None, close_days=(3, 8), close_hours=(10, 17),
        batch_close=False, transfers=(0, 2), p_open=0.04, p_refile=0.65,
        gap_days=(5, 25), refile_weekdays=None,
    ),
}


def _noise(category, depts, wards, weight, first, remarks, close_days):
    """Background complaint profile with ordinary, specific closure remarks."""
    return dict(
        category=category, depts=depts, wards=wards, weight=weight, first=first, again=None,
        remarks=remarks, filed_hours=(8, 20), filed_weekdays=None, close_days=close_days,
        close_hours=(10, 17), batch_close=False, transfers=(0, 1), p_open=0.06, p_refile=0.06,
        gap_days=(3, 20), refile_weekdays=None,
    )


NOISE_PROFILES = [
    _noise(
        "Garbage", ("Municipal Sanitation",), ALL_WARDS, 28,
        {
            "hinglish": ["{colony} me kachra do din se nahi uthaya gaya, badbu aa rahi hai.", "Kachra gaadi nahi aayi {colony}, Ward {ward} me."],
            "english": ["Garbage has not been collected at {colony} for two days.", "Overflowing dustbin near {colony}, Ward {ward}, bad smell."],
            "hindi": ["{colony} में दो दिन से कचरा नहीं उठाया गया है।"],
        },
        ["Garbage cleared. Verified by sanitary inspector.", "Waste collected by ward team.", "Vehicle sent, area cleaned."], (2, 6),
    ),
    _noise(
        "Power cut", ("Electricity",), ALL_WARDS, 22,
        {
            "hinglish": ["{colony} me raat se bijli gul hai, transformer se awaaz aa rahi thi.", "Light baar baar ja rahi hai {colony}, Ward {ward} me."],
            "english": ["Power cut in {colony} since last night.", "Frequent voltage fluctuation at {colony}, appliances at risk."],
            "hindi": ["{colony} में कल रात से बिजली बंद है।"],
        },
        ["Supply restored after fuse replacement.", "Transformer fault rectified.", "Line fault cleared."], (1, 3),
    ),
    _noise(
        "Health services", ("Health",), ALL_WARDS, 15,
        {
            "hinglish": ["Dispensary me doctor nahi tha, {colony} ke mareez wapas gaye.", "Health centre me dawai khatam hai, Ward {ward}."],
            "english": ["No doctor available at the dispensary serving {colony}.", "Medicines out of stock at the health centre, Ward {ward}."],
            "hindi": ["{colony} के स्वास्थ्य केंद्र में दवाइयां उपलब्ध नहीं हैं।"],
        },
        ["Staff counselled and doctor roster corrected.", "Medicine stock replenished.", "Referred and resolved by medical officer."], (3, 10),
    ),
    _noise(
        "Water leakage", ("Water Supply",), tuple(w for w in ALL_WARDS if w != 7), 18,
        {
            "hinglish": ["Pipeline fat gayi hai {colony} me, paani sadak par bah raha hai.", "{colony} me nal se paani leak ho raha hai, bahut barbaad."],
            "english": ["Water pipe burst near {colony}, water flowing onto the road.", "Continuous leakage from the main valve at {colony}."],
            "hindi": ["{colony} में पाइपलाइन फट गई है, पानी सड़क पर बह रहा है।"],
        },
        ["Pipeline leak repaired.", "Valve replaced and leak stopped."], (2, 8),
    ),
    _noise(
        "Road damage", ("Roads and PWD",), ALL_WARDS, 12,
        {
            "hinglish": ["{colony} ke mod par chhota gadda hai, please bharwa dijiye.", "Sadak par patch ukhad gaya {colony} me."],
            "english": ["Small pothole at the turn near {colony}, please fill it.", "Road patch has come off at {colony}."],
            "hindi": ["{colony} के मोड़ पर छोटा गड्ढा है, कृपया भरवाएं।"],
        },
        ["Pothole filled and verified by junior engineer.", "Patch work completed. Photo verification attached.", "Road repaired, site inspected."], (5, 12),
    ),
    _noise(
        "Ration shop", ("Food and Civil Supplies",), tuple(w for w in ALL_WARDS if w not in (9, 10)), 12,
        {
            "hinglish": ["Ration ki dukaan {colony} me samay par nahi khulti.", "Dukaan par ration kam tola ja raha hai, {colony}."],
            "english": ["Fair price shop at {colony} does not open on time.", "Short weighment at the ration shop near {colony}."],
            "hindi": ["{colony} की राशन दुकान समय पर नहीं खुलती।"],
        },
        ["Shop timing corrected after inspection.", "Stock supplied to shop.", "Shopkeeper warned, ration distributed."], (3, 9),
    ),
    _noise(
        "General", DEPARTMENTS, ALL_WARDS, 8,
        {
            "hinglish": ["Kuch to karo, bahut problem hai yahan, koi nahi sunta.", "Bahut pareshani hai, please help."],
            "english": ["Nobody listens to us. Please help.", "Many problems in our area, kindly take action."],
            "hindi": ["बहुत समस्या है, कोई नहीं सुनता, कृपया मदद करें।"],
        },
        ["Closed. Please contact the helpline for details.", "Information provided to the citizen."], (2, 10),
    ),
]
