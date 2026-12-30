export interface StudyHall {
  id: string;
  code: string;
  name: string;
  enquiryOption: EnquiryServiceOption;
  availableFor: string;
  seatingCapacity: number;
  hallType: string;
  description: string;
  accentTone: 'sage' | 'cream' | 'beige';
}

export interface LibraryService {
  id: string;
  title: string;
  description: string;
  iconName:
    | 'book-open'
    | 'users'
    | 'user-check'
    | 'shield-check'
    | 'graduation-cap'
    | 'clipboard-check';
}

export const ENQUIRY_SERVICE_OPTIONS = [
  'General Library Enquiry',
  'Hall 1 – Combined Study Hall',
  'Hall 2 – Boys Study Hall',
  'Hall 3 – Girls Study Hall',
  'Seat Availability Enquiry',
  'Admission Enquiry',
  'Membership & Fees Enquiry',
  'Other',
] as const;

export type EnquiryServiceOption = (typeof ENQUIRY_SERVICE_OPTIONS)[number];

export const LIBRARY_CONFIG = {
  brand: {
    name: 'Sankalp Abhyasika',
    tagline: 'A dedicated space for focused learning and academic success.',
    shortTagline: 'Focused Study Environment · Rajgurunagar',
  },
  contact: {
    person: 'Mr. Mayur Suresh Ghumatkar Sir',
    phoneDisplay: '+91 7755999944',
    phoneHref: 'tel:+917755999944',
    email: 'sankalpabhyasika25@gmail.com',
    emailHref: 'mailto:sankalpabhyasika25@gmail.com',
    whatsappNumber: '917755999944',
    whatsappMessage:
      'Hello Sir, I would like to enquire about admission and seat availability at Sankalp Abhyasika.',
    get whatsappHref() {
      return `https://wa.me/${this.whatsappNumber}?text=${encodeURIComponent(
        this.whatsappMessage,
      )}`;
    },
    addressHeading: 'Vision Academy',
    addressLines: [
      'Vision Academy',
      'Opposite K.T.E.S. School,',
      'Post Office Road, Wada Road,',
      'Rajgurunagar – 410505,',
      'Maharashtra, India.',
    ],
    addressBody:
      'Opposite K.T.E.S. School, Post Office Road, Wada Road, Rajgurunagar – 410505, Maharashtra, India.',
    fullAddress:
      'Vision Academy, Opposite K.T.E.S. School, Post Office Road, Wada Road, Rajgurunagar – 410505, Maharashtra, India.',
  },
  location: {
    primaryMapsUrl: 'https://maps.app.goo.gl/eR5R4MCW4aq7xkFT8?g_st=aw',
    secondaryMapsUrl: 'https://maps.app.goo.gl/AaobaLP3xWyhZG8z9?g_st=aw',
    coordinates: {
      lat: 18.854511,
      lng: 73.882903,
    },
    embedUrl:
      'https://www.google.com/maps?q=18.854511,73.882903&z=17&output=embed',
  },
  capacity: {
    totalHalls: 3,
    totalSeats: 127,
    summaryLabel: '127 Students | 3 Dedicated Study Halls',
  },
  heroStats: [
    {
      value: 3,
      label: 'Dedicated Study Halls',
      isNumeric: true,
    },
    {
      value: 127,
      label: 'Total Seating Capacity',
      isNumeric: true,
    },
    {
      value: 'Separate',
      label: 'Study Halls for Boys & Girls',
      isNumeric: false,
    },
  ],
  aboutHighlights: [
    'Focused Study Environment',
    'Dedicated Study Spaces',
    'Separate Hall Options',
    'Student-Friendly Atmosphere',
  ],
  services: [
    {
      id: 'dedicated-study-space',
      title: 'Dedicated Study Space',
      description:
        'A dedicated environment for students to concentrate on their studies.',
      iconName: 'book-open',
    },
    {
      id: 'combined-study-hall',
      title: 'Combined Study Hall',
      description: 'A common study hall available for both boys and girls.',
      iconName: 'users',
    },
    {
      id: 'boys-only-study-hall',
      title: 'Boys-Only Study Hall',
      description: 'A separate study hall dedicated to boys.',
      iconName: 'user-check',
    },
    {
      id: 'girls-only-study-hall',
      title: 'Girls-Only Study Hall',
      description: 'A separate study hall dedicated to girls.',
      iconName: 'shield-check',
    },
    {
      id: 'academic-competitive-study',
      title: 'Academic & Competitive Exam Preparation',
      description:
        'A study environment suitable for academic preparation and competitive examinations.',
      iconName: 'graduation-cap',
    },
    {
      id: 'admission-seat-enquiry',
      title: 'Admission & Seat Enquiry',
      description:
        'Easy access to information about admission, seating and membership enquiries.',
      iconName: 'clipboard-check',
    },
  ] satisfies LibraryService[],
  halls: [
    {
      id: 'hall-01',
      code: 'Hall 01',
      name: 'Combined Study Hall',
      enquiryOption: 'Hall 1 – Combined Study Hall',
      availableFor: 'Boys & Girls',
      seatingCapacity: 60,
      hallType: 'Combined Study Hall',
      description:
        'A spacious common study hall designed for students who prefer a calm, shared academic atmosphere.',
      accentTone: 'sage',
    },
    {
      id: 'hall-02',
      code: 'Hall 02',
      name: 'Boys Study Hall',
      enquiryOption: 'Hall 2 – Boys Study Hall',
      availableFor: 'Boys Only',
      seatingCapacity: 33,
      hallType: 'Dedicated Boys Study Hall',
      description:
        'A quiet, structured study hall exclusively for boys preparing for academic and competitive exams.',
      accentTone: 'cream',
    },
    {
      id: 'hall-03',
      code: 'Hall 03',
      name: 'Girls Study Hall',
      enquiryOption: 'Hall 3 – Girls Study Hall',
      availableFor: 'Girls Only',
      seatingCapacity: 34,
      hallType: 'Dedicated Girls Study Hall',
      description:
        'A peaceful, dedicated study hall exclusively for girls, supporting comfort and sustained concentration.',
      accentTone: 'beige',
    },
  ] satisfies StudyHall[],
  navItems: [
    { label: 'Home', href: '/#home', sectionId: 'home' },
    { label: 'About Us', href: '/#about', sectionId: 'about' },
    { label: 'Services', href: '/#services', sectionId: 'services' },
    { label: 'Our Halls', href: '/#halls', sectionId: 'halls' },
    { label: 'Enquiry', href: '/#enquiry', sectionId: 'enquiry' },
    { label: 'Contact Us', href: '/#contact', sectionId: 'contact' },
  ],
  seo: {
    title: 'Sankalp Abhyasika | Dedicated Study Space in Rajgurunagar',
    description:
      'Sankalp Abhyasika in Rajgurunagar offers dedicated study spaces with three study halls and a total seating capacity of 127 students. Enquire about admission and seat availability today.',
    keywords: [
      'Sankalp Abhyasika',
      'Sankalp Abhyasika Rajgurunagar',
      'Library in Rajgurunagar',
      'Study Library in Rajgurunagar',
      'Study Room in Rajgurunagar',
      'Library in Khed',
      'Competitive Exam Study Library',
      'Boys and Girls Study Library',
    ],
  },
} as const;
