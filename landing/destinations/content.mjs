// Copy for the destination pages (/destinations/<slug>). `npm run destinations` turns it into
// landing/destinations/<slug>/index.html (scripts/destinations.mjs); the build runs it too.
//
// Original copy. Every religious, timing or rule claim carries `verify`: the generator puts
// it in the page as a <!-- TODO-VERIFY: … --> comment next to the claim. Check each one,
// then delete its `verify` line. Times here stay vague on purpose ("around sunset"): exact
// times belong in traveldesk-bot plan/sights.py, with their sources.
//
// `pkg` is the package slug in traveldesk-bot packages_seed.py: "Plan this trip" opens
// /plan?package=<pkg>, which starts the planner from that package. `notify: true` (Char Dham,
// inactive until the planner does multi-city trips) swaps every "Plan this trip" for
// "Notify me when bookings open", an email to CONTACT_EMAIL (NOTIFY_MAILTO); no backend.
//
// `timed: true` on a guide, best-time or FAQ block, and `leadTimed` / `itineraryTimed` on a
// destination: that text mentions a temple or ceremony time (aarti, darshan, a ceremony,
// opening days). The page shows TIMING_NOTE right after it. Flag every new block that does.

// Wayvik's contact address: the one place it is written. The Char Dham "Notify me" links and
// the home page footer's "Contact support" (via vite.config.ts) both use it, until a contact
// page exists.
export const CONTACT_EMAIL = 'support@yourdomain.com';

