// Centralized English copy and formatting for the Velora private demo.
// Structured as a single locale dictionary with a `dir` token so Arabic (rtl) or Russian (ltr)
// can be added later without touching component code.

import type { UnitStatus } from './filters'

export type VeloraLocale = 'en'
export type TextDir = 'ltr' | 'rtl'

export interface VeloraStrings {
  readonly locale: VeloraLocale
  readonly dir: TextDir
  readonly header: string
  readonly disclaimer: string
  readonly demoBadge: string
  readonly footerCredit: string
  readonly footerEmail: string
  readonly footerEmailHref: string
  readonly ctaLabel: string
  readonly ctaHref: string
  readonly status: Readonly<Record<UnitStatus, string>>
  readonly compass: Readonly<Record<'N' | 'S' | 'E' | 'W', string>>
  readonly viewSeparator: string
  readonly filters: {
    readonly title: string
    readonly openButton: string
    readonly closeButton: string
    readonly bedroomsLabel: string
    readonly bedroomChip: (count: number) => string
    readonly penthouseChip: string
    readonly penthouseHint: string
    readonly sizeLabel: string
    readonly sizeMinLabel: string
    readonly sizeMaxLabel: string
    readonly statusLabel: string
    readonly resetButton: string
    readonly resultsCount: (shown: number, total: number, floor: number) => string
    readonly emptyTitle: string
    readonly emptyBody: string
    readonly tourBadge: string
  }
  readonly unit: {
    readonly title: (id: string) => string
    readonly backToList: string
    readonly closePanel: string
    readonly typeLabel: string
    readonly sizeLabel: string
    readonly floorLabel: string
    readonly viewLabel: string
    readonly statusLabel: string
    readonly openTour360: string
    readonly unitShortBedroom: (count: number) => string
    readonly unitFullType: (rawType: string, bedrooms: number) => string
  }
  readonly scene: {
    readonly loading: string
    readonly loadingInterior: string
    readonly hint: string
    readonly resetView: string
    readonly faceNorth: string
    readonly errorTitle: string
    readonly errorBody: string
    readonly contextLostTitle: string
    readonly contextLostBody: string
    readonly noWebglTitle: string
    readonly noWebglBody: string
    readonly reloadAction: string
    readonly collapsedSummary: (floor: number, shown: number, total: number) => string
    readonly expandSheet: string
    readonly collapseSheet: string
    readonly detailsButton: string
    readonly lessButton: string
    readonly closeUnit: string
    readonly pinTour: string
    readonly switchHint: (floor: number) => string
  }
  readonly tour: {
    readonly illustrativeLabel: string
    readonly backTo3d: string
    readonly residenceTourTitle: (unitId: string) => string
    readonly roomsNavLabel: string
    readonly goToRoom: (label: string) => string
    readonly zoomIn: string
    readonly zoomOut: string
    readonly gyroOn: string
    readonly gyroOff: string
    readonly gyroDenied: string
    readonly loading: string
    readonly enhancing: string
    readonly hint: string
    readonly noWebglTitle: string
    readonly noWebglBody: string
    readonly contextLostTitle: string
    readonly contextLostBody: string
    readonly errorTitle: string
    readonly errorBody: string
    readonly retryAction: string
  }
  readonly floorLabel: (lvl: number) => string
  readonly lockedFloorToast: (lvl: number) => string
  readonly formatSqft: (sqft: number) => string
}

const enNumber = new Intl.NumberFormat('en-US')

const formatEnglishUnitType = (rawType: string, bedrooms: number): string => {
  const base = `${bedrooms} Bedroom`
  const dash = rawType.indexOf('-')
  const suffix = dash >= 0 ? rawType.slice(dash + 1).trim() : ''
  return suffix ? `${base} · Type ${suffix}` : base
}

