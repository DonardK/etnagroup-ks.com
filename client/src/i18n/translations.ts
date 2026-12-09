export type Locale = 'sq' | 'en' | 'de'

export const LOCALES: { code: Locale; label: string }[] = [
  { code: 'sq', label: 'SQ' },
  { code: 'en', label: 'EN' },
  { code: 'de', label: 'DE' },
]

export const LOCALE_ARIA_LABELS: Record<Locale, string> = {
  sq: 'Shqip',
  en: 'English',
  de: 'Deutsch',
}

const sq = {
  nav: {
    home: 'Ballina',
    projects: 'Projektet',
    about: 'Për Ne',
    contact: 'Na Kontaktoni',
    chat: 'Bisedo me mua',
    chatAria: 'Bisedo me asistentin AI',
  },
  home: {
    tagline: 'Ndërtojmë të Ardhmen',
    projectsTitle: 'Projektet Tona',
    projectsSubtitle: 'Portofolio i komplekseve rezidenciale premium',
    location: 'Lokacioni',
    viewDetails: 'Shiko Detajet',
    statusCompleted: 'I Përfunduar',
    statusConstruction: 'Në Ndërtim',
    statusSoon: 'Së Shpejti',
    flatSelectorTitle: 'Gjej Banesën Tënde',
    flatSelectorSubtitle:
      'Filtroni manualisht sipas qytetit, numrit të dhomave dhe sipërfaqes — ose përdorni asistentin AI.',
    filterCity: 'Qyteti',
    filterBedrooms: 'Dhoma gjumi',
    filterSize: 'Sipërfaqja (m²)',
    filterAll: 'Të gjitha',
    filterResults: 'Rezultatet',
    filterNoResults: 'Nuk u gjet asnjë banesë me këto filtra. Provoni të zgjeroni kriteret.',
    filterSelectHint: 'Zgjidhni të paktën një filtër për të parë banesat e disponueshme.',
    viewPlan: 'Shiko Planimetrinë',
    bedroom: (n: number) => (n === 1 ? '1 dhomë gjumi' : `${n} dhoma gjumi`),
    orUseAi: 'Ose bisedoni me asistentin tonë AI për rekomandime të personalizuara.',
  },
  chat: {
    promo:
      'Gjeje banesën ideale në 30 sekonda me Ndihmësin tonë të avancuar AI',
    promoAria: 'Hap asistentin AI për të gjetur banesën ideale',
    assistant: 'Asistente Dixhitale',
    greeting: `Përshëndetje! Unë jam Etna, këshilltarja dixhitale e Etna Group. Më tregoni qytetin (Prishtinë, Prizren ose Malishevë), sa m² ose sa dhoma gjumi ju duhen — ose cilin projekt (Elsa, Tiani, Tara, Joni).`,
    placeholder: 'Shkruani mesazhin tuaj…',
    disclaimer:
      'Etna mund të gabojë. Bisedat tuaja ruhen dhe lexohen nga Etna Group për të përmirësuar shërbimin.',
    privacyLink: 'Politika e privatësisë',
    viewPlan: 'Shiko Planimetrinë',
    errorGeneric: 'Më vjen keq, ndodhi një gabim. Ju lutem provoni përsëri.',
    errorUnavailable:
      'Më vjen keq, shërbimi nuk është i disponueshëm për momentin. Ju lutem provoni më vonë ose na kontaktoni në info@etnagroup-ks.com.',
    assistantName: 'Etna',
    chatAria: 'Asistenti i chat-it Etna Group',
    closeChat: 'Mbyll chat-in',
    typeMessage: 'Shkruani mesazhin',
    sendMessage: 'Dërgo mesazhin',
    openChatAssistant: 'Hap asistentin AI të chat-it',
    closeChatAssistant: 'Mbyll asistentin AI të chat-it',
  },
  footer: {
    locations: 'Lokacionet Tona',
    tagline: 'Hapësira Rezidenciale Premium',
    home: 'Ballina',
    about: 'Për Ne',
    contact: 'Kontakt',
    privacy: 'Privatësia',
    copyright: 'Të gjitha të drejtat e rezervuara.',
    mapElsaOffice: 'Elsa Residence & Zyrë Prishtinë',
    mapPrizrenOffice: 'Zyrë Prizren',
    mapTara: 'Tara Residence',
    mapTiani: 'Tiani Residence',
    mapJoni: 'Joni Residence',
    showMap: 'Shfaq hartën',
    mapNotice: 'Harta ngarkohet nga Google Maps vetëm pasi ta hapni. Atëherë Google merr adresën tuaj IP dhe mund të përdorë cookies.',
    companyName: 'Etna Group.',
  },
  about: {
    title: 'Për Ne',
    hero:
      'Etna Group është një kompani e specializuar në zhvillimin e komplekseve rezidenciale premium në Kosovë',
    projects: 'Projekte',
    units: 'Njësi',
    residents: 'Banorë',
    learnMore: 'Mëso Më Shumë',
    visionTitle: 'Vizioni Ynë',
    visionBody:
      'Etna Group synon të jetë lider në tregun e zhvillimit rezidencial në Kosovë, duke ofruar komplekse që kombinon arkitekturë moderne, teknologji të avancuar dhe jetesë premium. Ne besojmë në ndërtimin e komuniteteve që përmirësojnë jetën e banorëve tanë dhe kontribuojnë në zhvillimin e qëndrueshëm të qytetit.',
    valueQualityTitle: 'Cilësi Premium',
    valueQualityBody:
      'Materiale dhe teknologji më të mira për rezultate të jashtëzakonshme',
    valueSustainabilityTitle: 'Qëndrueshmëri',
    valueSustainabilityBody:
      'Dizajn që respekton mjedisin dhe promovon jetesë të qëndrueshme',
    valueCommunityTitle: 'Komunitet',
    valueCommunityBody:
      'Krijimi i hapësirave që lidhin njerëzit dhe ndërtojnë komunitete të forta',
  },
  contact: {
    title: 'Na Kontaktoni',
    subtitle: 'Jemi këtu për t\'ju ndihmuar të gjeni banesën tuaj të ëndrrave',
    formIntro:
      'Jemi këtu për t\'ju ndihmuar. Plotësoni formularin më poshtë dhe ne do t\'ju kontaktojmë sa më shpejt të jetë e mundur.',
    name: 'Emri',
    nameFull: 'Emri dhe Mbiemri *',
    namePlaceholder: 'Shkruani emrin tuaj',
    email: 'Email',
    phone: 'Telefoni',
    phoneFull: 'Numri i Telefonit *',
    project: 'Projekti',
    projectInterested: 'Projekti i Interesuar',
    message: 'Mesazhi',
    messageLabel: 'Mesazhi *',
    send: 'Dërgo Mesazhin',
    sending: 'Duke dërguar…',
    success: 'Mesazhi u dërgua me sukses!',
    successDetail: '✓ Mesazhi u dërgua me sukses! Do t\'ju kontaktojmë së shpejti.',
    error: 'Gabim në dërgim. Ju lutem provoni përsëri.',
    errorDetail:
      '✗ Dërgimi dështoi. Ju lutem provoni përsëri ose na kontaktoni direkt në info@etnagroup-ks.com',
    messagePlaceholder: 'Shkruani mesazhin tuaj këtu...',
    selectProject: 'Zgjidhni projektin',
    general: 'Informacion i Përgjithshëm',
    contactInfo: 'Informacioni i Kontaktit',
    address: 'Adresa',
    officePrishtina: 'Zyrë Prishtinë:',
    officePrizren: 'Zyrë Prizren:',
    addressPrishtina: 'Prishtinë, Rr. Malush Kosova',
    addressPrizren: 'Prizren, Rrethrrotullimi Ortakoll',
    workingHours: 'Orari i Punës',
    hoursWeekdays: 'E Hënë - E Shtunë: 09:00 - 17:00',
    hoursSunday: 'E Diel: Mbyllur',
    followUs: 'Na Ndiqni',
    phonePlaceholder: '+383 XX XXX XXX',
    emailPlaceholder: 'email@example.com',
    projectElsa: 'Elsa Residence',
    projectTara: 'Tara Residence',
    projectTiani: 'Tiani Residence',
    projectJoni: 'Joni Residence',
    projectEtna: 'Etna Residence',
  },
  report: {
    title: 'Raporto një problem',
    subtitle: 'Na tregoni çfarë nuk funksionon ose çfarë mund të përmirësohet në faqe.',
    descriptionLabel: 'Përshkrimi i problemit *',
    descriptionPlaceholder: 'P.sh. linku i planimetrisë nuk hapet, teksti i gabuar, etj.',
    emailLabel: 'Email (opsional)',
    emailPlaceholder: 'email@example.com',
    submit: 'Dërgo raportin',
    sending: 'Duke dërguar…',
    success: 'Faleminderit! Raporti u dërgua.',
    error: 'Dërgimi dështoi. Ju lutem provoni përsëri.',
    close: 'Mbyll',
    footerLink: 'Raporto problem',
  },
  privacy: {
    title: 'Politika e Privatësisë',
    lastUpdated: 'Përditësuar më: 9 dhjetor 2026',
    sections: [
      {
        heading: 'Përmbledhje',
        body: 'Kjo politikë shpjegon si Etna Group ("ne", "na") mbledh dhe përdor informacionin kur përdorni faqen etnagroup-ks.com dhe asistentin tonë AI "Etna". Duke përdorur asistentin, ju pranoni që bisedat tuaja mund të ruhen dhe të lexohen nga ekipi ynë.',
      },
      {
        heading: 'Çfarë mbledhim',
        body: 'Kur përdorni chat-in me Etna, ne ruajmë mesazhet që dërgoni dhe përgjigjet e asistentit. Gjithashtu mund të ruajmë metadate të sesionit si data dhe ora, vendi i përafërt (nga adresa IP), dhe informacion bazë për shfletuesin tuaj. Nuk kërkojmë emër, email apo numër telefoni për të përdorur chat-in.',
      },
      {
        heading: 'Si i përdorim bisedat',
        body: 'Ekipi i Etna Group lexon bisedat për të kuptuar çfarë pyesin vizitorët — për shembull, çfarë lloj banesash kërkojnë, çfarë pyetjesh kanë për projektet tona, dhe si mund ta përmirësojmë faqen, shërbimin dhe asistentin AI. Ne nuk i shesim bisedat palëve të treta.',
      },
      {
        heading: 'Kush ka qasje',
        body: 'Qasja në regjistrat e bisedave është e kufizuar te stafi i autorizuar i Etna Group që punon në përmirësimin e faqes, marketingut dhe shërbimit ndaj klientëve.',
      },
      {
        heading: 'Statistikat e faqes',
        body: 'Numërojmë vizitat dhe klikimet në faqe në mënyrë anonime për ta përmirësuar faqen. Nuk përdorim cookies dhe asgjë nuk ruhet në pajisjen tuaj. Nuk ruajmë adresa IP apo identifikues të pajisjes — vetëm shtetin (nga ofruesi ynë i hostimit, Cloudflare) dhe nëse po përdorni telefon apo kompjuter. Cloudflare Web Analytics (pa cookies) mat shpejtësinë e faqes. Nëse na dërgoni një kërkesë përmes formularit të kontaktit, një përmbledhje e shkurtër e asaj që keni parë gjatë asaj vizite (p.sh. për cilat banesa keni parë turin 360° dhe sa dhoma) i bashkëngjitet mesazhit tuaj, që ekipi ynë i shitjeve t\'ju ndihmojë më mirë.',
      },
      {
        heading: 'Hartat (Google Maps)',
        body: 'Harta në fund të faqes nuk ngarkohet automatikisht. Vetëm pasi klikoni "Shfaq hartën" ajo ngarkohet nga Google Maps; atëherë Google merr adresën tuaj IP dhe mund të vendosë cookies sipas politikës së vet të privatësisë. Pa këtë klikim, asgjë nuk dërgohet te Google.',
      },
      {
        heading: 'Ruajtja e të dhënave',
        body: 'Bisedat ruhen derisa të fshihen për qëllime biznesi ose ligjore. Ne mund të fshijmë të dhëna të vjetra periodikisht.',
      },
      {
        heading: 'Të drejtat tuaja',
        body: 'Mund të na kontaktoni në info@etnagroup-ks.com për pyetje rreth të dhënave tuaja ose për të kërkuar informacion mbi bisedat e ruajtura. Do t\'ju përgjigjemi brenda një afati të arsyeshëm.',
      },
      {
        heading: 'Kontakt',
        body: 'Për çdo pyetje rreth kësaj politike:\n\nEtna Group\nEmail: info@etnagroup-ks.com\nTelefon: +383 46 38 38 38',
      },
    ],
  },
  status: {
    completed: 'I Përfunduar',
    'under-construction': 'Në Ndërtim',
    planning: 'Së Shpejti',
  },
  seo: {
    siteName: 'Etna Group',
    defaultTitle: 'Etna Group — Banesa Premium në Kosovë',
    defaultDescription:
      'Etna Group — komplekse rezidenciale premium në Prishtinë, Prizren dhe Malishevë. Elsa, Tiani, Tara dhe Joni Residence. Gjeni banesën ideale me asistentin tonë AI.',
    homeTitle: 'Etna Group — Banesa Premium & Komplekse Rezidenciale në Kosovë',
    homeDescription:
      'Zbuloni Elsa, Tiani, Tara dhe Joni Residence — banesa premium nga Etna Group në Kosovë. Filtroni sipas qytetit dhe metrave katrorë ose përdorni asistentin AI për të gjetur banesën ideale.',
    aboutTitle: 'Për Ne — Etna Group Kosovo',
    aboutDescription:
      'Mësoni për Etna Group, kompaninë kosovare të ndërtimit që zhvillon komplekse rezidenciale premium në Prishtinë, Prizren dhe Malishevë.',
    contactTitle: 'Kontakt — Etna Group',
    contactDescription:
      'Kontaktoni Etna Group për banesa në Elsa, Tiani, Tara dhe Joni Residence. Telefon, email dhe formular kontakti.',
    privacyTitle: 'Politika e Privatësisë — Etna Group',
    privacyDescription:
      'Si Etna Group mbledh dhe përdor bisedat me asistentin AI Etna për të përmirësuar shërbimin dhe faqen.',
    projectTitle: (name: string) => `${name} — Etna Group`,
    projectDescription: (name: string, city: string) =>
      `${name} në ${city} — kompleks rezidencial premium nga Etna Group. Shikoni planimetritë dhe kontaktoni për vizita.`,
  },
  common: {
    newBadge: 'E re',
    logoAlt: 'Logo Etna Group',
    heroVideoAria: 'Video hero Etna Group',
    openMenu: 'Hap menunë',
    closeMenu: 'Mbyll menunë',
    languageAria: 'Gjuha',
    brandName: 'Etna Group',
    areaSqm: (n: number) => `${n} m²`,
  },
  project: {
    notFound: 'Projekti nuk u gjet',
    backToHome: 'Kthehu në Ballinë',
    location: 'Lokacioni',
    status: 'Statusi',
    statusInPlanning: 'Në Planifikim',
    buildings: 'Ndërtesat',
    buildingSingular: 'Ndërtesë',
    buildingPlural: (n: number) => `${n} Ndërtesa`,
    features: 'Karakteristikat',
    mapSelectFloor: 'Zgjedhni Katin Tuaj',
    mapSelectApartment: 'Zgjidhni Banesën',
    mapSelectBlock: 'Zgjidhni Bllokun',
    mapHintFloor: 'Klikoni mbi katin për të parë tipet e banesave',
    mapHintApartment: 'Klikoni për të parë tipet e banesave',
    mapHintBlock: 'Klikoni mbi bllokun për të parë tipet e banesave',
    sectionUnderConstruction: 'Në Ndërtim',
    sectionUnderConstructionBody:
      'Seksioni për zgjedhjen e banesave është në zhvillim dhe do të jetë i disponueshëm së shpejti.',
    moreInfoPrefix: 'Për informacion më të detajuar, ju lutem',
    contactUsLink: 'na kontaktoni',
  },
  residence: {
    backToElsa: 'Kthehu te Elsa Residence',
    backToTiani: 'Kthehu te Tiani Residence',
    backToTara: 'Kthehu te Tara Residence',
    backToJoni: 'Kthehu te Joni Residence',
    blockTitle: (residence: string, block: string) => {
      const name = residence === 'tiani' ? 'Tiani Residence' : 'Elsa Residence'
      return `${name} — Blloku ${block}`
    },
    blockSubtitle: (block: string) => `Tipet e banesave në Bllokun ${block}`,
    joniFloorTitle: (floor: number) => `Joni Residence — Kati ${floor}`,
    joniFloorSubtitle: (floor: number) => `Tipet e banesave në Katin ${floor}`,
    taraTitle: 'Tara Residence',
    taraSubtitle: 'Tipet e banesave në Tara Residence',
    blockEComingSoon: 'Planimetritë me m² për Bllokun E do të shtohen së shpejti.',
    elsaResidenceAlt: 'Elsa Residence',
    tianiResidenceAlt: 'Tiani Residence',
    taraResidenceAlt: 'Tara Residence',
    joniResidenceAlt: 'Joni Residence',
  },
  group: {
    block: (letter: string) => `Blloku ${letter}`,
    floor: (n: number) => `Kati ${n}`,
  },
  cities: {
    prishtina: 'Prishtinë',
    prizren: 'Prizren',
    malisheva: 'Malishevë',
  },
  qr: {
    website: 'Faqja Web',
    phone: 'Telefoni',
    officePrishtina: 'Zyrë Prishtinë',
    officePrizren: 'Zyrë Prizren',
    openMaps: 'Hap në Google Maps',
    facebook: 'Facebook',
    instagram: 'Instagram',
    tiktok: 'TikTok',
    tagline: 'Na ndiqni kudo',
  },
  error: {
    title: 'Ups! Diçka shkoi keq',
    message: 'Na vjen keq për shqetësimin. Ju lutem rifreskoni faqen.',
    refresh: 'Rifresko Faqen',
  },
  whatsapp: {
    prefilledMessage: 'Përshëndetje, jam i/e interesuar per një banesë.',
    ariaLabel: 'Na kontaktoni në WhatsApp',
  },
  tour: {
    cta: 'Tur virtual 360°',
    badge: '360°',
    sectionTitle: 'Ecni brenda banesave',
    sectionSubtitle: (group: string) =>
      `${group}: tur virtual 360° në çdo dhomë. Zgjidhni një banesë dhe lëvizni nga dhoma në dhomë.`,
    roomsIn360: (n: number) => `${n} dhoma në 360°`,
    title: (name: string) => `Tur virtual 360° — ${name}`,
    back: 'Kthehu',
    floorPlan: 'Planimetria',
    showPlan: 'Shfaq planimetrinë',
    hidePlan: 'Fshih planimetrinë',
    rooms: 'Dhomat',
    hint: 'Tërhiqni për të parë përreth',
    zoomIn: 'Zmadho',
    zoomOut: 'Zvogëlo',
    fullscreen: 'Ekran i plotë',
    exitFullscreen: 'Dil nga ekrani i plotë',
    gyro: 'Lëvizni telefonin për të parë përreth',
    loading: 'Duke ngarkuar…',
    error: 'Pamja 360° nuk u ngarkua. Kontrolloni lidhjen dhe provoni përsëri.',
    retry: 'Provo përsëri',
    disclaimer: 'Vizualizim ilustrues — mobilimi dhe materialet mund të ndryshojnë.',
    pdf: 'Planimetria PDF',
    notFound: 'Turi virtual nuk u gjet',
    seoDescription: (name: string) =>
      `Ecni në 360° nëpër çdo dhomë të banesës ${name}. Planimetri interaktive, pamje të plota të dhomave dhe kontakt për vizitë.`,
    roomNames: {
      living: 'Dhoma e ndenjes',
      kitchen_dining: 'Kuzhina & ngrënia',
      corridor: 'Korridori',
      entry: 'Hyrja',
      bathroom: 'Banjo',
      wc: 'WC',
      bedroom: 'Dhoma e gjumit',
      bedroom_1: 'Dhoma kryesore e gjumit',
      bedroom_2: 'Dhoma e gjumit 2',
      bedroom_3: 'Dhoma e gjumit 3',
      terrace: 'Terasa',
    } as Record<string, string>,
  },
  explorer: {
    name: 'Elsa Residence',
    seoTitle: 'Elsa Residence në 3D — zgjidhni banesën tuaj | Etna Group',
    seoDescription:
      'Eksploroni Elsa Residence në 3D: rrotullojeni ndërtesën, filtroni banesat sipas dhomave, sipërfaqes dhe katit, hyni brenda banesës dhe hapni turin 360°.',
    placeholderBadge: 'Model provizor',
    placeholderTitle: 'Ky është një model provizor. Modeli i vërtetë po përgatitet.',
    loadingTitle: 'Po përgatisim modelin 3D',
    loadingProgress: (pct: number) => `${pct}% e ngarkuar`,
    failedTitle: 'Modeli 3D nuk mund të shfaqet',
    noWebgl: 'Shfletuesi juaj nuk e mbështet grafikën 3D. Shihni banesat sipas bllokut:',
    loadFailed: 'Modeli nuk u ngarkua. Kontrolloni lidhjen dhe provoni përsëri, ose shihni banesat sipas bllokut:',
    retry: 'Provo përsëri',
    backToProject: 'Kthehu te projekti',
    breadcrumb: 'Navigimi',
    resetView: 'Rivendos pamjen',
    compass: 'Veriu. Klikoni për ta kthyer pamjen nga veriu',
    north: 'V',
    dayMode: 'Kalo në pamjen e ditës',
    nightMode: 'Kalo në pamjen e natës',
    loadingNight: 'Po ngarkohet pamja e natës…',
    loadingInterior: 'Po ngarkohet brendësia…',
    hintMouse: 'Tërhiqni për të rrotulluar · rrota e miut për zmadhim · klikoni një banesë',
    hintTouch: 'Një gisht rrotullon · dy gishta zmadhojnë · prekni një banesë',
    markersHint: 'Zgjidhni një dhomë për të hapur turin 360°',
    openRoom: (room: string) => `Hap turin 360° — ${room}`,
    filters: {
      title: 'Filtro banesat',
      show: 'Shfaq filtrat',
      hide: 'Fshih filtrat',
      bedrooms: 'Dhoma gjumi',
      area: 'Sipërfaqja',
      floor: 'Kati',
      block: 'Blloku',
      areaMin: 'Sipërfaqja minimale',
      areaMax: 'Sipërfaqja maksimale',
      floorMin: 'Kati i parë',
      floorMax: 'Kati i fundit',
      reset: 'Pastro filtrat',
      count: (n: number, total: number) => (n === total ? `${total} banesa` : `${n} nga ${total} banesa`),
      none: 'Asnjë banesë nuk përputhet. Provoni një gamë më të gjerë.',
      results: 'Rezultatet',
      resultsHint: 'Përdorni shigjetat lart e poshtë për të lëvizur në listë.',
    },
    bedrooms: (n: number) => (n === 1 ? '1 dhomë gjumi' : `${n} dhoma gjumi`),
    groundFloor: 'Përdhesa',
    basement: (n: number) => `Bodrumi ${n}`,
    unitLabel: 'Banesa',
    areaLabel: 'Sipërfaqja',
    layoutLabel: 'Tipi',
    blockLabel: 'Blloku',
    floorLabel: 'Kati',
    actions: {
      open360: 'Hap turin 360°',
      soon360: 'Turi 360° vjen së shpejti për këtë banesë.',
      planPdf: 'Planimetria PDF',
      contact: 'Kontakt',
      whatsapp: 'WhatsApp',
      whatsappMessage: (id: string, area: string) => `Përshëndetje, jam i/e interesuar për banesën ${id} (${area} m²) në Elsa Residence.`,
      share: 'Ndaj',
      shareTitle: (id: string) => `Banesa ${id} në Elsa Residence`,
      linkCopied: 'Lidhja u kopjua',
      balcony: 'Pamja nga ballkoni',
      backToBuilding: 'Kthehu te ndërtesa',
      backToUnit: 'Kthehu te banesa',
      close: 'Mbyll kartën',
    },
    balconyHint: 'Tërhiqni për të parë përreth',
  },
}

