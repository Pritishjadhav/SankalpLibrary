import aboutStudyImg from '../assets/images/about-study.jpg';
import docHallBoysImg from '../assets/images/doc-hall-boys.jpg';
import docHallCombinedImg from '../assets/images/doc-hall-combined.jpg';
import docHallGirlsImg from '../assets/images/doc-hall-girls.jpg';
import docHeroImg from '../assets/images/doc-hero.jpg';

export const LOGO_CONFIG = {
  src: '/images/sankalp-logo-optimized.png',
  sourceSrc: '/images/Sankalp Library Emblem.png',
  alt: 'Sankalp Library Emblem',
} as const;

export interface LibraryImageAsset {
  src: string;
  alt: string;
  caption: string;
  isIllustrative: boolean;
}

export const LIBRARY_IMAGES: {
  hero: LibraryImageAsset;
  about: LibraryImageAsset;
  halls: Record<string, LibraryImageAsset>;
} = {
  hero: {
    src: docHeroImg,
    alt: 'Bright study room at Sankalp Library with individual wooden study desks and natural daylight',
    caption: 'Illustrative image.',
    isIllustrative: true,
  },
  about: {
    src: aboutStudyImg,
    alt: 'Well-lit study environment with neat individual desks, bookshelves, and natural window daylight',
    caption: 'Illustrative image.',
    isIllustrative: true,
  },
  halls: {
    'hall-01': {
      src: docHallCombinedImg,
      alt: 'Combined Study Hall with neat rows of individual study desks and natural daylight',
      caption: 'Illustrative image.',
      isIllustrative: true,
    },
    'hall-02': {
      src: docHallBoysImg,
      alt: 'Boys Study Hall with structured individual wooden study cubicles in natural light',
      caption: 'Illustrative image.',
      isIllustrative: true,
    },
    'hall-03': {
      src: docHallGirlsImg,
      alt: 'Girls Study Hall with clean study desks and bright natural daylight',
      caption: 'Illustrative image.',
      isIllustrative: true,
    },
  },
};
