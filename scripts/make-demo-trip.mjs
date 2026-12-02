// Generates data/demo-trip.json (the seeded Tokyo demo, SPEC.md section 9).
// Run: node scripts/make-demo-trip.mjs data/demo-trip.json
import { writeFileSync } from "node:fs";

const out = process.argv[2];

const P = (name, localName, localAddress, lat, lon, openingHours) => ({
  name,
  localName,
  localAddress,
  lat,
  lon,
  verified: true,
  ...(openingHours ? { openingHours } : {}),
});

const A = (id, start, durationMin, title, kind, indoor, priority, place, description, tips, planB) => ({
  id,
  title,
  kind,
  place,
  start,
  durationMin,
  indoor,
  priority,
  description,
  ...(tips ? { tips } : {}),
  ...(planB ? { planB } : {}),
});

// ---- Plan B alternatives (pre-filled so the demo works offline) ----
const alt = (id, title, kind, indoor, priority, place, description, durationMin = 90) =>
  A(id, "00:00", durationMin, title, kind, indoor, priority, place, description);

const PL = {
  sensoji: P("Senso-ji Temple", "浅草寺", "東京都台東区浅草2-3-1", 35.7148, 139.7967, "06:00-17:00"),
  daikokuya: P("Daikokuya Tempura", "大黒家天麩羅", "東京都台東区浅草1-38-10", 35.7123, 139.7953, "Mo-Fr 11:00-20:30; Sa,Su 11:00-21:00"),
  tnm: P("Tokyo National Museum", "東京国立博物館", "東京都台東区上野公園13-9", 35.7188, 139.7765, "Tu-Su 09:30-17:00"),
  ueno: P("Ueno Park & Shinobazu Pond", "上野恩賜公園", "東京都台東区上野公園", 35.7128, 139.7715),
  meiji: P("Meiji Jingu Shrine", "明治神宮", "東京都渋谷区代々木神園町1-1", 35.6764, 139.6993, "05:00-18:00"),
  gyozalou: P("Harajuku Gyoza Lou", "原宿餃子楼", "東京都渋谷区神宮前6-2-4", 35.6691, 139.7076, "11:30-21:00"),
  yoyogi: P("Yoyogi Park", "代々木公園", "東京都渋谷区代々木神園町2-1", 35.6717, 139.6949),
  shibuyasky: P("Shibuya Sky", "渋谷スカイ", "東京都渋谷区渋谷2-24-12", 35.6584, 139.7022, "10:00-22:30"),
  tsukiji: P("Tsukiji Outer Market", "築地場外市場", "東京都中央区築地4-16-2", 35.6654, 139.7707, "Mo-Sa 06:00-14:00"),
  hamarikyu: P("Hama-rikyu Gardens", "浜離宮恩賜庭園", "東京都中央区浜離宮庭園1-1", 35.66, 139.7633, "09:00-17:00"),
  teamlab: P("teamLab Planets", "チームラボプラネッツ TOKYO", "東京都江東区豊洲6-1-16", 35.6491, 139.7898, "09:00-22:00"),
  cityview: P("Tokyo City View, Roppongi Hills", "東京シティビュー", "東京都港区六本木6-10-1 六本木ヒルズ森タワー52F", 35.6604, 139.7292, "10:00-22:00"),
  palace: P("Imperial Palace East Gardens", "皇居東御苑", "東京都千代田区千代田1-1", 35.6853, 139.7564, "Tu-Th,Sa,Su 09:00-17:00"),
  station: P("Tokyo Station Marunouchi Building", "東京駅丸の内駅舎", "東京都千代田区丸の内1-9-1", 35.6812, 139.7671),
  ramen: P("Tokyo Ramen Street", "東京ラーメンストリート", "東京都千代田区丸の内1-9-1 東京駅一番街B1", 35.6795, 139.7685, "10:30-23:00"),
  ginzasix: P("GINZA SIX", "GINZA SIX", "東京都中央区銀座6-10-1", 35.6696, 139.764, "10:30-20:30"),
  kabukiza: P("Kabuki-za Theatre", "歌舞伎座", "東京都中央区銀座4-12-15", 35.6695, 139.7678, "10:00-21:00"),
  tower: P("Tokyo Tower", "東京タワー", "東京都港区芝公園4-2-8", 35.6586, 139.7454, "09:00-23:00"),
  gyoen: P("Shinjuku Gyoen National Garden", "新宿御苑", "東京都新宿区内藤町11", 35.6852, 139.7101, "Tu-Su 09:00-18:00"),
  takashimaya: P("Takashimaya Times Square restaurants", "新宿高島屋", "東京都渋谷区千駄ヶ谷5-24-2", 35.6875, 139.7024, "11:00-23:00"),
  tmg: P("Tokyo Metropolitan Government Observatory", "東京都庁展望室", "東京都新宿区西新宿2-8-1", 35.6896, 139.6917, "09:30-22:00"),
  isetan: P("Isetan Shinjuku", "伊勢丹新宿店", "東京都新宿区新宿3-14-1", 35.6918, 139.7046, "10:00-20:00"),
  // alternatives
  skytree: P("Tokyo Skytree & Sumida Aquarium", "東京スカイツリー", "東京都墨田区押上1-1-2", 35.7101, 139.8107, "10:00-21:00"),
  ota: P("Ota Memorial Museum of Art", "太田記念美術館", "東京都渋谷区神宮前1-10-10", 35.6697, 139.7051, "Tu-Su 10:30-17:30"),
  amuse: P("Asakusa Culture Tourist Information Center", "浅草文化観光センター", "東京都台東区雷門2-18-9", 35.7107, 139.7966, "09:00-20:00"),
  ameyoko: P("Ueno Station Ecute (indoor shops & cafés)", "エキュート上野", "東京都台東区上野7-1-1", 35.7138, 139.7774, "08:00-22:00"),
  meijimuseum: P("Meiji Jingu Museum", "明治神宮ミュージアム", "東京都渋谷区代々木神園町1-1", 35.6739, 139.6995, "10:00-16:30"),
  scramble: P("Shibuya Scramble Square shops", "渋谷スクランブルスクエア", "東京都渋谷区渋谷2-24-12", 35.6584, 139.7022, "10:00-21:00"),
  tsukijihongwanji: P("Tsukiji Hongwanji Temple & café", "築地本願寺", "東京都中央区築地3-15-1", 35.6665, 139.7726, "06:00-16:00"),
  advertmuseum: P("Advertising Museum Tokyo (Caretta Shiodome)", "アドミュージアム東京", "東京都港区東新橋1-8-2 カレッタ汐留", 35.6646, 139.7623, "Tu-Sa 12:00-18:00"),
  mitsuichi: P("Mitsubishi Ichigokan Museum", "三菱一号館美術館", "東京都千代田区丸の内2-6-2", 35.6782, 139.7633, "Tu-Su 10:00-18:00"),
  kitte: P("KITTE Marunouchi", "KITTE丸の内", "東京都千代田区丸の内2-7-2", 35.6797, 139.7648, "11:00-21:00"),
  greenhouse: P("Shinjuku Gyoen Greenhouse", "新宿御苑 大温室", "東京都新宿区内藤町11", 35.6847, 139.7114, "Tu-Su 09:30-17:30"),
  cafe: P("Café at Ueno Park (Starbucks Ueno Onshi Park)", "スターバックス 上野恩賜公園店", "東京都台東区上野公園8-1", 35.7155, 139.7737, "08:00-21:00"),
  teahouse: P("Nakajima-no-Ochaya Teahouse", "中島の御茶屋", "東京都中央区浜離宮庭園1-1", 35.6595, 139.764, "09:00-16:30"),
  shibuyacafe: P("Shibuya Hikarie café floor", "渋谷ヒカリエ", "東京都渋谷区渋谷2-21-1", 35.659, 139.7038, "10:00-21:00"),
};