const en = {
  nav: {
    home: 'Home',
    projects: 'Projects',
    about: 'About Us',
    contact: 'Contact Us',
    chat: 'Chat with me',
    chatAria: 'Chat with AI assistant',
  },
  home: {
    tagline: 'Building the Future',
    projectsTitle: 'Our Projects',
    projectsSubtitle: 'A portfolio of premium residential complexes',
    location: 'Location',
    viewDetails: 'View Details',
    statusCompleted: 'Completed',
    statusConstruction: 'Under Construction',
    statusSoon: 'Coming Soon',
    flatSelectorTitle: 'Find Your Apartment',
    flatSelectorSubtitle:
      'Filter manually by city, bedrooms and size — or use our AI assistant.',
    filterCity: 'City',
    filterBedrooms: 'Bedrooms',
    filterSize: 'Area (m²)',
    filterAll: 'All',
    filterResults: 'Results',
    filterNoResults: 'No apartments match these filters. Try broadening your criteria.',
    filterSelectHint: 'Select at least one filter to see available apartments.',
    viewPlan: 'View Floor Plan',
    bedroom: (n: number) => (n === 1 ? '1 bedroom' : `${n} bedrooms`),
    orUseAi: 'Or chat with our AI assistant for personalized recommendations.',
  },
  chat: {
    promo: 'Find your ideal apartment in 30 seconds with our advanced AI assistant',
    promoAria: 'Open AI assistant to find your ideal apartment',
    assistant: 'Digital Assistant',
    greeting: `Hello! I'm Etna, Etna Group's digital consultant. Tell me the city (Prishtinë, Prizren, or Malishevë), the size in m² or how many bedrooms you need — or which project (Elsa, Tiani, Tara, Joni).`,
    placeholder: 'Type your message…',
    disclaimer:
      'Etna may make mistakes. Your chats are stored and read by Etna Group to improve our service.',
    privacyLink: 'Privacy policy',
    viewPlan: 'View Floor Plan',
    errorGeneric: 'Sorry, something went wrong. Please try again.',
    errorUnavailable:
      'Sorry, the assistant is unavailable right now. Please try again later or contact us at info@etnagroup-ks.com.',
    assistantName: 'Etna',
    chatAria: 'Etna Group chat assistant',
    closeChat: 'Close chat',
    typeMessage: 'Type your message',
    sendMessage: 'Send message',
    openChatAssistant: 'Open AI chat assistant',
    closeChatAssistant: 'Close chat assistant',
  },
  footer: {
    locations: 'Our Locations',
    tagline: 'Premium Residential Spaces',
    home: 'Home',
    about: 'About Us',
    contact: 'Contact',
    privacy: 'Privacy',
    copyright: 'All rights reserved.',
    mapElsaOffice: 'Elsa Residence & Prishtina Office',
    mapPrizrenOffice: 'Prizren Office',
    mapTara: 'Tara Residence',
    mapTiani: 'Tiani Residence',
    mapJoni: 'Joni Residence',
    showMap: 'Show map',
    mapNotice: 'The map loads from Google Maps only after you open it. Google then receives your IP address and may use cookies.',
    companyName: 'Etna Group.',
  },
  about: {
    title: 'About Us',
    hero:
      'Etna Group is a company specialized in developing premium residential complexes in Kosovo',
    projects: 'Projects',
    units: 'Units',
    residents: 'Residents',
    learnMore: 'Learn More',
    visionTitle: 'Our Vision',
    visionBody:
      'Etna Group aims to be a leader in Kosovo\'s residential development market, delivering complexes that combine modern architecture, advanced technology and premium living. We believe in building communities that improve residents\' lives and contribute to sustainable urban growth.',
    valueQualityTitle: 'Premium Quality',
    valueQualityBody:
      'The finest materials and technology for exceptional results',
    valueSustainabilityTitle: 'Sustainability',
    valueSustainabilityBody:
      'Design that respects the environment and promotes sustainable living',
    valueCommunityTitle: 'Community',
    valueCommunityBody:
      'Creating spaces that connect people and build strong communities',
  },
  contact: {
    title: 'Contact Us',
    subtitle: 'We are here to help you find your dream home',
    formIntro:
      'We are here to help. Fill out the form below and we will get back to you as soon as possible.',
    name: 'Name',
    nameFull: 'Full Name *',
    namePlaceholder: 'Enter your name',
    email: 'Email',
    phone: 'Phone',
    phoneFull: 'Phone Number *',
    project: 'Project',
    projectInterested: 'Project of Interest',
    message: 'Message',
    messageLabel: 'Message *',
    send: 'Send Message',
    sending: 'Sending…',
    success: 'Message sent successfully!',
    successDetail: '✓ Message sent successfully! We will contact you soon.',
    error: 'Failed to send. Please try again.',
    errorDetail:
      '✗ Failed to send. Please try again or contact us directly at info@etnagroup-ks.com',
    messagePlaceholder: 'Write your message here...',
    selectProject: 'Select project',
    general: 'General Inquiry',
    contactInfo: 'Contact Information',
    address: 'Address',
    officePrishtina: 'Prishtina Office:',
    officePrizren: 'Prizren Office:',
    addressPrishtina: 'Prishtina, Rr. Malush Kosova',
    addressPrizren: 'Prizren, Ortakoll Roundabout',
    workingHours: 'Working Hours',
    hoursWeekdays: 'Monday – Saturday: 09:00 – 17:00',
    hoursSunday: 'Sunday: Closed',
    followUs: 'Follow Us',
    phonePlaceholder: '+383 XX XXX XXX',
    emailPlaceholder: 'email@example.com',
    projectElsa: 'Elsa Residence',
    projectTara: 'Tara Residence',
    projectTiani: 'Tiani Residence',
    projectJoni: 'Joni Residence',
    projectEtna: 'Etna Residence',
  },
  report: {
    title: 'Report an issue',
    subtitle: 'Tell us what is broken or what we could improve on the site.',
    descriptionLabel: 'Issue description *',
    descriptionPlaceholder: 'E.g. floor plan link broken, wrong text, etc.',
    emailLabel: 'Email (optional)',
    emailPlaceholder: 'email@example.com',
    submit: 'Send report',
    sending: 'Sending…',
    success: 'Thank you! Your report was sent.',
    error: 'Failed to send. Please try again.',
    close: 'Close',
    footerLink: 'Report issue',
  },
  privacy: {
    title: 'Privacy Policy',
    lastUpdated: 'Last updated: 9 December 2026',
    sections: [
      {
        heading: 'Overview',
        body: 'This policy explains how Etna Group ("we", "us") collects and uses information when you use etnagroup-ks.com and our AI assistant "Etna". By using the assistant, you agree that your conversations may be stored and reviewed by our team.',
      },
      {
        heading: 'What we collect',
        body: 'When you use the Etna chat, we store the messages you send and the assistant\'s replies. We may also store session metadata such as date and time, approximate location (from IP address), and basic browser information. We do not require your name, email, or phone number to use the chat.',
      },
      {
        heading: 'How we use chats',
        body: 'The Etna Group team reads conversations to understand what visitors are asking — for example, what types of apartments they are looking for, questions about our projects, and how we can improve the website, our service, and the AI assistant. We do not sell chat data to third parties.',
      },
      {
        heading: 'Who has access',
        body: 'Access to chat logs is limited to authorized Etna Group staff working on website improvement, marketing, and customer service.',
      },
      {
        heading: 'Site statistics',
        body: 'We count page visits and clicks anonymously to improve the website. We use no cookies and nothing is stored on your device. We do not store IP addresses or device identifiers — only the country (provided by our hosting provider, Cloudflare) and whether you are on a phone or a computer. Cloudflare Web Analytics (cookieless) measures page speed. If you send an enquiry through the contact form, a short summary of what you viewed during that visit (for example, which apartments\' 360° tours and how many rooms) is attached to your message so our sales team can help you better.',
      },
      {
        heading: 'Maps (Google Maps)',
        body: 'The map at the bottom of the page does not load automatically. Only after you click "Show map" is it loaded from Google Maps; Google then receives your IP address and may set cookies under its own privacy policy. Without that click, nothing is sent to Google.',
      },
      {
        heading: 'Data retention',
        body: 'Chats are kept until deleted for business or legal purposes. We may delete older data periodically.',
      },
      {
        heading: 'Your rights',
        body: 'You may contact us at info@etnagroup-ks.com with questions about your data or to request information about stored conversations. We will respond within a reasonable timeframe.',
      },
      {
        heading: 'Contact',
        body: 'For any questions about this policy:\n\nEtna Group\nEmail: info@etnagroup-ks.com\nPhone: +383 46 38 38 38',
      },
    ],
  },
  status: {
    completed: 'Completed',
    'under-construction': 'Under Construction',
    planning: 'Coming Soon',
  },
  seo: {
    siteName: 'Etna Group',
    defaultTitle: 'Etna Group — Premium Apartments in Kosovo',
    defaultDescription:
      'Etna Group — premium residential complexes in Prishtina, Prizren and Malisheva. Elsa, Tiani, Tara and Joni Residence. Find your ideal apartment with our AI assistant.',
    homeTitle: 'Etna Group — Premium Apartments & Residences in Kosovo',
    homeDescription:
      'Discover Elsa, Tiani, Tara and Joni Residence — premium homes by Etna Group in Kosovo. Filter by city and square meters or use our AI assistant to find your ideal apartment.',
    aboutTitle: 'About Us — Etna Group Kosovo',
    aboutDescription:
      'Learn about Etna Group, the Kosovo construction company developing premium residential complexes in Prishtina, Prizren and Malisheva.',
    contactTitle: 'Contact — Etna Group',
    contactDescription:
      'Contact Etna Group about apartments at Elsa, Tiani, Tara and Joni Residence. Phone, email and contact form.',
    privacyTitle: 'Privacy Policy — Etna Group',
    privacyDescription:
      'How Etna Group collects and uses AI chat conversations to improve our website and assistant.',
    projectTitle: (name: string) => `${name} — Etna Group`,
    projectDescription: (name: string, city: string) =>
      `${name} in ${city} — a premium residential complex by Etna Group. View floor plans and book a visit.`,
  },
  common: {
    newBadge: 'New',
    logoAlt: 'Etna Group Logo',
    heroVideoAria: 'Etna Group hero video',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    languageAria: 'Language',
    brandName: 'Etna Group',
    areaSqm: (n: number) => `${n} m²`,
  },
  project: {
    notFound: 'Project not found',
    backToHome: 'Back to Home',
    location: 'Location',
    status: 'Status',
    statusInPlanning: 'In Planning',
    buildings: 'Buildings',
    buildingSingular: 'Building',
    buildingPlural: (n: number) => `${n} Buildings`,
    features: 'Features',
    mapSelectFloor: 'Choose Your Floor',
    mapSelectApartment: 'Choose Your Apartment',
    mapSelectBlock: 'Choose Your Block',
    mapHintFloor: 'Click on a floor to see apartment types',
    mapHintApartment: 'Click to see apartment types',
    mapHintBlock: 'Click on a block to see apartment types',
    sectionUnderConstruction: 'Under Construction',
    sectionUnderConstructionBody:
      'The apartment selection section is under development and will be available soon.',
    moreInfoPrefix: 'For more information, please',
    contactUsLink: 'contact us',
  },
  residence: {
    backToElsa: 'Back to Elsa Residence',
    backToTiani: 'Back to Tiani Residence',
    backToTara: 'Back to Tara Residence',
    backToJoni: 'Back to Joni Residence',
    blockTitle: (residence: string, block: string) => {
      const name = residence === 'tiani' ? 'Tiani Residence' : 'Elsa Residence'
      return `${name} — Block ${block}`
    },
    blockSubtitle: (block: string) => `Apartment types in Block ${block}`,
    joniFloorTitle: (floor: number) => `Joni Residence — Floor ${floor}`,
    joniFloorSubtitle: (floor: number) => `Apartment types on Floor ${floor}`,
    taraTitle: 'Tara Residence',
    taraSubtitle: 'Apartment types at Tara Residence',
    blockEComingSoon: 'Floor plans with m² for Block E will be added soon.',
    elsaResidenceAlt: 'Elsa Residence',
    tianiResidenceAlt: 'Tiani Residence',
    taraResidenceAlt: 'Tara Residence',
    joniResidenceAlt: 'Joni Residence',
  },
  group: {
    block: (letter: string) => `Block ${letter}`,
    floor: (n: number) => `Floor ${n}`,
  },
  cities: {
    prishtina: 'Prishtina',
    prizren: 'Prizren',
    malisheva: 'Malisheva',
  },
  qr: {
    website: 'Website',
    phone: 'Phone',
    officePrishtina: 'Prishtina Office',
    officePrizren: 'Prizren Office',
    openMaps: 'Open in Google Maps',
    facebook: 'Facebook',
    instagram: 'Instagram',
    tiktok: 'TikTok',
    tagline: 'Follow us everywhere',
  },
  error: {
    title: 'Oops! Something went wrong',
    message: "We're sorry for the inconvenience. Please try refreshing the page.",
    refresh: 'Refresh Page',
  },
  whatsapp: {
    prefilledMessage: 'Hello, I am interested in an apartment.',
    ariaLabel: 'Contact us on WhatsApp',
  },
  tour: {
    cta: '360° virtual tour',
    badge: '360°',
    sectionTitle: 'Step inside the apartments',
    sectionSubtitle: (group: string) =>
      `A 360° virtual tour of every room in the ${group} apartments. Pick an apartment and move from room to room.`,
    roomsIn360: (n: number) => `${n} rooms in 360°`,
    title: (name: string) => `360° virtual tour — ${name}`,
    back: 'Back',
    floorPlan: 'Floor plan',
    showPlan: 'Show floor plan',
    hidePlan: 'Hide floor plan',
    rooms: 'Rooms',
    hint: 'Drag to look around',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    gyro: 'Move your phone to look around',
    loading: 'Loading…',
    error: 'The 360° view could not be loaded. Check your connection and try again.',
    retry: 'Try again',
    disclaimer: 'Illustrative visualization — furniture and finishes may differ.',
    pdf: 'Floor plan PDF',
    notFound: 'Virtual tour not found',
    seoDescription: (name: string) =>
      `Walk through every room of the ${name} apartment in 360°. Interactive floor plan, full room views and contact for a visit.`,
    roomNames: {
      living: 'Living room',
      kitchen_dining: 'Kitchen & dining',
      corridor: 'Hallway',
      entry: 'Entrance',
      bathroom: 'Bathroom',
      wc: 'WC',
      bedroom: 'Bedroom',
      bedroom_1: 'Master bedroom',
      bedroom_2: 'Bedroom 2',
      bedroom_3: 'Bedroom 3',
      terrace: 'Terrace',
    } as Record<string, string>,
  },
  explorer: {
    name: 'Elsa Residence',
    seoTitle: 'Elsa Residence in 3D — choose your apartment | Etna Group',
    seoDescription:
      'Explore Elsa Residence in 3D: orbit the building, filter apartments by bedrooms, area and floor, step inside an apartment and open its 360° tour.',
    placeholderBadge: 'Placeholder model',
    placeholderTitle: 'This is a placeholder model. The real model is being prepared.',
    loadingTitle: 'Preparing the 3D model',
    loadingProgress: (pct: number) => `${pct}% loaded`,
    failedTitle: 'The 3D model cannot be shown',
    noWebgl: 'Your browser does not support 3D graphics. Browse the apartments by block instead:',
    loadFailed: 'The model did not load. Check your connection and try again, or browse the apartments by block:',
    retry: 'Try again',
    backToProject: 'Back to the project',
    breadcrumb: 'Navigation',
    resetView: 'Reset view',
    compass: 'North. Click to turn the view to face north',
    north: 'N',
    dayMode: 'Switch to the day view',
    nightMode: 'Switch to the night view',
    loadingNight: 'Loading the night view…',
    loadingInterior: 'Loading the interior…',
    hintMouse: 'Drag to orbit · scroll to zoom · click an apartment',
    hintTouch: 'One finger orbits · two fingers zoom · tap an apartment',
    markersHint: 'Pick a room to open the 360° tour',
    openRoom: (room: string) => `Open 360° tour — ${room}`,
    filters: {
      title: 'Filter apartments',
      show: 'Show filters',
      hide: 'Hide filters',
      bedrooms: 'Bedrooms',
      area: 'Area',
      floor: 'Floor',
      block: 'Block',
      areaMin: 'Minimum area',
      areaMax: 'Maximum area',
      floorMin: 'Lowest floor',
      floorMax: 'Highest floor',
      reset: 'Clear filters',
      count: (n: number, total: number) => (n === total ? `${total} apartments` : `${n} of ${total} apartments`),
      none: 'No apartment matches. Try a wider range.',
      results: 'Results',
      resultsHint: 'Use the up and down arrow keys to move through the list.',
    },
    bedrooms: (n: number) => (n === 1 ? '1 bedroom' : `${n} bedrooms`),
    groundFloor: 'Ground floor',
    basement: (n: number) => `Basement ${n}`,
    unitLabel: 'Apartment',
    areaLabel: 'Area',
    layoutLabel: 'Layout',
    blockLabel: 'Block',
    floorLabel: 'Floor',
    actions: {
      open360: 'Open 360° tour',
      soon360: '360° tour coming soon for this apartment.',
      planPdf: 'Floor plan PDF',
      contact: 'Contact',
      whatsapp: 'WhatsApp',
      whatsappMessage: (id: string, area: string) => `Hello, I am interested in apartment ${id} (${area} m²) at Elsa Residence.`,
      share: 'Share',
      shareTitle: (id: string) => `Apartment ${id} at Elsa Residence`,
      linkCopied: 'Link copied',
      balcony: 'Balcony view',
      backToBuilding: 'Back to the building',
      backToUnit: 'Back to the apartment',
      close: 'Close card',
    },
    balconyHint: 'Drag to look around',
  },
}