export const VELORA_STRINGS: Readonly<Record<VeloraLocale, VeloraStrings>> = {
  en: {
    locale: 'en',
    dir: 'ltr',
    header: 'Velora Residence – interactive demo prepared for ATARA Development',
    disclaimer: 'Concept demo based on public marketing material. Not official ATARA material.',
    demoBadge: 'Demo data – connect your price list',
    footerCredit: 'Built by Donard Krasniqi',
    footerEmail: 'donard@etnagroup-ks.com',
    footerEmailHref: 'mailto:donard@etnagroup-ks.com',
    ctaLabel: 'Want this for all 58 residences with live availability? Book a 15-minute call',
    ctaHref:
      'mailto:donard@etnagroup-ks.com?subject=Velora%20Residence%20%E2%80%93%2015-minute%20call%20about%20the%20interactive%20demo',
    status: {
      available: 'Available',
      reserved: 'Reserved',
      sold: 'Sold',
    },
    compass: {
      W: 'West · sea side',
      N: 'North',
      E: 'East · boulevard side',
      S: 'South',
    },
    viewSeparator: ' / ',
    filters: {
      title: 'Residences',
      openButton: 'Filters',
      closeButton: 'Close panel',
      bedroomsLabel: 'Bedrooms',
      bedroomChip: (count) => `${count}BR`,
      penthouseChip: 'PH',
      penthouseHint: 'Floor 8 · full version',
      sizeLabel: 'Size (sq ft)',
      sizeMinLabel: 'Minimum size (sq ft)',
      sizeMaxLabel: 'Maximum size (sq ft)',
      statusLabel: 'Status',
      resetButton: 'Reset filters',
      resultsCount: (shown, total, floor) =>
        shown === total
          ? `Floor ${floor} · ${total} residences`
          : `Floor ${floor} · ${shown} of ${total} residences`,
      emptyTitle: 'No matching residences',
      emptyBody: 'Adjust the filters to view other residences on this floor.',
      tourBadge: '360°',
    },
    unit: {
      title: (id) => `Residence ${id}`,
      backToList: 'All residences',
      closePanel: 'Back to exterior view',
      typeLabel: 'Type',
      sizeLabel: 'Size',
      floorLabel: 'Floor',
      viewLabel: 'View',
      statusLabel: 'Status',
      openTour360: 'Open 360° tour',
      unitShortBedroom: (count) => `${count}BR`,
      unitFullType: formatEnglishUnitType,
    },
    scene: {
      loading: 'Loading 3D residence',
      loadingInterior: 'Loading floor interior',
      hint: 'Drag to orbit · Tap a Floor 6 residence to inspect',
      resetView: 'Reset view',
      faceNorth: 'Face north',
      errorTitle: '3D view unavailable',
      errorBody: 'The 3D model could not be loaded. Check your connection and try again.',
      contextLostTitle: '3D view paused',
      contextLostBody: 'Your device paused WebGL graphics. Reload the 3D view to continue.',
      noWebglTitle: 'WebGL is not available',
      noWebglBody: 'Your browser cannot render 3D graphics. You can still browse residences below.',
      reloadAction: 'Reload 3D view',
      collapsedSummary: (floor, shown, total) =>
        shown === total ? `Floor ${floor} · ${total} residences` : `Floor ${floor} · ${shown}/${total}`,
      expandSheet: 'Open residences and filters',
      collapseSheet: 'Collapse panel',
      detailsButton: 'Details',
      lessButton: 'Show less',
      closeUnit: 'Close residence',
      pinTour: '360° tour',
      switchHint: (floor) => `Tap another residence on Floor ${floor} to switch`,
    },
    tour: {
      illustrativeLabel: 'Illustrative interior – layout and furnishing are not from ATARA',
      backTo3d: 'Back to 3D view',
      residenceTourTitle: (unitId) => `Residence ${unitId} · 360°`,
      roomsNavLabel: 'Rooms',
      goToRoom: (label) => `Go to ${label}`,
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      gyroOn: 'Enable motion look',
      gyroOff: 'Disable motion look',
      gyroDenied: 'Motion access was not granted',
      loading: 'Loading 360° view',
      enhancing: 'Enhancing detail',
      hint: 'Drag to look around · Tap arrows to move between rooms',
      noWebglTitle: 'WebGL is not available',
      noWebglBody:
        'Your browser cannot render 360° panoramas because WebGL is unavailable or disabled. Return to the 3D view or try another browser.',
      contextLostTitle: '360° view paused',
      contextLostBody: 'Your device paused WebGL graphics. Reload the 360° view to continue.',
      errorTitle: '360° view unavailable',
      errorBody: 'The panorama could not be loaded. Check your connection and try again.',
      retryAction: 'Reload 360° view',
    },
    floorLabel: (lvl) => (lvl === 0 ? 'Ground & podium' : `Floor ${lvl}`),
    lockedFloorToast: (lvl) =>
      lvl === 0
        ? 'Ground & podium – available in the full version'
        : `Floor ${lvl} – available in the full version`,
    formatSqft: (sqft) => `${enNumber.format(Math.round(sqft))} sq ft`,
  },
}

export const strings: VeloraStrings = VELORA_STRINGS.en

export const formatViewDirection = (
  facing: readonly string[],
  dict: VeloraStrings = strings,
): string =>
  facing
    .map((dir) => {
      const key = dir.toUpperCase() as keyof VeloraStrings['compass']
      return dict.compass[key] ?? dir
    })
    .join(dict.viewSeparator)