const rain = (id, title, place, description, kind = "sight", durationMin = 90) => ({
  rain: alt(id, title, kind, true, 2, place, description, durationMin),
});

const days = [
  {
    date: "2027-04-05",
    city: "Tokyo",
    activities: [
      A("d1a1", "09:30", 90, "Senso-ji Temple and Nakamise Street", "sight", false, 1, PL.sensoji,
        "Tokyo's oldest temple, reached through the red Kaminarimon gate and a street of old snack and souvenir shops.",
        "Go early before the tour groups arrive. Shoes stay on.",
        rain("d1a1-rain", "Asakusa Culture Tourist Information Center", PL.amuse,
          "Right across from the temple gate, with a free 8th-floor viewing deck over Senso-ji, all indoors.", "sight", 60)),
      A("d1a2", "11:30", 60, "Tempura lunch at Daikokuya", "food", true, 2, PL.daikokuya,
        "A family tempura house since 1887, famous for its dark, sweet tendon rice bowl.",
        "Expect a short queue. Prawn and fish tendon is pork- and beef-free."),
      A("d1a3", "14:00", 120, "Tokyo National Museum", "sight", true, 2, PL.tnm,
        "Japan's largest museum: samurai armour, kimono and Buddhist statues, with short English labels.",
        "Closed on Mondays.",
        {
          closed: alt("d1a3-closed", "Tokyo Skytree & Sumida Aquarium", "sight", true, 2, PL.skytree,
            "Open on Mondays, a short train ride away, with a sky deck and a calm indoor aquarium.", 120),
          tired: alt("d1a3-tired", "Coffee break by Ueno Park", "rest", true, 3, PL.cafe,
            "A quiet café with seats inside Ueno Park. Rest your feet for an hour.", 60),
        }),
      A("d1a4", "16:30", 60, "Evening walk around Shinobazu Pond", "sight", false, 3, PL.ueno,
        "An easy flat loop around the lotus pond and the little Bentendo temple on its island.",
        undefined,
        rain("d1a4-rain", "Ecute Ueno indoor shops & cafés", PL.ameyoko,
          "Indoor shops and snacks inside Ueno Station, so you stay dry on the way back.", "shopping", 60)),
    ],
  },
  {
    date: "2027-04-06",
    city: "Tokyo",
    activities: [
      A("d2a1", "09:30", 90, "Meiji Jingu Shrine", "sight", false, 1, PL.meiji,
        "A peaceful shrine in a big forest, five minutes from busy Harajuku. Mostly flat gravel paths.",
        "The walk from the gate to the shrine is about 10 minutes.",
        rain("d2a1-rain", "Meiji Jingu Museum", PL.meijimuseum,
          "The shrine's own modern museum, beside the forest path, with treasures of Emperor Meiji.", "sight", 60)),
      A("d2a2", "11:30", 60, "Gyoza lunch at Harajuku Gyoza Lou", "food", true, 2, PL.gyozalou,
        "Simple, cheap and very popular: fried or steamed dumplings with cucumber and bean sprouts.",
        "Gyoza contain pork. Ask for the vegetable side dishes if you avoid pork."),
      A("d2a3", "14:00", 90, "Picnic and stroll in Yoyogi Park", "sight", false, 2, PL.yoyogi,
        "A wide park where locals relax under cherry trees in early April.",
        undefined,
        {
          ...rain("d2a3-rain", "Ota Memorial Museum of Art", PL.ota,
            "A small, quiet ukiyo-e woodblock-print museum close by in Harajuku, fully indoors."),
          tired: alt("d2a3-tired", "Rest at Shibuya Hikarie café floor", "rest", true, 3, PL.shibuyacafe,
            "Comfortable chairs and big windows, one stop away by train.", 60),
        }),
      A("d2a4", "16:30", 90, "Sunset at Shibuya Sky", "sight", false, 2, PL.shibuyasky,
        "An open-air rooftop 230 m above the famous Shibuya Crossing.",
        "Book a sunset time slot online a few days before.",
        rain("d2a4-rain", "Shibuya Scramble Square shops", PL.scramble,
          "The same building's indoor shopping floors, with window views over the crossing.", "shopping", 90)),
    ],
  },
  {
    date: "2027-04-07",
    city: "Tokyo",
    activities: [
      A("d3a1", "10:00", 90, "Breakfast tasting at Tsukiji Outer Market", "food", false, 1, PL.tsukiji,
        "Narrow lanes of stalls selling grilled scallops, tamagoyaki omelette and fresh sushi.",
        "Most stalls close by early afternoon. Bring cash.",
        rain("d3a1-rain", "Tsukiji Hongwanji Temple & café", PL.tsukijihongwanji,
          "A striking Indian-style temple next to the market, with an indoor café serving a famous breakfast set.", "food", 90)),
      A("d3a2", "12:15", 90, "Hama-rikyu Gardens and matcha teahouse", "sight", false, 2, PL.hamarikyu,
        "A former shogun garden by the sea, with green tea and a sweet at the teahouse on the pond.",
        undefined,
        {
          ...rain("d3a2-rain", "Advertising Museum Tokyo", PL.advertmuseum,
            "A free, colourful museum of Japanese posters and TV ads, close by in Caretta Shiodome.", "sight", 60),
          tired: alt("d3a2-tired", "Sit down at Nakajima-no-Ochaya Teahouse", "rest", true, 3, PL.teahouse,
            "Skip the garden loop and go straight to the teahouse for matcha with a view.", 45),
        }),
      A("d3a3", "15:00", 120, "teamLab Planets digital art", "sight", true, 1, PL.teamlab,
        "Walk barefoot through light, water and flower rooms. A favourite for photos.",
        "Book tickets online. You walk through shallow water, so wear trousers you can roll up."),
      A("d3a4", "17:40", 90, "Night view from Tokyo City View", "sight", true, 2, PL.cityview,
        "Indoor observation deck on the 52nd floor of Roppongi Hills, with Tokyo Tower lit up at dusk.",
        undefined),
    ],
  },
  {
    date: "2027-04-08",
    city: "Tokyo",
    activities: [
      A("d4a1", "09:00", 60, "Imperial Palace East Gardens", "sight", false, 2, PL.palace,
        "Old castle walls and quiet lawns where Edo Castle once stood. Free entry.",
        "Closed on Mondays and Fridays.",
        rain("d4a1-rain", "Mitsubishi Ichigokan Museum", PL.mitsuichi,
          "A red-brick art museum in Marunouchi, a short walk from the palace.", "sight", 60)),
      A("d4a2", "10:30", 30, "Photo stop at Tokyo Station", "sight", false, 3, PL.station,
        "The restored 1914 red-brick station building, best seen from the plaza in front.",
        undefined,
        rain("d4a2-rain", "KITTE Marunouchi rooftop and atrium", PL.kitte,
          "An indoor mall in the old post office, with a covered view of the station.", "shopping", 30)),
      A("d4a3", "11:30", 60, "Lunch at Tokyo Ramen Street", "food", true, 2, PL.ramen,
        "Eight famous ramen shops under Tokyo Station. Most have a picture ticket machine.",
        "Some shops offer chicken or vegetable broth."),
      A("d4a4", "13:30", 90, "Window shopping at GINZA SIX", "shopping", true, 3, PL.ginzasix,
        "Ginza's biggest department store, with a free rooftop garden.",
        undefined),
      A("d4a5", "15:30", 60, "One act at Kabuki-za Theatre", "sight", true, 2, PL.kabukiza,
        "Watch a single act of traditional kabuki from the top floor with an English audio guide.",
        "Single-act tickets are sold on the day at the side entrance."),
      A("d4a6", "17:30", 60, "Tokyo Tower main deck", "sight", true, 3, PL.tower,
        "The red-and-white tower lights up at dusk. The main deck is 150 m up.",
        undefined),
    ],
  },
  {
    date: "2027-04-09",
    city: "Tokyo",
    activities: [
      A("d5a1", "09:30", 90, "Cherry blossoms at Shinjuku Gyoen", "sight", false, 1, PL.gyoen,
        "One of Tokyo's best gardens for cherry blossoms, with wide lawns and many benches.",
        "Small entry fee. Alcohol is not allowed inside.",
        rain("d5a1-rain", "Shinjuku Gyoen Greenhouse", PL.greenhouse,
          "The garden's own large glasshouse of tropical plants, so you still see the park in the rain.", "sight", 60)),
      A("d5a2", "12:00", 60, "Lunch at Takashimaya Times Square", "food", true, 2, PL.takashimaya,
        "Many restaurant floors in one building: sushi, tempura, noodles and halal-friendly options.",
        undefined),
      A("d5a3", "13:30", 60, "Free view from the Metropolitan Government Building", "sight", true, 2, PL.tmg,
        "A free 45th-floor observatory. On a clear day you can see Mount Fuji.",
        "Entry is free, with a quick bag check at the door."),
      A("d5a4", "15:00", 90, "Last-day shopping at Isetan Shinjuku", "shopping", true, 3, PL.isetan,
        "Famous food hall in the basement, good for boxed sweets to bring home.",
        undefined),
    ],
  },
];