const de = {
  nav: {
    home: 'Startseite',
    projects: 'Projekte',
    about: 'Über uns',
    contact: 'Kontakt',
    chat: 'Mit mir chatten',
    chatAria: 'Mit dem KI-Assistenten chatten',
  },
  home: {
    tagline: 'Wir gestalten die Zukunft',
    projectsTitle: 'Unsere Projekte',
    projectsSubtitle: 'Ein Portfolio erstklassiger Wohnanlagen',
    location: 'Standort',
    viewDetails: 'Details ansehen',
    statusCompleted: 'Fertiggestellt',
    statusConstruction: 'Im Bau',
    statusSoon: 'Demnächst',
    flatSelectorTitle: 'Finden Sie Ihre Wohnung',
    flatSelectorSubtitle:
      'Manuell nach Stadt, Zimmern und Größe filtern — oder nutzen Sie unseren KI-Assistenten.',
    filterCity: 'Stadt',
    filterBedrooms: 'Schlafzimmer',
    filterSize: 'Fläche (m²)',
    filterAll: 'Alle',
    filterResults: 'Ergebnisse',
    filterNoResults:
      'Keine Wohnungen entsprechen diesen Filtern. Versuchen Sie, Ihre Kriterien zu erweitern.',
    filterSelectHint:
      'Wählen Sie mindestens einen Filter, um verfügbare Wohnungen anzuzeigen.',
    viewPlan: 'Grundriss ansehen',
    bedroom: (n: number) => (n === 1 ? '1 Schlafzimmer' : `${n} Schlafzimmer`),
    orUseAi:
      'Oder chatten Sie mit unserem KI-Assistenten für personalisierte Empfehlungen.',
  },
  chat: {
    promo:
      'Finden Sie Ihre Traumwohnung in 30 Sekunden mit unserem fortschrittlichen KI-Assistenten',
    promoAria: 'KI-Assistenten öffnen, um die ideale Wohnung zu finden',
    assistant: 'Digitaler Assistent',
    greeting: `Hallo! Ich bin Etna, die digitale Beraterin von Etna Group. Nennen Sie mir die Stadt (Prishtinë, Prizren oder Malishevë), die Größe in m² oder die Anzahl der Schlafzimmer — oder das Projekt (Elsa, Tiani, Tara, Joni).`,
    placeholder: 'Nachricht eingeben…',
    disclaimer:
      'Etna kann Fehler machen. Ihre Chats werden gespeichert und von Etna Group gelesen, um unseren Service zu verbessern.',
    privacyLink: 'Datenschutzerklärung',
    viewPlan: 'Grundriss ansehen',
    errorGeneric: 'Entschuldigung, etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.',
    errorUnavailable:
      'Entschuldigung, der Assistent ist derzeit nicht verfügbar. Bitte versuchen Sie es später erneut oder kontaktieren Sie uns unter info@etnagroup-ks.com.',
    assistantName: 'Etna',
    chatAria: 'Etna Group Chat-Assistent',
    closeChat: 'Chat schließen',
    typeMessage: 'Nachricht eingeben',
    sendMessage: 'Nachricht senden',
    openChatAssistant: 'KI-Chat-Assistenten öffnen',
    closeChatAssistant: 'KI-Chat-Assistenten schließen',
  },
  footer: {
    locations: 'Unsere Standorte',
    tagline: 'Premium-Wohnräume',
    home: 'Startseite',
    about: 'Über uns',
    contact: 'Kontakt',
    privacy: 'Datenschutz',
    copyright: 'Alle Rechte vorbehalten.',
    mapElsaOffice: 'Elsa Residence & Büro Prishtina',
    mapPrizrenOffice: 'Büro Prizren',
    mapTara: 'Tara Residence',
    mapTiani: 'Tiani Residence',
    mapJoni: 'Joni Residence',
    showMap: 'Karte anzeigen',
    mapNotice: 'Die Karte wird erst nach dem Öffnen von Google Maps geladen. Google erhält dann Ihre IP-Adresse und kann Cookies verwenden.',
    companyName: 'Etna Group.',
  },
  about: {
    title: 'Über uns',
    hero:
      'Etna Group ist ein Unternehmen, das sich auf die Entwicklung erstklassiger Wohnanlagen im Kosovo spezialisiert hat',
    projects: 'Projekte',
    units: 'Einheiten',
    residents: 'Bewohner',
    learnMore: 'Mehr erfahren',
    visionTitle: 'Unsere Vision',
    visionBody:
      'Etna Group strebt danach, im kosovarischen Wohnungsmarkt führend zu sein und Anlagen anzubieten, die moderne Architektur, fortschrittliche Technologie und Premium-Wohnen vereinen. Wir glauben an den Aufbau von Gemeinschaften, die das Leben unserer Bewohner verbessern und zur nachhaltigen Stadtentwicklung beitragen.',
    valueQualityTitle: 'Premium-Qualität',
    valueQualityBody:
      'Beste Materialien und Technologie für außergewöhnliche Ergebnisse',
    valueSustainabilityTitle: 'Nachhaltigkeit',
    valueSustainabilityBody:
      'Design, das die Umwelt respektiert und nachhaltiges Wohnen fördert',
    valueCommunityTitle: 'Gemeinschaft',
    valueCommunityBody:
      'Schaffung von Räumen, die Menschen verbinden und starke Gemeinschaften aufbauen',
  },
  contact: {
    title: 'Kontakt',
    subtitle: 'Wir helfen Ihnen, Ihr Traumhaus zu finden',
    formIntro:
      'Wir sind für Sie da. Füllen Sie das Formular unten aus und wir melden uns so schnell wie möglich bei Ihnen.',
    name: 'Name',
    nameFull: 'Vollständiger Name *',
    namePlaceholder: 'Ihren Namen eingeben',
    email: 'E-Mail',
    phone: 'Telefon',
    phoneFull: 'Telefonnummer *',
    project: 'Projekt',
    projectInterested: 'Interessiertes Projekt',
    message: 'Nachricht',
    messageLabel: 'Nachricht *',
    send: 'Nachricht senden',
    sending: 'Wird gesendet…',
    success: 'Nachricht erfolgreich gesendet!',
    successDetail: '✓ Nachricht erfolgreich gesendet! Wir melden uns in Kürze bei Ihnen.',
    error: 'Senden fehlgeschlagen. Bitte versuchen Sie es erneut.',
    errorDetail:
      '✗ Senden fehlgeschlagen. Bitte versuchen Sie es erneut oder kontaktieren Sie uns direkt unter info@etnagroup-ks.com',
    messagePlaceholder: 'Schreiben Sie hier Ihre Nachricht...',
    selectProject: 'Projekt auswählen',
    general: 'Allgemeine Anfrage',
    contactInfo: 'Kontaktinformationen',
    address: 'Adresse',
    officePrishtina: 'Büro Prishtina:',
    officePrizren: 'Büro Prizren:',
    addressPrishtina: 'Prishtina, Rr. Malush Kosova',
    addressPrizren: 'Prizren, Ortakoll-Kreisverkehr',
    workingHours: 'Öffnungszeiten',
    hoursWeekdays: 'Montag – Samstag: 09:00 – 17:00',
    hoursSunday: 'Sonntag: Geschlossen',
    followUs: 'Folgen Sie uns',
    phonePlaceholder: '+383 XX XXX XXX',
    emailPlaceholder: 'email@beispiel.de',
    projectElsa: 'Elsa Residence',
    projectTara: 'Tara Residence',
    projectTiani: 'Tiani Residence',
    projectJoni: 'Joni Residence',
    projectEtna: 'Etna Residence',
  },
  report: {
    title: 'Problem melden',
    subtitle:
      'Teilen Sie uns mit, was nicht funktioniert oder was wir auf der Website verbessern könnten.',
    descriptionLabel: 'Problembeschreibung *',
    descriptionPlaceholder: 'Z. B. Grundriss-Link funktioniert nicht, falscher Text usw.',
    emailLabel: 'E-Mail (optional)',
    emailPlaceholder: 'email@beispiel.de',
    submit: 'Bericht senden',
    sending: 'Wird gesendet…',
    success: 'Vielen Dank! Ihr Bericht wurde gesendet.',
    error: 'Senden fehlgeschlagen. Bitte versuchen Sie es erneut.',
    close: 'Schließen',
    footerLink: 'Problem melden',
  },
  privacy: {
    title: 'Datenschutzerklärung',
    lastUpdated: 'Zuletzt aktualisiert: 9. Dezember 2026',
    sections: [
      {
        heading: 'Überblick',
        body: 'Diese Richtlinie erklärt, wie Etna Group („wir“, „uns“) Informationen sammelt und verwendet, wenn Sie etnagroup-ks.com und unseren KI-Assistenten „Etna“ nutzen. Durch die Nutzung des Assistenten stimmen Sie zu, dass Ihre Unterhaltungen gespeichert und von unserem Team gelesen werden können.',
      },
      {
        heading: 'Was wir erfassen',
        body: 'Wenn Sie den Etna-Chat nutzen, speichern wir die von Ihnen gesendeten Nachrichten und die Antworten des Assistenten. Wir können auch Sitzungsmetadaten wie Datum und Uhrzeit, ungefähren Standort (aus der IP-Adresse) und grundlegende Browserinformationen speichern. Für die Chat-Nutzung sind Name, E-Mail oder Telefonnummer nicht erforderlich.',
      },
      {
        heading: 'Wie wir Chats verwenden',
        body: 'Das Etna Group-Team liest Unterhaltungen, um zu verstehen, was Besucher fragen — z. B. welche Wohnungstypen sie suchen, Fragen zu unseren Projekten und wie wir Website, Service und KI-Assistent verbessern können. Wir verkaufen Chat-Daten nicht an Dritte.',
      },
      {
        heading: 'Wer Zugriff hat',
        body: 'Der Zugriff auf Chat-Protokolle ist auf autorisierte Mitarbeiter von Etna Group beschränkt, die an Website-Verbesserung, Marketing und Kundenservice arbeiten.',
      },
      {
        heading: 'Website-Statistik',
        body: 'Wir zählen Seitenaufrufe und Klicks anonym, um die Website zu verbessern. Wir verwenden keine Cookies, und auf Ihrem Gerät wird nichts gespeichert. IP-Adressen und Gerätekennungen werden nicht gespeichert — nur das Land (von unserem Hosting-Anbieter Cloudflare) und ob Sie ein Smartphone oder einen Computer nutzen. Cloudflare Web Analytics (ohne Cookies) misst die Seitengeschwindigkeit. Wenn Sie über das Kontaktformular eine Anfrage senden, wird Ihrer Nachricht eine kurze Zusammenfassung dessen angehängt, was Sie bei diesem Besuch angesehen haben (z. B. die 360°-Touren welcher Wohnungen und wie viele Räume), damit unser Vertriebsteam Ihnen besser helfen kann.',
      },
      {
        heading: 'Karten (Google Maps)',
        body: 'Die Karte unten auf der Seite wird nicht automatisch geladen. Erst wenn Sie auf „Karte anzeigen“ klicken, wird sie von Google Maps geladen; Google erhält dann Ihre IP-Adresse und kann gemäß seiner eigenen Datenschutzerklärung Cookies setzen. Ohne diesen Klick wird nichts an Google übertragen.',
      },
      {
        heading: 'Datenspeicherung',
        body: 'Chats werden aufbewahrt, bis sie aus geschäftlichen oder rechtlichen Gründen gelöscht werden. Wir können ältere Daten regelmäßig löschen.',
      },
      {
        heading: 'Ihre Rechte',
        body: 'Sie können uns unter info@etnagroup-ks.com Fragen zu Ihren Daten stellen oder Informationen über gespeicherte Unterhaltungen anfordern. Wir antworten innerhalb einer angemessenen Frist.',
      },
      {
        heading: 'Kontakt',
        body: 'Bei Fragen zu dieser Richtlinie:\n\nEtna Group\nE-Mail: info@etnagroup-ks.com\nTelefon: +383 46 38 38 38',
      },
    ],
  },
  status: {
    completed: 'Fertiggestellt',
    'under-construction': 'Im Bau',
    planning: 'Demnächst',
  },
  seo: {
    siteName: 'Etna Group',
    defaultTitle: 'Etna Group — Premium-Wohnungen im Kosovo',
    defaultDescription:
      'Etna Group — erstklassige Wohnanlagen in Prishtina, Prizren und Malisheva. Elsa, Tiani, Tara und Joni Residence. Finden Sie Ihre ideale Wohnung mit unserem KI-Assistenten.',
    homeTitle: 'Etna Group — Premium-Wohnungen & Residenzen im Kosovo',
    homeDescription:
      'Entdecken Sie Elsa, Tiani, Tara und Joni Residence — Premium-Wohnungen von Etna Group im Kosovo. Filtern Sie nach Stadt und Quadratmetern oder nutzen Sie unseren KI-Assistenten.',
    aboutTitle: 'Über uns — Etna Group Kosovo',
    aboutDescription:
      'Erfahren Sie mehr über Etna Group, das kosovarische Bauunternehmen, das erstklassige Wohnanlagen in Prishtina, Prizren und Malisheva entwickelt.',
    contactTitle: 'Kontakt — Etna Group',
    contactDescription:
      'Kontaktieren Sie Etna Group zu Wohnungen in Elsa, Tiani, Tara und Joni Residence. Telefon, E-Mail und Kontaktformular.',
    privacyTitle: 'Datenschutzerklärung — Etna Group',
    privacyDescription:
      'Wie Etna Group KI-Chat-Unterhaltungen erfasst und nutzt, um Website und Assistenten zu verbessern.',
    projectTitle: (name: string) => `${name} — Etna Group`,
    projectDescription: (name: string, city: string) =>
      `${name} in ${city} — eine erstklassige Wohnanlage von Etna Group. Grundrisse ansehen und Besichtigung vereinbaren.`,
  },
  common: {
    newBadge: 'Neu',
    logoAlt: 'Etna Group Logo',
    heroVideoAria: 'Etna Group Hero-Video',
    openMenu: 'Menü öffnen',
    closeMenu: 'Menü schließen',
    languageAria: 'Sprache',
    brandName: 'Etna Group',
    areaSqm: (n: number) => `${n} m²`,
  },
  project: {
    notFound: 'Projekt nicht gefunden',
    backToHome: 'Zurück zur Startseite',
    location: 'Standort',
    status: 'Status',
    statusInPlanning: 'In Planung',
    buildings: 'Gebäude',
    buildingSingular: 'Gebäude',
    buildingPlural: (n: number) => `${n} Gebäude`,
    features: 'Ausstattung',
    mapSelectFloor: 'Wählen Sie Ihre Etage',
    mapSelectApartment: 'Wählen Sie Ihre Wohnung',
    mapSelectBlock: 'Wählen Sie Ihren Block',
    mapHintFloor: 'Klicken Sie auf eine Etage, um Wohnungstypen zu sehen',
    mapHintApartment: 'Klicken Sie, um Wohnungstypen zu sehen',
    mapHintBlock: 'Klicken Sie auf einen Block, um Wohnungstypen zu sehen',
    sectionUnderConstruction: 'Im Bau',
    sectionUnderConstructionBody:
      'Der Bereich zur Wohnungsauswahl befindet sich in Entwicklung und wird bald verfügbar sein.',
    moreInfoPrefix: 'Für weitere Informationen bitte',
    contactUsLink: 'kontaktieren Sie uns',
  },
  residence: {
    backToElsa: 'Zurück zu Elsa Residence',
    backToTiani: 'Zurück zu Tiani Residence',
    backToTara: 'Zurück zu Tara Residence',
    backToJoni: 'Zurück zu Joni Residence',
    blockTitle: (residence: string, block: string) => {
      const name = residence === 'tiani' ? 'Tiani Residence' : 'Elsa Residence'
      return `${name} — Block ${block}`
    },
    blockSubtitle: (block: string) => `Wohnungstypen in Block ${block}`,
    joniFloorTitle: (floor: number) => `Joni Residence — Etage ${floor}`,
    joniFloorSubtitle: (floor: number) => `Wohnungstypen auf Etage ${floor}`,
    taraTitle: 'Tara Residence',
    taraSubtitle: 'Wohnungstypen in Tara Residence',
    blockEComingSoon: 'Grundrisse mit m² für Block E werden bald hinzugefügt.',
    elsaResidenceAlt: 'Elsa Residence',
    tianiResidenceAlt: 'Tiani Residence',
    taraResidenceAlt: 'Tara Residence',
    joniResidenceAlt: 'Joni Residence',
  },
  group: {
    block: (letter: string) => `Block ${letter}`,
    floor: (n: number) => `Etage ${n}`,
  },
  cities: {
    prishtina: 'Prishtina',
    prizren: 'Prizren',
    malisheva: 'Malisheva',
  },
  qr: {
    website: 'Webseite',
    phone: 'Telefon',
    officePrishtina: 'Büro Prishtina',
    officePrizren: 'Büro Prizren',
    openMaps: 'In Google Maps öffnen',
    facebook: 'Facebook',
    instagram: 'Instagram',
    tiktok: 'TikTok',
    tagline: 'Folgen Sie uns überall',
  },
  error: {
    title: 'Ups! Etwas ist schiefgelaufen',
    message: 'Entschuldigung für die Unannehmlichkeiten. Bitte laden Sie die Seite neu.',
    refresh: 'Seite neu laden',
  },
  whatsapp: {
    prefilledMessage: 'Hallo, ich interessiere mich für eine Wohnung.',
    ariaLabel: 'Kontaktieren Sie uns auf WhatsApp',
  },
  tour: {
    cta: '360°-Rundgang',
    badge: '360°',
    sectionTitle: 'Treten Sie ein',
    sectionSubtitle: (group: string) =>
      `Ein virtueller 360°-Rundgang durch jeden Raum der Wohnungen in ${group}. Wählen Sie eine Wohnung und gehen Sie von Raum zu Raum.`,
    roomsIn360: (n: number) => `${n} Räume in 360°`,
    title: (name: string) => `360°-Rundgang — ${name}`,
    back: 'Zurück',
    floorPlan: 'Grundriss',
    showPlan: 'Grundriss anzeigen',
    hidePlan: 'Grundriss ausblenden',
    rooms: 'Räume',
    hint: 'Ziehen, um sich umzusehen',
    zoomIn: 'Vergrößern',
    zoomOut: 'Verkleinern',
    fullscreen: 'Vollbild',
    exitFullscreen: 'Vollbild beenden',
    gyro: 'Handy bewegen, um sich umzusehen',
    loading: 'Wird geladen…',
    error: 'Die 360°-Ansicht konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
    retry: 'Erneut versuchen',
    disclaimer: 'Illustrative Visualisierung — Möblierung und Ausstattung können abweichen.',
    pdf: 'Grundriss als PDF',
    notFound: 'Rundgang nicht gefunden',
    seoDescription: (name: string) =>
      `Gehen Sie in 360° durch jeden Raum der Wohnung ${name}. Interaktiver Grundriss, vollständige Raumansichten und Kontakt für eine Besichtigung.`,
    roomNames: {
      living: 'Wohnzimmer',
      kitchen_dining: 'Küche & Essbereich',
      corridor: 'Flur',
      entry: 'Eingang',
      bathroom: 'Badezimmer',
      wc: 'WC',
      bedroom: 'Schlafzimmer',
      bedroom_1: 'Hauptschlafzimmer',
      bedroom_2: 'Schlafzimmer 2',
      bedroom_3: 'Schlafzimmer 3',
      terrace: 'Terrasse',
    } as Record<string, string>,
  },
  explorer: {
    name: 'Elsa Residence',
    seoTitle: 'Elsa Residence in 3D — Wohnung auswählen | Etna Group',
    seoDescription:
      'Entdecken Sie die Elsa Residence in 3D: Gebäude drehen, Wohnungen nach Zimmern, Fläche und Etage filtern, in die Wohnung eintreten und den 360°-Rundgang öffnen.',
    placeholderBadge: 'Platzhaltermodell',
    placeholderTitle: 'Dies ist ein Platzhaltermodell. Das echte Modell wird gerade vorbereitet.',
    loadingTitle: 'Das 3D-Modell wird vorbereitet',
    loadingProgress: (pct: number) => `${pct} % geladen`,
    failedTitle: 'Das 3D-Modell kann nicht angezeigt werden',
    noWebgl: 'Ihr Browser unterstützt keine 3D-Grafik. Sehen Sie sich die Wohnungen stattdessen nach Block an:',
    loadFailed: 'Das Modell konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut, oder sehen Sie sich die Wohnungen nach Block an:',
    retry: 'Erneut versuchen',
    backToProject: 'Zurück zum Projekt',
    breadcrumb: 'Navigation',
    resetView: 'Ansicht zurücksetzen',
    compass: 'Norden. Klicken, um die Ansicht nach Norden auszurichten',
    north: 'N',
    dayMode: 'Zur Tagansicht wechseln',
    nightMode: 'Zur Nachtansicht wechseln',
    loadingNight: 'Nachtansicht wird geladen …',
    loadingInterior: 'Innenraum wird geladen …',
    hintMouse: 'Ziehen zum Drehen · Mausrad zum Zoomen · Wohnung anklicken',
    hintTouch: 'Ein Finger dreht · zwei Finger zoomen · Wohnung antippen',
    markersHint: 'Raum wählen, um den 360°-Rundgang zu öffnen',
    openRoom: (room: string) => `360°-Rundgang öffnen — ${room}`,
    filters: {
      title: 'Wohnungen filtern',
      show: 'Filter anzeigen',
      hide: 'Filter ausblenden',
      bedrooms: 'Schlafzimmer',
      area: 'Fläche',
      floor: 'Etage',
      block: 'Block',
      areaMin: 'Mindestfläche',
      areaMax: 'Höchstfläche',
      floorMin: 'Unterste Etage',
      floorMax: 'Oberste Etage',
      reset: 'Filter zurücksetzen',
      count: (n: number, total: number) => (n === total ? `${total} Wohnungen` : `${n} von ${total} Wohnungen`),
      none: 'Keine Wohnung passt. Versuchen Sie einen größeren Bereich.',
      results: 'Ergebnisse',
      resultsHint: 'Mit den Pfeiltasten nach oben und unten durch die Liste gehen.',
    },
    bedrooms: (n: number) => (n === 1 ? '1 Schlafzimmer' : `${n} Schlafzimmer`),
    groundFloor: 'Erdgeschoss',
    basement: (n: number) => `Untergeschoss ${n}`,
    unitLabel: 'Wohnung',
    areaLabel: 'Fläche',
    layoutLabel: 'Typ',
    blockLabel: 'Block',
    floorLabel: 'Etage',
    actions: {
      open360: '360°-Rundgang öffnen',
      soon360: 'Der 360°-Rundgang für diese Wohnung folgt in Kürze.',
      planPdf: 'Grundriss als PDF',
      contact: 'Kontakt',
      whatsapp: 'WhatsApp',
      whatsappMessage: (id: string, area: string) => `Guten Tag, ich interessiere mich für Wohnung ${id} (${area} m²) in der Elsa Residence.`,
      share: 'Teilen',
      shareTitle: (id: string) => `Wohnung ${id} in der Elsa Residence`,
      linkCopied: 'Link kopiert',
      balcony: 'Blick vom Balkon',
      backToBuilding: 'Zurück zum Gebäude',
      backToUnit: 'Zurück zur Wohnung',
      close: 'Karte schließen',
    },
    balconyHint: 'Ziehen, um sich umzusehen',
  },
}