const mailto = (subject, body) =>
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}` + (body ? `&body=${encodeURIComponent(body)}` : '');
export const NOTIFY_MAILTO = mailto('Notify me: Char Dham yatra', 'Name:\nPhone:\nGroup size:\nPreferred month:');
export const ENQUIRY_MAILTO = mailto('Wayvik enquiry');

export const DESTINATIONS = [
  {
    slug: 'varanasi',
    leadTimed: true,
    itineraryTimed: true,
    name: 'Varanasi',
    region: 'Uttar Pradesh',
    pkg: 'varanasi-kashi-vishwanath-ganga-aarti',
    title: 'Varanasi pilgrimage guide: Kashi Vishwanath and the Ganga Aarti | Wayvik',
    description:
      'Plan a Varanasi pilgrimage: darshan at Kashi Vishwanath, the evening Ganga aarti at Dashashwamedh Ghat, a sunrise boat ride, the best time to go and answers to common questions.',
    lead: 'A city of ghats, temples and narrow lanes on the Ganga. Come for darshan at Kashi Vishwanath, stay for the evening aarti, and see the river wake up from a boat.',
    attractions: ['Shri Kashi Vishwanath Temple', 'Dashashwamedh Ghat', 'Ganga Aarti', 'Sarnath'],
    guide: [
      {
        h: 'Kashi Vishwanath',
        p: 'The temple is dedicated to Shiva and is counted among the twelve Jyotirlingas. A newer corridor joins it to the river, so you can walk from the ghats to the temple gates. Phones, bags and leather items are usually left in lockers before you go in.',
        verify: 'Jyotirlinga status; the corridor reaching the river; what must be left in lockers.',
      },
      {
        h: 'The evening Ganga aarti',
        timed: true,
        p: 'Each evening at Dashashwamedh Ghat, a row of priests offers the aarti to the river with large brass lamps, bells and chants. Get there early for a place on the steps, or watch from a boat on the water.',
        verify: 'Held every evening at Dashashwamedh; the lamps, bells and chants described.',
      },
      {
        h: 'The ghats at first light',
        p: 'A boat at sunrise is the calmest way to see the ghats, from bathing pilgrims to the cremation fires at Manikarnika. Be respectful there: no photos of cremations.',
        verify: 'Manikarnika as a cremation ghat; the no-photos custom.',
      },
      {
        h: 'Getting there',
        p: 'Fly into Varanasi (VNS). The drive into the old city takes about an hour, and the last stretch to the ghats is on foot or by cycle rickshaw.',
        verify: 'Drive time from the airport; vehicles stopping short of the ghats.',
      },
    ],
    bestTime: {
      timed: true,
      p: 'October to March is the most comfortable: cool, dry mornings and clear evenings for the aarti. April to June is very hot. In the monsoon (July to September) the river can rise over the lower ghats, and the aarti sometimes moves higher up.',
      verify: 'Seasons, and the aarti moving during monsoon floods.',
    },
    itinerary: [
      'Day 1: Arrive, check in near the ghats, and watch the evening aarti at Dashashwamedh Ghat.',
      'Day 2: Sunrise boat ride, darshan at Kashi Vishwanath, then the old city’s lanes. Add Sarnath in the afternoon if you like.',
      'Day 3: A slow morning by the river, then fly home.',
    ],
    faq: [
      {
        q: 'How many days do I need in Varanasi?',
        timed: true,
        a: 'Two nights is enough for darshan, the evening aarti and a sunrise boat ride. Add a day for Sarnath or a slower pace.',
      },
      {
        q: 'What time is the Ganga aarti?',
        timed: true,
        a: 'It starts around sunset, so earlier in winter and later in summer, and lasts under an hour. Arrive well before it starts.',
        verify: 'Starts around sunset; lasts under an hour.',
      },
      {
        q: 'Is there a dress code at Kashi Vishwanath?',
        a: 'Dress modestly, with shoulders and knees covered. Some darshan and puja tickets set their own dress rules, so check when you book them.',
        verify: 'Dress expectations and ticket-specific dress rules.',
      },
      {
        q: 'Can Wayvik book darshan or aarti passes?',
        a: 'Not yet. Wayvik plans your days and books flights and your stay. Book darshan or puja passes with the temple trust directly.',
      },
    ],
  },
  {
    slug: 'tirupati',
    leadTimed: true,
    itineraryTimed: true,
    name: 'Tirupati',
    region: 'Andhra Pradesh',
    pkg: 'tirupati-venkateswara-darshan',
    title: 'Tirupati pilgrimage guide: Sri Venkateswara darshan at Tirumala | Wayvik',
    description:
      'Plan a Tirupati trip: darshan of Sri Venkateswara at Tirumala, how darshan slots work, the Padmavathi temple, the best time to go and answers to common questions.',
    lead: 'High on the Tirumala hills above Tirupati town, the temple of Sri Venkateswara draws pilgrims every day of the year. Plan around your darshan slot and the rest falls into place.',
    attractions: ['Sri Venkateswara Temple, Tirumala', 'Sri Padmavathi Ammavari Temple, Tiruchanur'],
    guide: [
      {
        h: 'Darshan at Tirumala',
        timed: true,
        p: 'The temple is run by Tirumala Tirupati Devasthanams (TTD). There is a free darshan queue and paid darshan with a timed slot, which TTD sells online. A slot is the surest way to keep your day predictable.',
        verify: 'Free and paid darshan types; slots sold online by TTD.',
      },
      {
        h: 'Up the hill',
        p: 'Most visitors go up from Tirupati to Tirumala by road on the ghat roads. Many pilgrims choose to climb the stone steps of the footpath instead, as an offering.',
        verify: 'Ghat road access; the footpath climb as a practice.',
      },
      {
        h: 'Sri Padmavathi temple',
        p: 'Many pilgrims also visit the temple of Sri Padmavathi, Venkateswara’s consort, at Tiruchanur near Tirupati town.',
        verify: 'Padmavathi as consort; the custom of visiting; location at Tiruchanur.',
      },
      {
        h: 'Getting there',
        p: 'Fly into Tirupati (TIR), then go by road up to Tirumala. Leave time for security checks on the way up.',
        verify: 'Security checks on the way up.',
      },
    ],
    bestTime: {
      timed: true,
      p: 'September to February is cooler and easier for long queues. The temple is busiest at festival times such as Brahmotsavam, on weekends and in school holidays, so book a slot early for those dates.',
      verify: 'Seasons; Brahmotsavam and weekends as the busiest times.',
    },
    itinerary: [
      'Day 1: Arrive in Tirupati, check in, and visit the Padmavathi temple at Tiruchanur in the evening.',
      'Day 2: Go up to Tirumala for your darshan slot, with the rest of the day kept free for queues.',
      'Day 3: Rest, shop for prasadam, and fly home.',
    ],
    faq: [
      {
        q: 'How long does darshan take?',
        timed: true,
        a: 'With a timed slot it is usually a few hours from entry. The free queue can take much longer on busy days, so keep the whole day free.',
        verify: 'Typical durations with and without a slot.',
      },
      {
        q: 'Do I need to book darshan in advance?',
        timed: true,
        a: 'For a timed slot, yes: book on TTD’s own website as early as you can. Then plan your flights and stay around it with Wayvik.',
        verify: 'Advance booking on TTD’s website.',
      },
      {
        q: 'Is there a dress code?',
        a: 'Traditional dress is expected for darshan. Check TTD’s current rules before you go.',
        verify: 'Traditional dress requirement.',
      },
      {
        q: 'Can Wayvik book my darshan slot?',
        a: 'Not yet. Wayvik books flights and your stay and plans the days; the darshan slot is booked with TTD.',
      },
    ],
  },
  {
    slug: 'amritsar',
    leadTimed: true,
    itineraryTimed: true,
    name: 'Amritsar',
    region: 'Punjab',
    pkg: 'amritsar-golden-temple',
    title: 'Amritsar travel guide: the Golden Temple, langar and Wagah | Wayvik',
    description:
      'Plan a trip to Amritsar: visiting Sri Harmandir Sahib (the Golden Temple), eating at the langar, Jallianwala Bagh, the Attari–Wagah border ceremony, the best time to go and common questions.',
    lead: 'The Golden Temple at dawn, the langar at lunch and a border ceremony at sunset: Amritsar packs a lot into two days, all within easy reach of the old city.',
    attractions: ['Sri Harmandir Sahib (Golden Temple)', 'Jallianwala Bagh', 'Attari–Wagah border'],
    guide: [
      {
        h: 'Sri Harmandir Sahib',
        timed: true,
        p: 'The holiest gurdwara of Sikhism welcomes visitors of every faith. Cover your head, leave your shoes at the counter and wash your feet before you enter. Go early in the morning and again after dark, when the temple is lit up on the water.',
        verify: 'Holiest gurdwara; open to all faiths; head covering, shoes and feet-washing customs.',
      },
      {
        h: 'The langar',
        p: 'The temple’s community kitchen serves a free vegetarian meal to everyone who comes, seated together on the floor. Volunteers cook and serve, and you are welcome to help.',
        verify: 'Free meal for all; vegetarian; volunteers welcome to help.',
      },
      {
        h: 'Jallianwala Bagh',
        p: 'A short walk from the temple, the garden is a memorial to the people killed there in 1919.',
      },
      {
        h: 'The Attari–Wagah border ceremony',
        timed: true,
        p: 'Every evening before sunset, the border guards of India and Pakistan lower their flags in a loud, choreographed ceremony. Go early: seats fill up well before it starts.',
        verify: 'Daily before sunset; seats filling early.',
      },
    ],
    bestTime: {
      p: 'October to March is the pleasant season; winter mornings can be foggy. Summers are very hot. The temple is at its most crowded around Guru Nanak Gurpurab, Baisakhi and Bandi Chhor Divas.',
      verify: 'Seasons; the festival crowd times.',
    },
    itinerary: [
      'Day 1: Arrive, check in near the temple, and see the Golden Temple lit up after dark.',
      'Day 2: The temple early in the morning, langar, Jallianwala Bagh, then the Attari–Wagah ceremony in the evening.',
      'Day 3: Breakfast in the old city and fly home.',
    ],
    faq: [
      {
        q: 'Can anyone visit the Golden Temple?',
        a: 'Yes, people of every faith are welcome. Cover your head, take off your shoes and don’t bring tobacco or alcohol.',
        verify: 'Open to all; head covering, shoes, tobacco and alcohol rules.',
      },
      {
        q: 'When is the Palki Sahib ceremony?',
        timed: true,
        a: 'Twice a day: early in the morning, when the Guru Granth Sahib is carried into the temple, and late at night, when it is carried back. The times shift with the season.',
        verify: 'Twice daily; what is carried; seasonal shifts.',
      },
      {
        q: 'How far is the Wagah border from the temple?',
        timed: true,
        a: 'Under an hour by road. Leave early enough to be seated before the ceremony starts.',
        verify: 'Drive time.',
      },
      {
        q: 'Does Wayvik price the trip as a package?',
        a: 'No fixed price. Wayvik finds live flights and stays for your dates, and you can change anything before you book.',
      },
    ],
  },
  {
    slug: 'shirdi',
    itineraryTimed: true,
    name: 'Shirdi',
    region: 'Maharashtra',
    pkg: 'shirdi-sai-baba',
    title: 'Shirdi pilgrimage guide: Sai Baba darshan and aarti | Wayvik',
    description:
      'Plan a Shirdi trip: darshan at the Sai Baba Samadhi Mandir, the daily aartis, Dwarkamai and Chavadi, the best time to go and answers to common questions.',
    lead: 'A small town built around the memory of Sai Baba. One night is enough for darshan, an aarti and the places he lived.',
    attractions: ['Shri Saibaba Samadhi Mandir', 'Dwarkamai', 'Chavadi'],
    guide: [
      {
        h: 'The Samadhi Mandir',
        timed: true,
        p: 'The temple holds Sai Baba’s samadhi and is run by the Shri Saibaba Sansthan Trust. Darshan runs through the day, between the aartis.',
        verify: 'Samadhi in the temple; run by the Sansthan; darshan between aartis.',
      },
      {
        h: 'The daily aartis',
        timed: true,
        p: 'Four aartis mark the day: Kakad at dawn, Madhyan at midday, Dhoop at sunset and Shej at night. Seats for some of them are limited, so plan which one you want.',
        verify: 'The four aartis and their times of day; limited seats.',
      },
      {
        h: 'Dwarkamai and Chavadi',
        p: 'Dwarkamai, the old mosque where Sai Baba lived, and the Chavadi, where he slept on alternate nights, are a few minutes’ walk from the temple.',
        verify: 'Dwarkamai as the mosque he lived in; Chavadi on alternate nights.',
      },
      {
        h: 'Getting there',
        p: 'Fly into Shirdi (SAG), or come by train to Sainagar Shirdi. The temple is a short drive from either.',
        verify: 'Airport and railway station names; distances.',
      },
    ],
    bestTime: {
      p: 'October to March is the most comfortable. Thursdays are busier than other days, and festivals such as Ram Navami, Guru Purnima and Vijayadashami draw very large crowds.',
      verify: 'Seasons; Thursdays and the festival crowd times.',
    },
    itinerary: [
      'Day 1: Arrive, check in near the temple, darshan in the afternoon, and the Dhoop aarti at sunset.',
      'Day 2: Dwarkamai and Chavadi in the morning, then fly home. Add Shani Shingnapur if you have time.',
    ],
    faq: [
      {
        q: 'How long should I stay in Shirdi?',
        a: 'One night covers darshan, an aarti and the town. Stay two if you want a second darshan or a day trip.',
      },
      {
        q: 'What are the aarti timings?',
        timed: true,
        a: 'Kakad aarti is at dawn, Madhyan at midday, Dhoop at sunset and Shej at night. Check the Sansthan’s site for the exact times on your dates.',
        verify: 'Times of day for each aarti.',
      },
      {
        q: 'Can I take my phone into the temple?',
        a: 'Phones are usually not allowed inside; use the lockers before you join the queue.',
        verify: 'Phone rule and lockers.',
      },
      {
        q: 'Can Wayvik book aarti passes?',
        a: 'Not yet. Wayvik books flights and your stay and plans the days; aarti passes are booked with the Sansthan.',
      },
    ],
  },
  {
    slug: 'char-dham',
    leadTimed: true,
    itineraryTimed: true,
    name: 'Char Dham',
    region: 'Uttarakhand',
    pkg: 'char-dham-yatra',
    seasonal: true,
    notify: true, // its package is inactive: needs multi-city planner
    title: 'Char Dham Yatra guide: Yamunotri, Gangotri, Kedarnath, Badrinath | Wayvik',
    description:
      'Plan the Char Dham Yatra in Uttarakhand: the four shrines, when the temples open and close, the treks, registration, the best time to go and answers to common questions.',
    lead: 'Four Himalayan shrines in one journey by road. The temples open only part of the year, so the trip starts with the calendar.',
    attractions: ['Yamunotri Temple', 'Gangotri Temple', 'Kedarnath Temple', 'Badrinath Temple'],
    guide: [
      {
        h: 'The four shrines',
        p: 'Yamunotri, at the source of the Yamuna; Gangotri, for the Ganga; Kedarnath, a temple of Shiva and one of the twelve Jyotirlingas; and Badrinath, a temple of Vishnu. Pilgrims traditionally visit them from west to east, in that order.',
        verify: 'Each shrine’s deity and river; Jyotirlinga status; the traditional order.',
      },
      {
        h: 'When the temples are open',
        timed: true,
        p: 'The shrines open in spring and close for winter, usually around Diwali and Bhai Dooj. The exact days are announced each year, so check them before you book.',
        verify: 'Spring opening; closing around Diwali and Bhai Dooj; yearly announcement.',
      },
      {
        h: 'The walks',
        p: 'Yamunotri and Kedarnath are reached on foot from the last road point. Ponies and palkis are available, and Kedarnath also has helicopter services. All four are at high altitude, so take it slowly and carry warm clothes.',
        verify: 'Walk-in access at Yamunotri and Kedarnath; ponies, palkis, helicopters.',
      },
      {
        h: 'Registration',
        p: 'Pilgrims register with the Uttarakhand government before the yatra. Do it before you travel and carry proof with you.',
        verify: 'Registration requirement and carrying proof.',
      },
    ],
    bestTime: {
      timed: true,
      p: 'May–June and September–October are the usual windows. July and August bring the monsoon, with landslides that can close roads for days. The temples are shut through the winter.',
      verify: 'Best windows; monsoon landslides; winter closure.',
    },
    itinerary: [
      'Day 1: Fly to Dehradun and drive towards Barkot.',
      'Days 2–3: Yamunotri, then on to Uttarkashi.',
      'Days 4–5: Gangotri, then the long drive towards Guptkashi.',
      'Days 6–7: Kedarnath, on foot, by pony or by helicopter.',
      'Days 8–9: Badrinath, with a night there.',
      'Days 10–11: Down to Rishikesh or Haridwar for the Ganga aarti, then fly home from Dehradun.',
    ],
    faq: [
      {
        q: 'When does the Char Dham Yatra open?',
        timed: true,
        a: 'In spring, on dates the temples’ committees announce each year. Wayvik can’t book this multi-stop trip yet; ask to be told when bookings open.',
        verify: 'Opening in spring; dates announced yearly.',
      },
      {
        q: 'How many days does the yatra take?',
        a: 'About ten to twelve days by road from Dehradun, with time for the walks and the weather.',
      },
      {
        q: 'Is it hard?',
        a: 'Two of the shrines need a long walk at altitude. If walking is hard for you, use a pony, a palki or, for Kedarnath, a helicopter.',
        verify: 'Which shrines need walks; transport options.',
      },
      {
        q: 'Do I need to register?',
        a: 'Yes, with the Uttarakhand government before you go.',
        verify: 'Registration requirement.',
      },
    ],
  },
];