// ---- "Tired" backups for every stop that has no Plan B yet, so every card can flip ----
const T = (id, name, localName, localAddress, lat, lon, openingHours, title, description, durationMin = 45) =>
  alt(id, title, "rest", true, 3, P(name, localName, localAddress, lat, lon, openingHours), description, durationMin);

const TIRED = {
  d1a2: T("d1a2-tired", "Asakusa EKIMISE food floor", "浅草エキミセ", "東京都台東区花川戸1-4-1", 35.7113, 139.7982, "10:00-20:00",
    "Easy seated lunch at EKIMISE", "A department-store restaurant floor on top of Asakusa Station: no queue, lifts, and chairs with backs.", 60),
  d2a2: T("d2a2-tired", "Omotesando Hills café floor", "表参道ヒルズ", "東京都渋谷区神宮前4-12-10", 35.6672, 139.7087, "11:00-21:00",
    "Quiet lunch at Omotesando Hills", "Calm cafés with soft seats, a short flat walk from Harajuku, away from the crowds.", 60),
  d2a4: T("d2a4-tired", "Shibuya Hikarie café floor", "渋谷ヒカリエ", "東京都渋谷区渋谷2-21-1", 35.659, 139.7038, "10:00-21:00",
    "Sit down with a city view at Shibuya Hikarie", "Big windows over Shibuya from a comfortable café seat, no queue and no ticket needed.", 60),
  d3a3: T("d3a3-tired", "Urban Dock LaLaport Toyosu", "アーバンドックららぽーと豊洲", "東京都江東区豊洲2-4-9", 35.6553, 139.793, "10:00-21:00",
    "Waterside café at LaLaport Toyosu", "Skip the barefoot walk and rest by the harbour, one stop from teamLab.", 60),
  d3a4: T("d3a4-tired", "Roppongi Hills", "六本木ヒルズ", "東京都港区六本木6-10-1", 35.6604, 139.7292, "11:00-23:00",
    "Early dinner at Roppongi Hills", "Sit down for dinner in the same building instead of queueing for the lift to the deck.", 60),
  d4a3: T("d4a3-tired", "Gransta Tokyo", "グランスタ東京", "東京都千代田区丸の内1-9-1", 35.6809, 139.7669, "08:00-22:00",
    "Seated bento at Gransta Tokyo", "Pick a bento inside Tokyo Station and eat in the seating area: no ramen queue.", 45),
  d4a4: T("d4a4-tired", "GINZA SIX rooftop garden", "GINZA SIX 屋上庭園", "東京都中央区銀座6-10-1", 35.6696, 139.764, "07:00-23:00",
    "Rest in the GINZA SIX rooftop garden", "A free, quiet garden on the roof with benches and trees. Take the lift straight up."),
  d4a5: T("d4a5-tired", "Kabuki-za rooftop garden", "歌舞伎座 屋上庭園", "東京都中央区銀座4-12-15", 35.6695, 139.7678, "10:00-18:30",
    "Tea in the Kabuki-za rooftop garden", "Free rooftop garden and teahouse above the theatre. No ticket or long sitting needed."),
  d4a6: T("d4a6-tired", "Shiba Park", "芝公園", "東京都港区芝公園4-10-17", 35.6545, 139.748, undefined,
    "See Tokyo Tower from Shiba Park", "Look up at the tower from a park bench below instead of queueing to go up."),
  d5a2: T("d5a2-tired", "Shinjuku Southern Terrace", "新宿サザンテラス", "東京都渋谷区代々木2-2-1", 35.6866, 139.7012, undefined,
    "Light lunch at Southern Terrace", "Open cafés with chairs right by the station, no lift or queue.", 60),
  d5a3: T("d5a3-tired", "Shinjuku Central Park", "新宿中央公園", "東京都新宿区西新宿2-11", 35.6905, 139.6895, undefined,
    "Rest in Shinjuku Central Park", "A calm park right next to the government building, with benches under the trees."),
  d5a4: T("d5a4-tired", "Isetan Shinjuku rooftop garden", "伊勢丹新宿店 アイ・ガーデン", "東京都新宿区新宿3-14-1", 35.6918, 139.7046, "10:00-19:00",
    "Rest in Isetan's rooftop garden", "Buy your sweets in the food hall, then sit in the free rooftop garden instead of shopping floor by floor."),
};
for (const d of days) {
  for (const a of d.activities) {
    if (TIRED[a.id]) a.planB = { ...(a.planB ?? {}), tired: TIRED[a.id] };
  }
}