export type TranslationTree = {
  nav: {
    home: string
    projects: string
    about: string
    contact: string
    chat: string
    chatAria: string
  }
  home: {
    tagline: string
    projectsTitle: string
    projectsSubtitle: string
    location: string
    viewDetails: string
    statusCompleted: string
    statusConstruction: string
    statusSoon: string
    flatSelectorTitle: string
    flatSelectorSubtitle: string
    filterCity: string
    filterBedrooms: string
    filterSize: string
    filterAll: string
    filterResults: string
    filterNoResults: string
    filterSelectHint: string
    viewPlan: string
    bedroom: (n: number) => string
    orUseAi: string
  }
  chat: {
    promo: string
    promoAria: string
    assistant: string
    greeting: string
    placeholder: string
    disclaimer: string
    privacyLink: string
    viewPlan: string
    errorGeneric: string
    errorUnavailable: string
    assistantName: string
    chatAria: string
    closeChat: string
    typeMessage: string
    sendMessage: string
    openChatAssistant: string
    closeChatAssistant: string
  }
  footer: {
    locations: string
    tagline: string
    home: string
    about: string
    contact: string
    privacy: string
    copyright: string
    mapElsaOffice: string
    mapPrizrenOffice: string
    mapTara: string
    mapTiani: string
    mapJoni: string
    showMap: string
    mapNotice: string
    companyName: string
  }
  about: {
    title: string
    hero: string
    projects: string
    units: string
    residents: string
    learnMore: string
    visionTitle: string
    visionBody: string
    valueQualityTitle: string
    valueQualityBody: string
    valueSustainabilityTitle: string
    valueSustainabilityBody: string
    valueCommunityTitle: string
    valueCommunityBody: string
  }
  contact: {
    title: string
    subtitle: string
    formIntro: string
    name: string
    nameFull: string
    namePlaceholder: string
    email: string
    phone: string
    phoneFull: string
    project: string
    projectInterested: string
    message: string
    messageLabel: string
    messagePlaceholder: string
    send: string
    sending: string
    success: string
    successDetail: string
    error: string
    errorDetail: string
    selectProject: string
    general: string
    contactInfo: string
    address: string
    officePrishtina: string
    officePrizren: string
    addressPrishtina: string
    addressPrizren: string
    workingHours: string
    hoursWeekdays: string
    hoursSunday: string
    followUs: string
    phonePlaceholder: string
    emailPlaceholder: string
    projectElsa: string
    projectTara: string
    projectTiani: string
    projectJoni: string
    projectEtna: string
  }
  report: {
    title: string
    subtitle: string
    descriptionLabel: string
    descriptionPlaceholder: string
    emailLabel: string
    emailPlaceholder: string
    submit: string
    sending: string
    success: string
    error: string
    close: string
    footerLink: string
  }
  privacy: {
    title: string
    lastUpdated: string
    sections: { heading: string; body: string }[]
  }
  status: {
    completed: string
    'under-construction': string
    planning: string
  }
  seo: {
    siteName: string
    defaultTitle: string
    defaultDescription: string
    homeTitle: string
    homeDescription: string
    aboutTitle: string
    aboutDescription: string
    contactTitle: string
    contactDescription: string
    privacyTitle: string
    privacyDescription: string
    projectTitle: (name: string) => string
    projectDescription: (name: string, city: string) => string
  }
  common: {
    newBadge: string
    logoAlt: string
    heroVideoAria: string
    openMenu: string
    closeMenu: string
    languageAria: string
    brandName: string
    areaSqm: (n: number) => string
  }
  project: {
    notFound: string
    backToHome: string
    location: string
    status: string
    statusInPlanning: string
    buildings: string
    buildingSingular: string
    buildingPlural: (n: number) => string
    features: string
    mapSelectFloor: string
    mapSelectApartment: string
    mapSelectBlock: string
    mapHintFloor: string
    mapHintApartment: string
    mapHintBlock: string
    sectionUnderConstruction: string
    sectionUnderConstructionBody: string
    moreInfoPrefix: string
    contactUsLink: string
  }
  residence: {
    backToElsa: string
    backToTiani: string
    backToTara: string
    backToJoni: string
    blockTitle: (residence: string, block: string) => string
    blockSubtitle: (block: string) => string
    joniFloorTitle: (floor: number) => string
    joniFloorSubtitle: (floor: number) => string
    taraTitle: string
    taraSubtitle: string
    blockEComingSoon: string
    elsaResidenceAlt: string
    tianiResidenceAlt: string
    taraResidenceAlt: string
    joniResidenceAlt: string
  }
  group: {
    block: (letter: string) => string
    floor: (n: number) => string
  }
  cities: {
    prishtina: string
    prizren: string
    malisheva: string
  }
  qr: {
    website: string
    phone: string
    officePrishtina: string
    officePrizren: string
    openMaps: string
    facebook: string
    instagram: string
    tiktok: string
    tagline: string
  }
  error: {
    title: string
    message: string
    refresh: string
  }
  whatsapp: {
    prefilledMessage: string
    ariaLabel: string
  }
  tour: {
    cta: string
    badge: string
    sectionTitle: string
    sectionSubtitle: (group: string) => string
    roomsIn360: (n: number) => string
    title: (name: string) => string
    back: string
    floorPlan: string
    showPlan: string
    hidePlan: string
    rooms: string
    hint: string
    zoomIn: string
    zoomOut: string
    fullscreen: string
    exitFullscreen: string
    gyro: string
    loading: string
    error: string
    retry: string
    disclaimer: string
    pdf: string
    notFound: string
    seoDescription: (name: string) => string
    roomNames: Record<string, string>
  }
  explorer: {
    name: string
    seoTitle: string
    seoDescription: string
    placeholderBadge: string
    placeholderTitle: string
    loadingTitle: string
    loadingProgress: (pct: number) => string
    failedTitle: string
    noWebgl: string
    loadFailed: string
    retry: string
    backToProject: string
    breadcrumb: string
    resetView: string
    compass: string
    north: string
    dayMode: string
    nightMode: string
    loadingNight: string
    loadingInterior: string
    hintMouse: string
    hintTouch: string
    markersHint: string
    openRoom: (room: string) => string
    filters: {
      title: string
      show: string
      hide: string
      bedrooms: string
      area: string
      floor: string
      block: string
      areaMin: string
      areaMax: string
      floorMin: string
      floorMax: string
      reset: string
      count: (n: number, total: number) => string
      none: string
      results: string
      resultsHint: string
    }
    bedrooms: (n: number) => string
    groundFloor: string
    basement: (n: number) => string
    unitLabel: string
    areaLabel: string
    layoutLabel: string
    blockLabel: string
    floorLabel: string
    actions: {
      open360: string
      soon360: string
      planPdf: string
      contact: string
      whatsapp: string
      whatsappMessage: (id: string, area: string) => string
      share: string
      shareTitle: (id: string) => string
      linkCopied: string
      balcony: string
      backToBuilding: string
      backToUnit: string
      close: string
    }
    balconyHint: string
  }
}

export const translations: Record<Locale, TranslationTree> = { sq, en, de }
