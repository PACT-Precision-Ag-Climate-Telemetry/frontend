/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    // 12px is the floor, deliberately. An audit of the farmer dashboard found 51 of its 114 text
    // elements below it — including "อีก 4.0 ซม. ถึงเกณฑ์ AWD" (the line that says what to do
    // next), the ผิวดิน/เกณฑ์ AWD scale labels, and the units on the money figure. Material
    // Design's minimum is 12px and iOS's body minimum is ~15px; nothing in this product's peer
    // group sets 10px as its working size, and this one is read outdoors by farmers whose median
    // age is around 58. Raising 2xs/xs pushed them into sm, so sm moved up a step too — the
    // 12/13/14/15 cluster is tight but each step still does a distinct job in a dense dashboard.
    fontSize: {
      '2xs': '12px',
      xs: '13px',
      sm: '14px',
      base: '15px',
      md: '17px',
      lg: '19px',
      xl: '22px',
      '2xl': '26px',
      '3xl': '28px',
      '4xl': '40px',
      '5xl': '44px',
    },
    extend: {
      colors: {
        primary: '#0f5238',
        'primary-cont': '#2d6a4f',
        'on-primary': '#ffffff',
        'on-primary-cont': '#a8e7c5',
        'primary-light': '#e2f5eb',
        'sec-cont': '#ffb702',
        'on-sec-cont': '#5a3e00',
        surface: '#f4f8f4',
        'surf-low': '#eef4fd',
        'surf-var': '#dce3ec',
        'surf-high': '#e2e9f1',
        'on-surface': '#151c22',
        'on-surf-var': '#4a5568',
        outline: '#5c655f',
        'outline-var': '#c8d5cc',
        error: '#c0392b',
        'err-cont': '#fde8e6',
        success: '#1a7a45',
        'suc-cont': '#d4f0e0',
        'tip-bg': '#fffbeb',
        'tip-border': '#fcd34d',
        'warn-bg': '#fff3e0',
        'warn-border': '#fb8c00',
      },
      fontFamily: {
        sarabun: ['Sarabun', 'sans-serif'],
      },
      borderRadius: {
        '4xl': '28px',
      },
      keyframes: {
        pulse2: {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.5 },
        },
        popIn: {
          from: { transform: 'scale(0)', opacity: 0 },
          to: { transform: 'scale(1)', opacity: 1 },
        },
        goNext: {
          from: { transform: 'translateX(100%)', opacity: 0.8 },
          to: { transform: 'translateX(0)', opacity: 1 },
        },
        goBack: {
          from: { transform: 'translateX(-20%)', opacity: 0.8 },
          to: { transform: 'translateX(0)', opacity: 1 },
        },
        goFade: {
          from: { opacity: 0, transform: 'scale(0.97)' },
          to: { opacity: 1, transform: 'scale(1)' },
        },
        sheetUp: {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
      },
      animation: {
        'pulse-slow': 'pulse2 2s ease-in-out infinite',
        'pop-in': 'popIn 0.6s cubic-bezier(.34,1.56,.64,1)',
        'go-next': 'goNext 0.38s cubic-bezier(0.4,0,0.2,1) both',
        'go-back': 'goBack 0.38s cubic-bezier(0.4,0,0.2,1) both',
        'go-fade': 'goFade 0.3s ease both',
        'sheet-up': 'sheetUp 0.3s cubic-bezier(.4,0,.2,1)',
      },
    },
  },
  plugins: [],
}