// ---- Weather fixture (hourly, local time). Rain 75% at 14:00 on day 2. ----
const hours = [];
const baseTemp = [11, 11, 10, 10, 10, 10, 11, 12, 13, 15, 16, 17, 18, 19, 19, 19, 18, 17, 16, 15, 14, 13, 12, 12];
const dayOffset = [0, -1, 1, 2, 1];
const rainDay2 = { 11: 25, 12: 35, 13: 50, 14: 75, 15: 70, 16: 30, 17: 20, 18: 15 };
days.forEach((d, i) => {
  for (let h = 0; h < 24; h++) {
    let precipProb = [5, 10, 5, 5, 10][i] + (h % 3 === 0 ? 5 : 0);
    if (i === 1 && rainDay2[h] !== undefined) precipProb = rainDay2[h];
    const precipMm = precipProb >= 60 ? (precipProb >= 70 ? 2.4 : 1.1) : 0;
    hours.push({
      time: `${d.date}T${String(h).padStart(2, "0")}:00`,
      precipProb,
      precipMm,
      tempC: baseTemp[h] + dayOffset[i] - (i === 1 && h >= 13 ? 3 : 0),
    });
  }
});

const trip = {
  id: "demo",
  createdAt: "2026-12-02T08:00:00.000Z",
  isDemo: true,
  prefs: {
    destination: "Tokyo, Japan",
    startDate: "2027-04-05",
    endDate: "2027-04-09",
    travellers: 2,
    pace: "relaxed",
    maxWalkKmPerDay: 6,
    maxActivitiesPerDay: 4,
    earliestStart: "09:00",
    latestEnd: "21:00",
    middayRest: true,
    diet: ["no beef"],
    interests: ["temples", "food", "gardens", "shopping"],
    outputLang: "en",
  },
  countryCode: "JP",
  centre: { lat: 35.6812, lon: 139.7671 },
  days,
  weather: { source: "forecast", hours },
  holidays: [
    { date: "2027-04-29", name: "Shōwa Day", localName: "昭和の日" },
    { date: "2027-05-03", name: "Constitution Memorial Day", localName: "憲法記念日" },
    { date: "2027-05-04", name: "Greenery Day", localName: "みどりの日" },
    { date: "2027-05-05", name: "Children's Day", localName: "こどもの日" },
  ],
};

writeFileSync(out, JSON.stringify(trip, null, 2) + "\n");
console.log("wrote", out, days.map((d) => d.activities.length));
